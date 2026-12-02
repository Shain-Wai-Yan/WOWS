'use server';
/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped JSON from Finnhub/Yahoo search & quote APIs */
import { cache } from 'react';
// StockWithWatchlistStatus is a global ambient type (see types/global.d.ts)
import { POPULAR_STOCK_SYMBOLS } from '../../lib/constants.ts';
import { marketSearchFilter, popularCryptoSymbols, type MarketSearchFilter } from '../market-search.ts';
import { toNavigationSymbol } from '../symbol-navigation.ts';
import { SYMBOL_DIRECTORY } from '../../lib/seo/symbol-universe.ts';
import { searchCryptoCatalog } from '../market-engine/crypto-catalog.ts';
import { isCryptoAsset } from '../instruments/crypto-symbol.ts';
import { getMarketStories, getMarketStoryIndex } from '../news/service.ts';
import type { MarketStory } from '../news/types.ts';

const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';
const API_KEY = process.env.FINNHUB_API_KEY ?? '';

async function fetchJSON<T>(url: string, revalidateSeconds?: number): Promise<T> {
  const options: RequestInit & { next?: { revalidate?: number } } = revalidateSeconds
    ? { cache: 'force-cache', next: { revalidate: revalidateSeconds } }
    : { cache: 'no-store' };
  const res = await fetch(url, {
    ...options,
    headers: { 'X-Finnhub-Token': API_KEY },
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Fetch failed ${res.status}: ${text}`);
  }
  return res.json() as T;
}

const MAX_NEWS_ARTICLES = 1000;

/** Round-robins one story at a time across symbols, so a prolific ticker can't crowd the rest out. */
function interleaveBySymbol(bySymbol: Map<string, any[]>, limit: number): { symbol: string; article: any }[] {
  const symbols = [...bySymbol.keys()];
  const cursors = new Map(symbols.map((sym) => [sym, 0]));
  const picked: { symbol: string; article: any }[] = [];

  outer: while (picked.length < limit) {
    let tookAny = false;
    for (const sym of symbols) {
      const pos = cursors.get(sym) ?? 0;
      const list = bySymbol.get(sym) ?? [];
      if (pos >= list.length) continue;

      cursors.set(sym, pos + 1);
      picked.push({ symbol: sym, article: list[pos] });
      tookAny = true;
      if (picked.length >= limit) break outer;
    }
    if (!tookAny) break;
  }

  return picked;
}

function formatStoryAsNewsArticle(story: MarketStory, idx: number): any {
  const primarySource = story.sources[0]?.name || story.primaryAuthority || 'Financial Wire';
  const primaryUrl = story.url || story.sources[0]?.url || '#';
  const relatedTickers = story.tickers.length > 0
    ? story.tickers.join(', ')
    : (story.macroAssets.length > 0 ? story.macroAssets.join(', ') : '');

  return {
    id: story.id || idx,
    category: story.category ? story.category.toLowerCase() : 'general',
    datetime: Math.floor(story.lastUpdatedAt / 1000),
    headline: story.headline,
    image: story.imageUrl || '',
    related: relatedTickers,
    source: primarySource,
    summary: story.summary,
    url: primaryUrl,
    // Institutional Clustered fields:
    importance: story.importance,
    direction: story.direction,
    impactSummary: story.impactSummary,
    status: story.status,
    tickers: story.tickers,
    macroAssets: story.macroAssets,
    sources: story.sources,
    sourceCount: story.sourceCount,
    primaryAuthority: story.primaryAuthority,
    isAiEnriched: story.isAiEnriched,
  };
}

function normalizeNewsSymbols(symbols: string[] = []): string[] {
  return [...new Set(symbols.map((symbol) => symbol?.trim().toUpperCase()).filter(Boolean))];
}

function rankWatchlistNews(bySymbol: Map<string, any[]>) {
  const seen = new Set<string>();
  return interleaveBySymbol(bySymbol, MAX_NEWS_ARTICLES)
    .map(({ article }) => article)
    .filter((article) => {
      const key = String(article.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0));
}

/** Public news reads never collect feeds or query upstream news providers. */
export async function getNews(symbols?: string[]): Promise<any[]> {
  const cleanSymbols = normalizeNewsSymbols(symbols);
  if (cleanSymbols.length) {
    const entries = await Promise.all(cleanSymbols.map(async (symbol) => [
      symbol, (await getMarketStories({ symbol })).map(formatStoryAsNewsArticle),
    ] as const));
    return rankWatchlistNews(new Map(entries));
  }
  return (await getMarketStories()).slice(0, MAX_NEWS_ARTICLES).map(formatStoryAsNewsArticle);
}

export async function getNewsForWatchlists(watchlists: string[][], limit: number): Promise<MarketNewsArticle[][]> {
  const { general, bySymbol } = await getMarketStoryIndex();
  const formatted = new Map<string, MarketNewsArticle[]>();
  const fallback = general.slice(0, limit).map(formatStoryAsNewsArticle);
  return watchlists.map(watchlist => {
    const selected = new Map<string, MarketNewsArticle[]>();
    for (const symbol of normalizeNewsSymbols(watchlist)) {
      const articles = formatted.get(symbol) ?? (bySymbol.get(symbol) ?? []).map(formatStoryAsNewsArticle);
      formatted.set(symbol, articles);
      selected.set(symbol, articles);
    }
    const ranked = rankWatchlistNews(selected);
    return ranked.length ? ranked.slice(0, limit) : fallback;
  });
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

export interface CompanyProfile {
  name: string;
  exchange: string;
  finnhubExchange: string;
  country?: string;
  currency?: string;
  industry?: string;
  ipo?: string;
  marketCapitalization?: number;
  shareOutstanding?: number;
  weburl?: string;
  logo?: string;
}

/**
 * Finnhub's `/stock/profile2`, extracted from `searchStocks` (which fetched it
 * inline, once per symbol, purely to resolve a TradingView exchange code for
 * search results) so `/stocks/[symbol]` can use the same call for its
 * company-description content instead of writing a second Finnhub client.
 *
 * `profile2` is keyed on Finnhub's own symbol convention, which matches Yahoo's
 * bare US tickers (AAPL, MSFT) but not Yahoo's exchange-suffixed international
 * ones (UBI.PA, VOD.L) — Finnhub expects those unsuffixed with a different
 * exchange qualifier it doesn't take here. Passing an unsupported symbol
 * returns an empty body from Finnhub, not an error, so the null check below is
 * the only signal; callers degrade to the numbers-only view rather than
 * failing the page.
 */
export const getCompanyProfile = cache(async (symbol: string): Promise<CompanyProfile | null> => {
  if (!API_KEY) return null;

  try {
    const url = `${FINNHUB_BASE_URL}/stock/profile2?symbol=${encodeURIComponent(symbol)}`;
    const profile = await fetchJSON<any>(url, 3600);
    if (!profile?.name) return null;

    const finnhubExchange = (profile.exchange || '').toUpperCase();

    return {
      name: profile.name,
      exchange: YAHOO_EXCH_DISP_TO_TV[finnhubExchange] || 'NASDAQ',
      finnhubExchange,
      country: profile.country,
      currency: profile.currency,
      industry: profile.finnhubIndustry,
      ipo: profile.ipo,
      marketCapitalization: profile.marketCapitalization ? profile.marketCapitalization * 1000000 : undefined,
      shareOutstanding: profile.shareOutstanding,
      weburl: profile.weburl,
      logo: profile.logo,
    };
  } catch {
    return null;
  }
});

export interface KeyMetrics {
  peTTM?: number;
  epsTTM?: number;
  dividendYieldAnnual?: number;
  epsGrowthYoY?: number;
}

/**
 * Finnhub's `/stock/metric` (P/E, EPS, dividend yield) — separate from
 * `/stock/profile2` because it's a different Finnhub endpoint with its own
 * response shape, keyed the same way `getCompanyProfile` is.
 *
 * Built to replace the embedded TradingView "symbol info" widget on
 * `/stocks/[symbol]` with a server-rendered equivalent carrying the same
 * information density (price, change, market cap, P/E, EPS, dividend yield)
 * plus a company logo, rather than shipping a second surface showing the same
 * numbers as an opaque iframe next to it.
 */
export const getKeyMetrics = cache(async (symbol: string): Promise<KeyMetrics | null> => {
  if (!API_KEY) return null;

  try {
    const url = `${FINNHUB_BASE_URL}/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all`;
    const data = await fetchJSON<any>(url, 3600);
    const metric = data?.metric;
    if (!metric) return null;

    return {
      peTTM: typeof metric.peBasicExclExtraTTM === 'number' ? metric.peBasicExclExtraTTM : undefined,
      epsTTM:
        typeof metric.epsInclExtraItemsTTM === 'number' ? metric.epsInclExtraItemsTTM : undefined,
      dividendYieldAnnual:
        typeof metric.dividendYieldIndicatedAnnual === 'number'
          ? metric.dividendYieldIndicatedAnnual
          : undefined,
      epsGrowthYoY:
        typeof metric.epsGrowthTTMYoy === 'number'
          ? metric.epsGrowthTTMYoy
          : typeof metric.epsGrowthQuarterlyYoy === 'number'
            ? metric.epsGrowthQuarterlyYoy
            : undefined,
    };
  } catch {
    return null;
  }
});

export interface CryptoSymbol {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  name: string;
  exchange: string;
  type: string;
}

function directorySearchResult(entry: (typeof SYMBOL_DIRECTORY)[number]): StockWithWatchlistStatus {
  return { symbol: entry.symbol, name: entry.name, exchange: entry.exchange, type: 'Stock', isInWatchlist: false };
}

const directoryBySymbol = new Map(SYMBOL_DIRECTORY.map((entry) => [entry.symbol, entry]));

export const searchStocks = cache(async (query?: string, asset: MarketSearchFilter = 'all'): Promise<StockWithWatchlistStatus[]> => {
  if (query !== undefined && (typeof query !== 'string' || query.length > 128)) return [];
  const needle = query?.trim().toUpperCase() ?? '';
  const filter = marketSearchFilter(asset);

  if (!needle) {
    if (filter === 'crypto') return popularCryptoSymbols;
    return POPULAR_STOCK_SYMBOLS.map((symbol) => {
      const entry = directoryBySymbol.get(symbol);
      return entry ? directorySearchResult(entry) : { symbol, name: symbol, exchange: 'NASDAQ', type: 'Stock', isInWatchlist: false };
    });
  }

  const encoded = encodeURIComponent(needle);
  const [yahoo, finnhub, crypto] = await Promise.allSettled([
    filter === 'crypto' ? null : fetch(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encoded}&quotesCount=20&newsCount=0`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(2_500) },
    ).then((response) => response.ok ? response.json() : null),
    filter === 'crypto' || !API_KEY ? null : fetch(
      `${FINNHUB_BASE_URL}/search?q=${encoded}`,
      { headers: { 'X-Finnhub-Token': API_KEY }, signal: AbortSignal.timeout(2_500), next: { revalidate: 1_800 } },
    ).then((response) => response.ok ? response.json() : null),
    filter === 'stocks' ? [] : searchCryptoCatalog(needle, { limit: 12 }),
  ]);
  const results = new Map<string, StockWithWatchlistStatus>();
  function collect(market: StockWithWatchlistStatus) {
    const symbol = toNavigationSymbol(market);
    const key = market.type === 'Crypto' ? `crypto:${market.exchange}:${symbol}` : `equity:${symbol}`;
    if (!results.has(key)) results.set(key, market);
  }

  if (yahoo.status === 'fulfilled' && Array.isArray(yahoo.value?.quotes)) {
    for (const q of yahoo.value.quotes) {
      if (typeof q?.symbol !== 'string' || typeof q.exchDisp !== 'string' || !q.exchDisp ||
          !['EQUITY', 'ETF', 'MUTUALFUND', 'FUTURE'].includes(q.quoteType)) continue;
      if (filter === 'stocks' && q.quoteType === 'FUTURE') continue;

      const { cleanSymbol, tvExchange } = parseYahooSymbol(q.symbol, q.exchDisp);
      const type = q.quoteType === 'FUTURE' ? 'Commodity' : q.quoteType === 'EQUITY' ? 'Stock' : 'ETF';
      collect({ symbol: cleanSymbol, name: q.longname || q.shortname || cleanSymbol, exchange: tvExchange, type, isInWatchlist: false });
    }
  }

  if (finnhub.status === 'fulfilled' && Array.isArray(finnhub.value?.result)) {
    for (const row of finnhub.value.result) {
      if (typeof row?.symbol !== 'string' || !['Common Stock', 'ETP', 'ETF'].includes(row.type)) continue;
      const { cleanSymbol, tvExchange } = parseYahooSymbol(row.symbol, typeof row.exchange === 'string' ? row.exchange : '');
      collect({
        symbol: cleanSymbol, name: row.description || cleanSymbol, exchange: tvExchange,
        type: row.type === 'Common Stock' ? 'Stock' : 'ETF', isInWatchlist: false,
      });
    }
  }

  if (filter !== 'crypto') {
    for (const entry of SYMBOL_DIRECTORY) {
      if (entry.symbol.startsWith(needle) || entry.name.toUpperCase().includes(needle)) collect(directorySearchResult(entry));
    }
  }

  if (crypto.status === 'fulfilled') {
    for (const market of crypto.value) collect({ ...market, isInWatchlist: false });
  }
  if (filter !== 'stocks' && !Array.from(results.values()).some((market) => market.type === 'Crypto')) {
    for (const market of popularCryptoSymbols) {
      if (market.symbol.startsWith(needle) || market.name.toUpperCase().startsWith(needle)) collect(market);
    }
  }

  function rank(market: StockWithWatchlistStatus) {
    if (market.symbol === needle || toNavigationSymbol(market) === needle) return 0;
    if (market.symbol.startsWith(needle)) return 1;
    if (market.name.toUpperCase().startsWith(needle)) return 2;
    return 3;
  }
  return [...results.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 20);
});

