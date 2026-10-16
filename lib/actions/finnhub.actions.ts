'use server';
/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped JSON from Finnhub/Yahoo search & quote APIs */
import { cache } from 'react';
import { getDateRange, validateArticle, formatArticle } from '../../lib/utils.ts';
// StockWithWatchlistStatus is a global ambient type (see types/global.d.ts)
import { POPULAR_STOCK_SYMBOLS } from '../../lib/constants.ts';
import { SYMBOL_DIRECTORY } from '../../lib/seo/symbol-universe.ts';
import { FUTURES_ETF_MAP } from '../../lib/symbol-logo.ts';
import type { CorporateEvent, CorporateEventsResponse } from '../../lib/corporate-events.ts';
import { XMLParser } from 'fast-xml-parser';
import { searchCryptoCatalog } from '../market-engine/crypto-catalog.ts';
import { isCryptoAsset } from '../instruments/crypto-symbol.ts';
import { getMarketStories } from '../news/service.ts';
import type { MarketStory } from '../news/types.ts';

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

const MAX_NEWS_ARTICLES = 1000;

function cleanRssTitle(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<!\[CDATA\[(.*?)\]\]>/gis, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const rssXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
});

/**
 * Fetches real-time institutional equity news for a specific stock ticker using Google News ticker search.
 * Aggregates coverage from Bloomberg, Reuters, WSJ, CNBC, Yahoo Finance, and Benzinga.
 */
async function fetchSymbolRssNews(symbol: string): Promise<any[]> {
  try {
    const querySymbol = FUTURES_ETF_MAP[symbol] || symbol;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(querySymbol + ' stock')}+when:7d&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 WOWS/1.0',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const parsed = rssXmlParser.parse(xml);
    const items = parsed?.rss?.channel?.item;
    const rawList = Array.isArray(items) ? items : (items ? [items] : []);

    return rawList.slice(0, 30).map((item: any, idx: number) => {
      const fullTitle = cleanRssTitle(String(item.title?.['#text'] || item.title || ''));
      let headline = fullTitle;
      let sourceName = cleanRssTitle(String(item.source?.['#text'] || item.source || ''));

      if (!sourceName && fullTitle.includes(' - ')) {
        const parts = fullTitle.split(' - ');
        sourceName = parts.pop() || '';
        headline = parts.join(' - ');
      } else if (sourceName && headline.endsWith(` - ${sourceName}`)) {
        headline = headline.slice(0, -(sourceName.length + 3)).trim();
      }

      const link = String(item.link?.['#text'] || item.link || item.guid?.['#text'] || item.guid || '').trim();
      const rawParsedTime = item.pubDate ? Date.parse(item.pubDate) : NaN;
      const pubDate = Number.isFinite(rawParsedTime) ? Math.floor(rawParsedTime / 1000) : Math.floor(Date.now() / 1000);

      return {
        id: `rss:${symbol}:${idx}:${pubDate}`,
        category: 'company',
        datetime: pubDate,
        headline,
        image: '',
        related: symbol,
        source: String(sourceName || 'Market Wire').trim(),
        summary: headline,
        url: link,
        importance: 'MEDIUM',
        direction: 'NEUTRAL',
        status: 'STABLE',
        tickers: [symbol],
        macroAssets: [],
        sources: [{ name: String(sourceName || 'Market Wire').trim(), url: link, tier: 'media', reportedAt: pubDate * 1000 }],
        sourceCount: 1,
        primaryAuthority: String(sourceName || 'Market Wire').trim(),
        isAiEnriched: false,
      };
    });
  } catch (err) {
    console.warn(`[fetchSymbolRssNews] Error fetching RSS news for ${symbol}:`, err);
    return [];
  }
}

export async function getCorporateEvents(symbol: string, from: string, to: string): Promise<CorporateEventsResponse> {
  const fetchedAt = new Date().toISOString();
  if (!API_KEY) return { available: false, events: [], fetchedAt };
  const clean = symbol.trim().toUpperCase().replace(/^[A-Z]+:/, '');
  if (!/^[A-Z0-9.-]{1,20}$/.test(clean)) return { available: false, events: [], fetchedAt };
  try {
    const url = `${FINNHUB_BASE_URL}/calendar/earnings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&symbol=${encodeURIComponent(clean)}&token=${API_KEY}`;
    const payload = await fetchJSON<{ earningsCalendar?: any[] }>(url, 6 * 3600);
    const events: CorporateEvent[] = (payload.earningsCalendar ?? []).flatMap((item) => {
      if (!item?.date) return [];
      const time = Math.floor(new Date(`${item.date}T12:00:00Z`).getTime() / 1000);
      if (!Number.isFinite(time)) return [];
      const hour = String(item.hour ?? '').toLowerCase();
      const timing = hour === 'bmo' ? 'before-market' : hour === 'amc' ? 'after-market' : hour === 'dmh' ? 'during-market' : 'unknown';
      return [{
        id: `earnings:${clean}:${item.date}`, symbol: clean, type: 'earnings' as const,
        date: item.date, time, timing, confirmed: item.year != null && item.quarter != null,
        estimate: Number.isFinite(item.epsEstimate) ? item.epsEstimate : undefined,
        actual: Number.isFinite(item.epsActual) ? item.epsActual : undefined,
        source: 'Finnhub' as const, fetchedAt,
      }];
    });
    return { available: true, events, fetchedAt };
  } catch {
    return { available: false, events: [], fetchedAt };
  }
}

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

