'use server';
import { cache } from 'react';
import { getDateRange, validateArticle, formatArticle } from '@/lib/utils';
import type { StockWithWatchlistStatus } from '@/types/watchlist.types';
import { POPULAR_STOCK_SYMBOLS } from '@/lib/constants';

const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';
const API_KEY = process.env.FINNHUB_API_KEY ?? '';

async function fetchJSON<T>(url: string, revalidateSeconds?: number): Promise<T> {
  const options: RequestInit & { next?: { revalidate?: number } } = revalidateSeconds
    ? { cache: 'force-cache', next: { revalidate: revalidateSeconds } }
    : { cache: 'no-store' };
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Fetch failed ${res.status}: ${text}`);
  }
  return res.json() as T;
}

// ─── News (unchanged) ────────────────────────────────────────────────────────

export async function getNews(symbols?: string[]): Promise<any[]> {
  try {
    const range = getDateRange(5);
    const token = API_KEY;
    if (!token) {
      throw new Error('FINNHUB API key is not configured');
    }

    const cleanSymbols = (symbols || [])
      .map((s) => s?.trim().toUpperCase())
      .filter((s): s is string => Boolean(s));

    const maxArticles = 9;

    if (cleanSymbols.length > 0) {
      const perSymbolArticles: Record<string, any[]> = {};
      await Promise.all(
        cleanSymbols.map(async (sym) => {
          try {
            const url = `${FINNHUB_BASE_URL}/company-news?symbol=${encodeURIComponent(sym)}&from=${range.from}&to=${range.to}&token=${token}`;
            const articles = await fetchJSON<any[]>(url, 300);
            perSymbolArticles[sym] = (articles || []).filter(validateArticle);
          } catch (e) {
            console.error('Error fetching company news for', sym, e);
            perSymbolArticles[sym] = [];
          }
        })
      );

      const collected: any[] = [];
      for (let round = 0; round < maxArticles; round++) {
        for (let i = 0; i < cleanSymbols.length; i++) {
          const sym = cleanSymbols[i];
          const list = perSymbolArticles[sym] || [];
          if (list.length === 0) continue;
          const article = list.shift();
          if (!article || !validateArticle(article)) continue;
          collected.push(formatArticle(article, true, sym, round));
          if (collected.length >= maxArticles) break;
        }
        if (collected.length >= maxArticles) break;
      }

      if (collected.length > 0) {
        collected.sort((a, b) => (b.datetime || 0) - (a.datetime || 0));
        return collected.slice(0, maxArticles);
      }
    }

    const generalUrl = `${FINNHUB_BASE_URL}/news?category=general&token=${token}`;
    const general = await fetchJSON<any[]>(generalUrl, 300);

    const seen = new Set<string>();
    const unique: any[] = [];
    for (const art of general || []) {
      if (!validateArticle(art)) continue;
      const key = `${art.id}-${art.url}-${art.headline}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(art);
      if (unique.length >= 20) break;
    }

    const formatted = unique.slice(0, maxArticles).map((a, idx) => formatArticle(a, false, undefined, idx));
    return formatted;
  } catch (err) {
    console.error('getNews error:', err);
    throw new Error('Failed to fetch news');
  }
}

// ─── Exchange mapping & helpers ──────────────────────────────────────────────

// Yahoo suffix → TradingView exchange ID
const YAHOO_SUFFIX_TO_TV: Record<string, string> = {
  '.PA': 'EURONEXT',
  '.AS': 'EURONEXT',
  '.BR': 'EURONEXT',
  '.LS': 'EURONEXT',    // Lisbon
  '.MI': 'EURONEXT',
  '.OL': 'EURONEXT',    // Oslo
  '.DE': 'XETRA',
  '.F':  'FWB',
  '.L':  'LSE',
  '.VI': 'VIE',
  '.HK': 'HKEX',
  '.T':  'TSE',
  '.TO': 'TSX',
  '.V':  'TSXV',
  '.SA': 'BOVESPA',
  '.MX': 'BMV',
  '.SI': 'SGX',
  '.SS': 'SSE',
  '.JK': 'IDX',
  '.KS': 'KRX',
  '.TW': 'TWSE',
  '.TA': 'TASE',
  '.ST': 'STO',
  '.NS': 'NSE',
  '.BO': 'BSE',
  '.EL': 'ATHEN',
  '.KL': 'BURSA',
  '.BK': 'SET',
  '.SW': 'SIX',         // Swiss Exchange
  '.AT': 'VIE',         // Vienna (Austria)
  '.MT': 'MALTA',       // Malta
  '.BA': 'BYMA',        // Buenos Aires (Argentina)
  '.CR': 'BVCR',        // Costa Rica (keep only one!)
  '.IS': 'ISE',         // Iceland (keep only one!)
  '.CO': 'CPH',         // Copenhagen
  '.HE': 'HEL',         // Helsinki
  '.IR': 'ISE',         // Ireland
  '.IC': 'ICE',         // Iceland alternative
  '.PR': 'BVCV',        // Venezuela
  '.UR': 'MVB',         // Uruguay
  '.SZ': 'SZSE',        // Shenzhen
  '.AX': 'ASX',         // Australia
} as const;