/**
 * Direct quote fetcher from native crypto venues (OKX, Binance Mirror, Coinbase)
 * Eliminates reliance on Yahoo Finance for cryptocurrency pairs.
 */
export async function fetchCryptoQuote(symbol: string, useMarketPulse = true): Promise<any> {
  const parts = symbol.split(':');
  const venue = parts.length > 1 ? parts[0].toUpperCase() : null;
  const rawSymbol = (parts.length > 1 ? parts[1] : symbol).toUpperCase();

  let base = rawSymbol;
  let quote = 'USDT';

  if (rawSymbol === 'USDC') {
    base = 'USDC';
    quote = 'USDT';
  } else if (rawSymbol === 'USDT') {
    base = 'USDT';
    quote = 'USD';
  } else if (rawSymbol.includes('-')) {
    const [b, q] = rawSymbol.split('-');
    base = b;
    quote = q;
  } else if (rawSymbol.length > 4 && rawSymbol.endsWith('USDT')) {
    quote = 'USDT';
    base = rawSymbol.slice(0, -4);
  } else if (rawSymbol.length > 4 && rawSymbol.endsWith('USDC')) {
    quote = 'USDC';
    base = rawSymbol.slice(0, -4);
  } else if (rawSymbol.length > 3 && rawSymbol.endsWith('USD')) {
    quote = 'USD';
    base = rawSymbol.slice(0, -3);
  }

  // 1. Instant check against Market Pulse multi-exchange engine (Binance, OKX, Bitget, Kraken, Bybit)
  if (useMarketPulse) {
    try {
      const { findCryptoAsset } = await import('../market-engine/crypto-pulse/aggregator.ts');
      if (findCryptoAsset) {
        const pulseAsset = await findCryptoAsset(base);
        if (pulseAsset && (!venue || pulseAsset.primaryVenue.toUpperCase() === venue || pulseAsset.venues?.some(v => v.toUpperCase() === venue))) {
          return {
            symbol,
            price: pulseAsset.price,
            change: (pulseAsset.price * pulseAsset.change24h) / 100,
            changePercent: pulseAsset.change24h,
            volume: pulseAsset.volume24h,
            currency: "USD",
            source: "Market Pulse composite",
            dayHigh: pulseAsset.high24h,
            dayLow: pulseAsset.low24h,
            fullExchangeName: pulseAsset.primaryVenue,
          };
        }
      }
    } catch {}
  }

  // Helper fetchers
  const tryOkx = async () => {
    try {
      const okxQuote = quote === 'USD' ? 'USDT' : quote;
      const okxInstId = `${base}-${okxQuote}`;
      const url = `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(okxInstId)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WOWS/1.0' },
        signal: AbortSignal.timeout(4_000),
        next: { revalidate: 30 }
      });
      if (res.ok) {
        const json = await res.json();
        const item = json?.data?.[0];
        if (item) {
          const last = Number(item.last);
          const open24h = Number(item.open24h);
          const bid = Number(item.bidPx);
          const ask = Number(item.askPx);
          const ts = Number(item.ts);
          const now = Date.now();

          // Reject halted/delisted tickers with 0 bid and 0 ask, or stale timestamp > 48h
          if ((!Number.isFinite(bid) || bid <= 0) && (!Number.isFinite(ask) || ask <= 0)) return null;
          if (Number.isFinite(ts) && ts > 0 && now - ts > 86400000 * 2) return null;

          if (Number.isFinite(last) && last > 0) {
            const change = Number.isFinite(open24h) && open24h > 0 ? last - open24h : 0;
            const changePercent = Number.isFinite(open24h) && open24h > 0 ? (change / open24h) * 100 : 0;
            return {
              symbol,
              price: last,
              change,
              changePercent,
              volume: Number(item.vol24h) || 0,
              currency: okxQuote,
              source: "OKX",
              timestamp: Number.isFinite(ts) && ts > 0 ? ts : undefined,
              dayHigh: Number(item.high24h) || undefined,
              dayLow: Number(item.low24h) || undefined,
              fullExchangeName: 'OKX',
            };
          }
        }
      }
    } catch {}
    return null;
  };

  const tryCoinbase = async () => {
    try {
      const cbProductId = `${base}-${quote === 'USDT' ? 'USD' : quote}`;
      const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(cbProductId)}/stats`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WOWS/1.0' },
        signal: AbortSignal.timeout(4_000),
        next: { revalidate: 30 }
      });
      if (res.ok) {
        const stats = await res.json();
        const last = Number(stats.last);
        const open = Number(stats.open);
        const volume = Number(stats.volume);

        // Reject halted or inactive markets with 0 volume
        if (!Number.isFinite(volume) || volume <= 0) return null;

        if (Number.isFinite(last) && last > 0) {
          const change = Number.isFinite(open) && open > 0 ? last - open : 0;
          const changePercent = Number.isFinite(open) && open > 0 ? (change / open) * 100 : 0;
          return {
            symbol,
            price: last,
            change,
            changePercent,
            volume,
            currency: quote === 'USDT' ? 'USD' : quote,
            source: 'Coinbase',
            dayHigh: Number(stats.high) || undefined,
            dayLow: Number(stats.low) || undefined,
            fullExchangeName: 'Coinbase',
          };
        }
      }
    } catch {}
    return null;
  };

  const tryBitget = async () => {
    try {
      const bitgetSymbol = `${base}${quote === 'USD' ? 'USDT' : quote}`;
      const url = `https://api.bitget.com/api/v2/spot/market/tickers?symbol=${encodeURIComponent(bitgetSymbol)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WOWS/1.0' },
        signal: AbortSignal.timeout(4_000),
        next: { revalidate: 30 }
      });
      if (res.ok) {
        const json = await res.json();
        const item = json?.data?.[0];
        if (item) {
          const last = Number(item.lastPr);
          const bid = Number(item.bidPr);
          const ask = Number(item.askPr);
          const ts = Number(item.ts);
          const now = Date.now();

          // Reject halted/delisted tickers with 0 bid and 0 ask, or stale timestamp > 48h
          if ((!Number.isFinite(bid) || bid <= 0) && (!Number.isFinite(ask) || ask <= 0)) return null;
          if (Number.isFinite(ts) && ts > 0 && now - ts > 86400000 * 2) return null;

          if (Number.isFinite(last) && last > 0) {
            const open = Number(item.open);
            const changePercent = Number(item.change24h) * 100 || 0;
            const change = Number.isFinite(open) && open > 0 ? last - open : (last * changePercent) / 100;
            return {
              symbol,
              price: last,
              change,
              changePercent,
              volume: Number(item.baseVolume) || 0,
              currency: quote === 'USD' ? 'USDT' : quote,
              source: 'Bitget',
              timestamp: Number.isFinite(ts) && ts > 0 ? ts : undefined,
              dayHigh: Number(item.high24h) || undefined,
              dayLow: Number(item.low24h) || undefined,
              fullExchangeName: 'Bitget',
            };
          }
        }
      }
    } catch {}
    return null;
  };

  const tryBinance = async () => {
    try {
      const binanceSymbol = `${base}${quote === 'USD' ? 'USDT' : quote}`;
      const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(binanceSymbol)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WOWS/1.0' },
        signal: AbortSignal.timeout(4_000),
        next: { revalidate: 30 }
      });
      if (res.ok) {
        const item = await res.json();
        if (item && !item.code) {
          const last = Number(item.lastPrice);
          const bid = Number(item.bidPrice);
          const ask = Number(item.askPrice);
          const closeTime = Number(item.closeTime);
          const now = Date.now();

          // Reject halted/delisted tickers with 0 bid and 0 ask, or stale closeTime
          if ((!Number.isFinite(bid) || bid <= 0) && (!Number.isFinite(ask) || ask <= 0)) return null;
          if (Number.isFinite(closeTime) && closeTime > 0 && now - closeTime > 86400000 * 2) return null;

          const change = Number(item.priceChange) || 0;
          const changePercent = Number(item.priceChangePercent) || 0;
          if (Number.isFinite(last) && last > 0) {
            return {
              symbol,
              price: last,
              change,
              changePercent,
              volume: Number(item.volume) || 0,
              currency: quote === 'USD' ? 'USDT' : quote,
              source: 'Binance',
              timestamp: Number.isFinite(closeTime) && closeTime > 0 ? closeTime : undefined,
              dayHigh: Number(item.highPrice) || undefined,
              dayLow: Number(item.lowPrice) || undefined,
              fullExchangeName: 'Binance',
            };
          }
        }
      }
    } catch {}
    return null;
  };

  // Route according to specified venue or sensible default
  if (venue === 'BITGET') {
    return (await tryBitget()) ?? (await tryOkx()) ?? (await tryBinance()) ?? (await tryCoinbase());
  }
  if (venue === 'COINBASE') {
    return (await tryCoinbase()) ?? (await tryOkx()) ?? (await tryBitget()) ?? (await tryBinance());
  }
  if (venue === 'BINANCE') {
    return (await tryBinance()) ?? (await tryOkx()) ?? (await tryBitget()) ?? (await tryCoinbase());
  }
  if (venue === 'OKX') {
    return (await tryOkx()) ?? (await tryBitget()) ?? (await tryBinance()) ?? (await tryCoinbase());
  }

  // Auto fallback order
  if (quote === 'USD') {
    return (await tryCoinbase()) ?? (await tryOkx()) ?? (await tryBitget()) ?? (await tryBinance());
  }
  return (await tryOkx()) ?? (await tryBitget()) ?? (await tryBinance()) ?? (await tryCoinbase());
}

/**
 * Get real-time quote data for watchlist stocks
 * Uses Yahoo Finance for comprehensive international support
 */
export async function getStockQuote(symbol: string, exchange?: string, useMarketPulse = true): Promise<any> {
  try {
    // Build Yahoo symbol with exchange suffix if needed
    let yahooSymbol = symbol;
    
    // Map exchange back to Yahoo suffix
    const exchangeToSuffix: Record<string, string> = {
      'EURONEXT': '.PA', 'XETRA': '.DE', 'FWB': '.F', 'LSE': '.L',
      'VIE': '.VI', 'HKEX': '.HK', 'TSE': '.T', 'TSX': '.TO',
      'TSXV': '.V', 'BOVESPA': '.SA', 'BMV': '.MX', 'SGX': '.SI',
      'SSE': '.SS', 'SZSE': '.SZ', 'IDX': '.JK', 'KRX': '.KS',
      'TWSE': '.TW', 'TASE': '.TA', 'STO': '.ST', 'NSE': '.NS',
      'BSE': '.BO', 'ATHEN': '.EL', 'BURSA': '.KL', 'SET': '.BK',
      'SIX': '.SW', 'CPH': '.CO', 'HEL': '.HE', 'ICE': '.IC', 'ASX': '.AX',
    };
    
    if (exchange && exchangeToSuffix[exchange]) {
      yahooSymbol = `${symbol}${exchangeToSuffix[exchange]}`;
    }
    
    // Check if this is a crypto symbol and fetch from native crypto venues first
    const isCrypto = symbol.includes(':')
      ? ['BINANCE', 'OKX', 'COINBASE', 'INDEX', 'BITGET', 'BYBIT', 'KRAKEN', 'HTX'].includes(symbol.split(':')[0].toUpperCase())
      : isCryptoAsset(symbol);

    if (isCrypto) {
      const cryptoQuote = await fetchCryptoQuote(symbol, useMarketPulse);
      if (cryptoQuote) return cryptoQuote;
    }

    // Map exchange-prefixed and Binance-style crypto symbols to Yahoo's
    // format. Yahoo expects BTC-USD, not BINANCE:BTC-USD or BTCUSDT.
    yahooSymbol = yahooSymbol.replace(/^(BINANCE|BITSTAMP|COINBASE|OKX|BITGET|BYBIT|KRAKEN|HTX):/i, '');
    if (yahooSymbol === 'USDC' || yahooSymbol === 'USDCUSDT') {
      yahooSymbol = 'USDC-USD';
    } else if (yahooSymbol === 'USDT' || yahooSymbol === 'USDTUSD') {
      yahooSymbol = 'USDT-USD';
    } else if (yahooSymbol.length > 4 && yahooSymbol.endsWith('USDT')) {
      const base = yahooSymbol.slice(0, -4).replace(/-$/, '');
      yahooSymbol = `${base}-USD`;
    } else if (yahooSymbol.length > 3 && yahooSymbol.endsWith('USD') && !yahooSymbol.includes('-')) {
      yahooSymbol = `${yahooSymbol.slice(0, -3)}-USD`;
    }
    
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=1d`;
    const res = await fetch(url, { 
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5_000),
      next: { revalidate: 60 } // Cache for 1 minute
    });
    
    if (!res.ok) {
      if (isCrypto) {
        const fallback = await fetchCryptoQuote(symbol, useMarketPulse);
        if (fallback) return fallback;
      }
      console.error(`[Quote] Yahoo failed for ${yahooSymbol}: ${res.status}`);
      return null;
    }
    
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    
    if (!result) return null;
    
    const meta = result.meta;
    const quote = result.indicators?.quote?.[0];
    
    if (!meta || !quote) return null;
    
    const currentPrice = meta.regularMarketPrice || quote.close?.[quote.close.length - 1];
    const previousClose = meta.chartPreviousClose || meta.previousClose;

    if (!currentPrice || !previousClose) return null;

    const change = currentPrice - previousClose;
    const changePercent = (change / previousClose) * 100;

    return {
      symbol: symbol,
      price: currentPrice,
      change: change,
      changePercent: changePercent,
      volume: meta.regularMarketVolume,
      marketCap: meta.marketCap,
      currency: meta.currency || 'USD',
      source: 'Yahoo Finance',
      // Present on Yahoo's `meta` block regardless of the requested range, not
      // just on longer-range requests as the field names might suggest — the
      // `/stocks/[symbol]` stat table reads these directly rather than issuing
      // a second, wider-range request just to get a 52-week band.
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh as number | undefined,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow as number | undefined,
      dayHigh: meta.regularMarketDayHigh as number | undefined,
      dayLow: meta.regularMarketDayLow as number | undefined,
      longName: (meta.longName || meta.shortName) as string | undefined,
      fullExchangeName: meta.fullExchangeName as string | undefined,
      timestamp: meta.regularMarketTime ? meta.regularMarketTime * 1000 : undefined,
    };
  } catch (error) {
    console.error(`[Quote] Error fetching quote for ${symbol}:`, error);
    return null;
  }
}