function dedupeArticles(articles: any[], limit: number): any[] {
  const byKey = new Map<string, any>();
  for (const article of articles) {
    if (!validateArticle(article)) continue;
    const key = `${article.id}|${article.url}|${article.headline}`;
    if (!byKey.has(key)) byKey.set(key, article);
    if (byKey.size >= limit) break;
  }
  return [...byKey.values()];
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

export async function getNews(symbols?: string[]): Promise<any[]> {
  const cleanSymbols = (symbols ?? [])
    .map((s) => s?.trim().toUpperCase())
    .filter((s): s is string => Boolean(s));

  // 1. Specific Ticker News Resolution (e.g. /stocks/NVDA, /stocks/TSLA)
  if (cleanSymbols.length > 0) {
    const bySymbol = new Map<string, any[]>();

    await Promise.all(
      cleanSymbols.map(async (symbolQuery) => {
        const collectedStories: any[] = [];

        // Step A: Check local clustered news store for verified filings & macro developments
        try {
          const stories = await getMarketStories({ symbol: symbolQuery });
          if (stories && stories.length > 0) {
            for (const [idx, s] of stories.entries()) {
              collectedStories.push(formatStoryAsNewsArticle(s, idx));
            }
          }
        } catch (err) {
          console.warn(`[getNews] Clustered news lookup failed for ${symbolQuery}:`, err);
        }

        // Step B: Pull real-time institutional ticker RSS if fewer than 10 stories exist
        if (collectedStories.length < 10) {
          try {
            const liveTickerNews = await fetchSymbolRssNews(symbolQuery);
            if (liveTickerNews.length > 0) {
              const existingHeadlines = new Set(collectedStories.map((s) => s.headline.toLowerCase().trim()));
              for (const item of liveTickerNews) {
                if (!existingHeadlines.has(item.headline.toLowerCase().trim())) {
                  collectedStories.push(item);
                  existingHeadlines.add(item.headline.toLowerCase().trim());
                }
              }
            }
          } catch (err) {
            console.warn(`[getNews] Live ticker RSS news failed for ${symbolQuery}:`, err);
          }
        }

        // Step C: Fallback to Finnhub company-news if still needed and API key is configured
        // Skip during static production builds so 599 curated pages do not exhaust Finnhub API rate limits
        if (collectedStories.length < 5 && API_KEY && process.env.NEXT_PHASE !== 'phase-production-build') {
          try {
            const range = getDateRange(5);
            const querySymbol = FUTURES_ETF_MAP[symbolQuery] || symbolQuery;
            const url = `${FINNHUB_BASE_URL}/company-news?symbol=${encodeURIComponent(querySymbol)}&from=${range.from}&to=${range.to}&token=${API_KEY}`;
            const articles = await fetchJSON<any[]>(url, 300);
            const valid = (articles ?? []).filter(validateArticle);
            const existingHeadlines = new Set(collectedStories.map((s) => s.headline.toLowerCase().trim()));
            for (const [idx, art] of valid.entries()) {
              if (!existingHeadlines.has(art.headline.toLowerCase().trim())) {
                collectedStories.push(formatArticle(art, true, symbolQuery, collectedStories.length + idx));
                existingHeadlines.add(art.headline.toLowerCase().trim());
              }
            }
          } catch (e: any) {
            if (e?.message?.includes('429')) {
              console.warn(`[getNews] Finnhub rate limit (429) for ${symbolQuery}`);
            } else {
              console.error('Error fetching Finnhub company news for', symbolQuery, e);
            }
          }
        }

        collectedStories.sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0));
        bySymbol.set(symbolQuery, collectedStories);
      })
    );

    const picked = interleaveBySymbol(bySymbol, MAX_NEWS_ARTICLES);
    if (picked.length > 0) {
      const collected = picked.map(({ article }) => article);
      collected.sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0));
      return collected;
    }
  }

  // 2. Global Market Wire Feed (General market terminal view)
  try {
    const stories = await getMarketStories({});
    if (stories && stories.length > 0) {
      return stories.slice(0, MAX_NEWS_ARTICLES).map((story, idx) => formatStoryAsNewsArticle(story, idx));
    }
  } catch (err) {
    console.warn('[getNews] Global market stories lookup fallback:', err);
  }

  // 3. Fallback to Finnhub general wire if token is available
  const token = API_KEY;
  if (!token) return [];

  try {
    const generalUrl = `${FINNHUB_BASE_URL}/news?category=general&token=${token}`;
    const general = await fetchJSON<any[]>(generalUrl, 300);
    const unique = dedupeArticles(general ?? [], 20);

    return unique.slice(0, MAX_NEWS_ARTICLES).map((article, idx) => formatArticle(article, false, undefined, idx));
  } catch (err) {
    console.error('getNews general wire error:', err);
    return [];
  }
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
    const url = `${FINNHUB_BASE_URL}/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${API_KEY}`;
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
    const url = `${FINNHUB_BASE_URL}/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all&token=${API_KEY}`;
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