// Yahoo exchange display name → TradingView exchange ID
const YAHOO_EXCH_DISP_TO_TV: Record<string, string> = {
  'NASDAQ':       'NASDAQ',
  'NYSE':         'NYSE',
  'NYSE ARCA':    'ARCA',
  'NYSE MKT':     'AMEX',
  'BATS':         'BATS',
  'OTC':          'OTC',
  'OTCBB':        'OTC',
  'PINK':         'OTC',
  'GER':          'XETRA',
  'GER.DE':       'XETRA',
  'FRA':          'FWB',
  'LSE':          'LSE',
  'LON':          'LSE',
  'PAR':          'EURONEXT',
  'AMS':          'EURONEXT',
  'BRU':          'EURONEXT',
  'LIS':          'EURONEXT',
  'MIL':          'EURONEXT',
  'VIE':          'VIE',
  'HKG':          'HKEX',
  'TYO':          'TSE',
  'TOR':          'TSX',
  'TSX':          'TSX',
  'VAN':          'TSXV',
  'SAO':          'BOVESPA',
  'MEX':          'BMV',
  'SIN':          'SGX',
  'SHA':          'SSE',
  'SHE':          'SZSE',
  'SHG':          'HKEX',
  'JKT':          'IDX',
  'KSC':          'KRX',
  'TAI':          'TWSE',
  'TA':           'TASE',
  'STO':          'STO',
  'OLS':          'EURONEXT',
  'ICE':          'ICE',
  'NSI':          'NSE',
  'BOM':          'BSE',
  'NSE':          'NSE',
  'BSE':          'BSE',
  'ATH':          'ATHEN',
  'KUL':          'BURSA',
  'BKK':          'SET',
  // Add new ones:
  'SIX':          'SIX',      // ✅ Swiss Exchange
  'MALTA':        'MALTA',    // ✅ Malta
  'BYMA':         'BYMA',     // ✅ Buenos Aires
  'BVCR':         'BVCR',     // ✅ Costa Rica
  'CPH':          'CPH',      // ✅ Copenhagen
  'HEL':          'HEL',      // ✅ Helsinki
  'ASX':          'ASX',      // ✅ Australia
} as const;

/**
 * Parse a Yahoo symbol like "BMW.DE" or "AAPL" into
 * { cleanSymbol, tvExchange } ready for TradingView.
 *
 * Falls back to exchDisp when there is no recognisable suffix.
 */
function parseYahooSymbol(
  rawSymbol: string,
  exchDisp: string | undefined
): { cleanSymbol: string; tvExchange: string } {
  // Try every known suffix, longest first so ".OL" doesn't collide with ".L"
  const suffixes = Object.keys(YAHOO_SUFFIX_TO_TV).sort((a, b) => b.length - a.length);

  for (const suffix of suffixes) {
    if (rawSymbol.endsWith(suffix)) {
      return {
        cleanSymbol: rawSymbol.slice(0, -suffix.length),   // "BMW.DE" → "BMW"
        tvExchange: YAHOO_SUFFIX_TO_TV[suffix],            // ".DE"   → "XETRA"
      };
    }
  }

  // No suffix matched — it's likely a US ticker or exchDisp tells us the exchange
  const upper = (exchDisp || '').toUpperCase();
  return {
    cleanSymbol: rawSymbol,                                 // stays "AAPL"
    tvExchange: YAHOO_EXCH_DISP_TO_TV[upper] || 'NASDAQ', // default US → NASDAQ
  };
}

// ─── searchStocks (fixed) ────────────────────────────────────────────────────

