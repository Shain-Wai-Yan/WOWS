'use server';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cache } from 'react';
import { POPULAR_STOCK_SYMBOLS } from '../../lib/constants.ts';
import { getCompanyProfile } from './finnhub.actions.ts';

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

const YAHOO_SUFFIX_TO_TV: Record<string, string> = {
  '.PA': 'EURONEXT', '.AS': 'EURONEXT', '.BR': 'EURONEXT', '.LS': 'EURONEXT',
  '.MI': 'EURONEXT', '.OL': 'EURONEXT', '.DE': 'XETRA', '.F': 'FWB',
  '.L': 'LSE', '.VI': 'VIE', '.HK': 'HKEX', '.T': 'TSE', '.TO': 'TSX',
  '.V': 'TSXV', '.SA': 'BOVESPA', '.MX': 'BMV', '.SI': 'SGX', '.SS': 'SSE',
  '.SZ': 'SZSE', '.JK': 'IDX', '.KS': 'KRX', '.TW': 'TWSE', '.TA': 'TASE',
  '.ST': 'STO', '.NS': 'NSE', '.BO': 'BSE', '.EL': 'ATHEN', '.KL': 'BURSA',
  '.BK': 'SET', '.SW': 'SIX', '.AT': 'VIE', '.MT': 'MALTA', '.BA': 'BYMA',
  '.CR': 'BVCR', '.IS': 'ISE', '.CO': 'CPH', '.HE': 'HEL', '.IR': 'ISE',
  '.IC': 'ICE', '.PR': 'BVCV', '.UR': 'MVB', '.AX': 'ASX',
};

const YAHOO_EXCH_DISP_TO_TV: Record<string, string> = {
  'NASDAQ': 'NASDAQ', 'NYSE': 'NYSE', 'NYSE ARCA': 'ARCA', 'NYSE MKT': 'AMEX',
  'BATS': 'BATS', 'OTC': 'OTC', 'OTCBB': 'OTC', 'PINK': 'OTC',
  'GER': 'XETRA', 'GER.DE': 'XETRA', 'FRA': 'FWB', 'LSE': 'LSE', 'LON': 'LSE',
  'PAR': 'EURONEXT', 'AMS': 'EURONEXT', 'BRU': 'EURONEXT', 'LIS': 'EURONEXT',
  'MIL': 'EURONEXT', 'VIE': 'VIE', 'HKG': 'HKEX', 'TYO': 'TSE', 'TOR': 'TSX',
  'TSX': 'TSX', 'VAN': 'TSXV', 'SAO': 'BOVESPA', 'MEX': 'BMV', 'SIN': 'SGX',
  'SHA': 'SSE', 'SHE': 'SZSE', 'SHG': 'HKEX', 'JKT': 'IDX', 'KSC': 'KRX',
  'TAI': 'TWSE', 'TA': 'TASE', 'STO': 'STO', 'OLS': 'EURONEXT', 'ICE': 'ICE',
  'NSI': 'NSE', 'BOM': 'BSE', 'NSE': 'NSE', 'BSE': 'BSE', 'ATH': 'ATHEN',
  'KUL': 'BURSA', 'BKK': 'SET', 'SIX': 'SIX', 'MALTA': 'MALTA', 'BYMA': 'BYMA',
  'BVCR': 'BVCR', 'CPH': 'CPH', 'HEL': 'HEL', 'ASX': 'ASX', 'COMEX': 'COMEX',
  'NYMEX': 'NYMEX', 'CBOT': 'CBOT', 'CME': 'CME',
  'NEW YORK COMMODITY EXCHANGE': 'COMEX', 'NY MERCANTILE': 'NYMEX',
  'CHICAGO BOARD OF TRADE': 'CBOT', 'CHICAGO MERCANTILE EXCHANGE': 'CME',
};

function parseYahooSymbol(
  rawSymbol: string,
  exchDisp: string | undefined
): { cleanSymbol: string; tvExchange: string } {
  const suffixes = Object.keys(YAHOO_SUFFIX_TO_TV).sort((a, b) => b.length - a.length);

  for (const suffix of suffixes) {
    if (rawSymbol.endsWith(suffix)) {
      return {
        cleanSymbol: rawSymbol.slice(0, -suffix.length),
        tvExchange: YAHOO_SUFFIX_TO_TV[suffix],
      };
    }
  }

  const upper = (exchDisp || '').toUpperCase();
  return {
    cleanSymbol: rawSymbol,
    tvExchange: YAHOO_EXCH_DISP_TO_TV[upper] || 'NASDAQ',
  };
}

export interface CryptoSymbol {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  name: string;
  exchange: 'BINANCE';
  type: 'Crypto';
}

const getCryptoSymbols = cache(async (): Promise<CryptoSymbol[]> => {
  try {
    const url = 'https://api.binance.us/api/v3/exchangeInfo';
    const data = await fetchJSON<any>(url, 3600);
    const symbols = data?.symbols || [];

    return symbols
      .filter((s: any) => s.status === 'TRADING' && s.quoteAsset === 'USDT')
      .map((s: any) => ({
        symbol: s.symbol,
        baseAsset: s.baseAsset,
        quoteAsset: s.quoteAsset,
        name: `${s.baseAsset}/${s.quoteAsset}`,
        exchange: 'BINANCE',
        type: 'Crypto',
      } as CryptoSymbol));
  } catch (error) {
    console.error('[getCryptoSymbols] Error fetching crypto catalog:', error);
    return [];
  }
});