export const searchStocks = cache(async (query?: string): Promise<StockWithWatchlistStatus[]> => {
  const trimmedQuery = query?.trim().toUpperCase();

  if (!trimmedQuery) {
    // The empty-query list appears in the shared header and is therefore
    // rendered for every prerendered route. Names/exchanges are editorial,
    // slow-changing data already maintained by the stock directory; fetching
    // one Finnhub profile per popular symbol multiplied that work across every
    // build worker and made a build depend on provider availability.
    const directory = new Map(SYMBOL_DIRECTORY.map((entry) => [entry.symbol, entry]));
    return POPULAR_STOCK_SYMBOLS.map((rawSymbol) => {
      const symbol = rawSymbol.toUpperCase();
      const entry = directory.get(symbol);
      return {
        symbol,
        name: entry?.name ?? symbol,
        exchange: entry?.exchange ?? 'NASDAQ',
        type: 'Stock',
        isInWatchlist: false,
      } as StockWithWatchlistStatus;
    });
  }

  console.log(`[Search] Searching: "${trimmedQuery}"`);
  const results = new Map<string, StockWithWatchlistStatus>();

  // Yahoo Finance
  try {
    const yahooUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(trimmedQuery)}&quotesCount=20&newsCount=0`;
    const yahooData = await (
      await fetch(yahooUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    ).json();

    for (const q of (yahooData.quotes || [])) {
      if (!q.symbol || !q.exchDisp || !['EQUITY', 'ETF', 'MUTUALFUND', 'FUTURE'].includes(q.quoteType)) continue;

      const { cleanSymbol, tvExchange } = parseYahooSymbol(q.symbol, q.exchDisp);
      const key = `${tvExchange}:${cleanSymbol}`;

      if (results.has(key)) continue;

      let type = 'Stock';
      if (q.quoteType === 'ETF' || q.quoteType === 'MUTUALFUND') type = 'ETF';
      else if (q.quoteType === 'FUTURE') type = 'Commodity';

      results.set(key, {
        symbol: cleanSymbol,
        name: q.longname || q.shortname || cleanSymbol,
        exchange: tvExchange,
        type,
        isInWatchlist: false,
      });
    }
  } catch (e) {
    console.error('[Search] Yahoo failed:', e);
  }

  // Finnhub
  if (API_KEY) {
    try {
      const finnhubUrl = `${FINNHUB_BASE_URL}/search?q=${encodeURIComponent(trimmedQuery)}&token=${API_KEY}`;
      const finnhubData = await fetchJSON<any>(finnhubUrl, 1800);

      for (const r of (finnhubData.result || [])) {
        if (!r.symbol || !['Common Stock', 'ETP', 'ETF'].includes(r.type)) continue;

        const sym = r.symbol.toUpperCase();
        const rawExchange = (r.exchange || '').toUpperCase();
        const tvExchange = YAHOO_EXCH_DISP_TO_TV[rawExchange] || rawExchange;
        const key = `${tvExchange}:${sym}`;

        if (results.has(key)) continue;

        const isFund = r.type === 'ETP' || r.type === 'ETF';

        results.set(key, {
          symbol: sym,
          name: r.description || sym,
          exchange: tvExchange,
          type: isFund ? 'ETF' : 'Stock',
          isInWatchlist: false,
        });
      }
    } catch (e) {
      console.error('[Search] Finnhub failed:', e);
    }
  }

  // Crypto Catalog across 2,000+ spot pairs
  try {
    const cryptoMatches = await searchCryptoCatalog(trimmedQuery, { limit: 12 });
    for (const c of cryptoMatches) {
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
  } catch (e) {
    console.error('[Search] Crypto catalog failed:', e);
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

/**
 * Direct quote fetcher from native crypto venues (OKX, Binance Mirror, Coinbase)
 * Eliminates reliance on Yahoo Finance for cryptocurrency pairs.
 */
export async function fetchCryptoQuote(symbol: string): Promise<any> {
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
          currency: pulseAsset.primaryQuote || quote,
          dayHigh: pulseAsset.high24h,
          dayLow: pulseAsset.low24h,
          fullExchangeName: pulseAsset.primaryVenue,
        };
      }
    }
  } catch {}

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
              currency: quote,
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
            currency: quote,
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
              currency: quote,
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
              currency: quote,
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
export async function getStockQuote(symbol: string, exchange?: string): Promise<any> {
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
      const cryptoQuote = await fetchCryptoQuote(symbol);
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
      next: { revalidate: 60 } // Cache for 1 minute
    });
    
    if (!res.ok) {
      if (isCrypto) {
        const fallback = await fetchCryptoQuote(symbol);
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