export const searchStocks = cache(async (query?: string): Promise<StockWithWatchlistStatus[]> => {
  if (!API_KEY) {
    console.error('API key is not configured.');
    return [];
  }

  const trimmedQuery = query?.trim().toUpperCase();

  // ── No query → popular stocks (FIX 1: removed "POPULAR:" prefix) ──────────
  if (!trimmedQuery) {
    console.log('[Search Action] No query, returning popular stocks.');

    const profiles = await Promise.all(
      POPULAR_STOCK_SYMBOLS.map(async (sym) => {
        try {
          const url = `${FINNHUB_BASE_URL}/stock/profile2?symbol=${sym}&token=${API_KEY}`;
          const profile = await fetchJSON<any>(url, 3600);
          if (!profile?.name) return null;

          // Popular stocks are US — exchange is NASDAQ or NYSE from Finnhub
          const tvExchange = YAHOO_EXCH_DISP_TO_TV[(profile.exchange || '').toUpperCase()] || 'NASDAQ';

          return {
            symbol: sym.toUpperCase(),          // ← plain "AAPL", NOT "POPULAR:AAPL"
            name: profile.name,
            exchange: tvExchange,               // ← TradingView ID, e.g. "NASDAQ"
            type: 'Stock',
            isInWatchlist: false,
          } as StockWithWatchlistStatus;
        } catch {
          return null;
        }
      })
    );

    return profiles.filter(Boolean) as StockWithWatchlistStatus[];
  }

  // ── Has query → search Yahoo + Finnhub ────────────────────────────────────
  console.log(`[Search Action] Searching for: "${trimmedQuery}"`);
  const results = new Map<string, StockWithWatchlistStatus>();

  // -- Yahoo Finance --------------------------------------------------------
  try {
    const yahooUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(trimmedQuery)}&quotesCount=20&newsCount=0`;
    const yahooData = await (
      await fetch(yahooUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    ).json();

    for (const q of (yahooData.quotes || [])) {
      if (!q.symbol || !q.exchDisp || q.quoteType !== 'EQUITY') continue;

      // FIX 2 & 3: strip Yahoo suffix, resolve to TradingView exchange
      const { cleanSymbol, tvExchange } = parseYahooSymbol(q.symbol, q.exchDisp);
      const key = `${tvExchange}:${cleanSymbol}`; // dedup key includes exchange

      if (results.has(key)) continue;

      results.set(key, {
        symbol: cleanSymbol,                      // "BMW", not "BMW.DE"
        name: q.longname || q.shortname || cleanSymbol,
        exchange: tvExchange,                     // "XETRA", not "GER"
        type: 'Stock',
        isInWatchlist: false,
      });
    }
  } catch (e) {
    console.error('[Search Action] Yahoo fetch failed:', e);
  }

  // -- Finnhub --------------------------------------------------------------
  try {
    const finnhubUrl = `${FINNHUB_BASE_URL}/search?q=${encodeURIComponent(trimmedQuery)}&token=${API_KEY}`;
    const finnhubData = await fetchJSON<any>(finnhubUrl, 1800);

    for (const r of (finnhubData.result || [])) {
      if (!r.symbol || r.type !== 'Common Stock') continue;

      const sym = r.symbol.toUpperCase();
      // Finnhub symbols are already clean (no suffix), just map the exchange
      const rawExchange = (r.exchange || '').toUpperCase();
      const tvExchange = YAHOO_EXCH_DISP_TO_TV[rawExchange] || rawExchange;
      const key = `${tvExchange}:${sym}`;

      if (results.has(key)) continue;

      results.set(key, {
        symbol: sym,
        name: r.description || sym,
        exchange: tvExchange,
        type: 'Stock',
        isInWatchlist: false,
      });
    }
  } catch (e) {
    console.error('[Search Action] Finnhub fetch failed:', e);
  }

  // ── Sort: exact symbol match first, then name-starts-with ──────────────────
  const sorted = Array.from(results.values()).sort((a, b) => {
    const q = trimmedQuery!;
    if (a.symbol === q && b.symbol !== q) return -1;
    if (b.symbol === q && a.symbol !== q) return 1;
    if (a.name.toUpperCase().startsWith(q) && !b.name.toUpperCase().startsWith(q)) return -1;
    if (b.name.toUpperCase().startsWith(q) && !a.name.toUpperCase().startsWith(q)) return 1;
    return 0;
  });

  console.log(`[Search Action] Found ${sorted.length} results.`);
  return sorted.slice(0, 20);
});