const _searchStocks = cache(async (query?: string): Promise<StockWithWatchlistStatus[]> => {
  const trimmedQuery = query?.trim().toUpperCase();

  if (!trimmedQuery) {
    console.log('[Search] No query, returning popular stocks');
    const profiles = await Promise.all(
      POPULAR_STOCK_SYMBOLS.map(async (sym) => {
        const profile = await getCompanyProfile(sym);
        if (!profile) return null;
        return {
          symbol: sym.toUpperCase(),
          name: profile.name,
          exchange: profile.exchange,
          type: 'Stock',
          isInWatchlist: false,
        } as StockWithWatchlistStatus;
      })
    );
    return profiles.filter(Boolean) as StockWithWatchlistStatus[];
  }

  console.log(`[Search] Searching: "${trimmedQuery}"`);
  const results = new Map<string, StockWithWatchlistStatus>();

  const [yahooResult, finnhubResult, cryptoResult] = await Promise.allSettled([
    // Yahoo
    (async () => {
      const yahooUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(trimmedQuery)}&quotesCount=20&newsCount=0`;
      const yahooData = await (await fetch(yahooUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } })).json();
      return yahooData.quotes || [];
    })(),
    
    // Finnhub
    (async () => {
      if (!API_KEY) return [];
      const finnhubUrl = `${FINNHUB_BASE_URL}/search?q=${encodeURIComponent(trimmedQuery)}&token=${API_KEY}`;
      const finnhubData = await fetchJSON<any>(finnhubUrl, 1800);
      return finnhubData.result || [];
    })(),
    
    // Crypto Catalog
    getCryptoSymbols()
  ]);

  // Process Yahoo
  if (yahooResult.status === 'fulfilled') {
    for (const q of yahooResult.value) {
      if (!q.symbol || !q.exchDisp || !['EQUITY', 'ETF', 'MUTUALFUND', 'FUTURE'].includes(q.quoteType)) continue;
      const { cleanSymbol, tvExchange } = parseYahooSymbol(q.symbol, q.exchDisp);
      const key = `${tvExchange}:${cleanSymbol}`;
      if (!results.has(key)) {
        let type = 'Stock';
        if (q.quoteType === 'ETF' || q.quoteType === 'MUTUALFUND') type = 'ETF';
        else if (q.quoteType === 'FUTURE') type = 'Commodity';

        results.set(key, {
          // Keep the provider's canonical symbol, including an exchange suffix
          // such as `.HK` or `.NS`. `cleanSymbol` is only for the TradingView
          // dedupe key; dropping the suffix makes a later watchlist quote look
          // like a US ticker or fail entirely.
          symbol: String(q.symbol).toUpperCase(),
          name: q.longname || q.shortname || cleanSymbol,
          exchange: tvExchange,
          type,
          isInWatchlist: false,
        });
      }
    }
  } else {
    console.error('[Search] Yahoo failed:', yahooResult.reason);
  }

  // Process Finnhub
  if (finnhubResult.status === 'fulfilled') {
    for (const r of finnhubResult.value) {
      if (!r.symbol || !['Common Stock', 'ETP', 'ETF'].includes(r.type)) continue;
      const sym = r.symbol.toUpperCase();
      const rawExchange = (r.exchange || '').toUpperCase();
      const tvExchange = YAHOO_EXCH_DISP_TO_TV[rawExchange] || rawExchange;
      const key = `${tvExchange}:${sym}`;
      if (!results.has(key)) {
        const isFund = r.type === 'ETP' || r.type === 'ETF';
        results.set(key, {
          symbol: sym,
          name: r.description || sym,
          exchange: tvExchange,
          type: isFund ? 'ETF' : 'Stock',
          isInWatchlist: false,
        });
      }
    }
  } else {
    console.error('[Search] Finnhub failed:', finnhubResult.reason);
  }

  // Process Crypto
  if (cryptoResult.status === 'fulfilled') {
    const catalog = cryptoResult.value;
    
    // Smart match ranking
    const exactSymbol = [];
    const exactBase = [];
    const startsWith = [];
    const includes = [];

    for (const c of catalog) {
      if (c.symbol === trimmedQuery) exactSymbol.push(c);
      else if (c.baseAsset === trimmedQuery) exactBase.push(c);
      else if (c.symbol.startsWith(trimmedQuery) || c.baseAsset.startsWith(trimmedQuery)) startsWith.push(c);
      else if (c.symbol.includes(trimmedQuery) || c.name.toUpperCase().includes(trimmedQuery)) includes.push(c);
    }

    const sortedCrypto = [...exactSymbol, ...exactBase, ...startsWith, ...includes].slice(0, 5);

    for (const c of sortedCrypto) {
      const key = `${c.exchange}:${c.symbol}`;
      if (!results.has(key)) {
        results.set(key, {
          symbol: c.symbol,
          name: c.name,
          exchange: c.exchange,
          type: c.type,
          isInWatchlist: false,
        });
      }
    }
  } else {
    console.error('[Search] Crypto catalog failed:', cryptoResult.reason);
  }

  const sorted = Array.from(results.values()).sort((a, b) => {
    const q = trimmedQuery!;
    if (a.symbol === q && b.symbol !== q) return -1;
    if (b.symbol === q && a.symbol !== q) return 1;
    if (a.name.toUpperCase().startsWith(q) && !b.name.toUpperCase().startsWith(q)) return -1;
    if (b.name.toUpperCase().startsWith(q) && !a.name.toUpperCase().startsWith(q)) return 1;
    return 0;
  });

  console.log(`[Search] Found ${sorted.length} results`);
  return sorted.slice(0, 20);
});

export async function searchStocks(query?: string): Promise<StockWithWatchlistStatus[]> {
  return _searchStocks(query);
}
