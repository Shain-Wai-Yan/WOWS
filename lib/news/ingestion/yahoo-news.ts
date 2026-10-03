import type { MarketStory } from '../types.ts';
import { decodeHtmlEntities } from '../html-decode.ts';
import { classifyHeadline } from '../deterministic-rules.ts';

interface YahooSearchQuote {
  symbol?: string;
  longname?: string;
  shortname?: string;
  exchDisp?: string;
  exchange?: string;
}

interface YahooSearchNewsItem {
  uuid?: string;
  title: string;
  publisher?: string;
  link: string;
  providerPublishTime: number; // Unix seconds
  type?: string;
  relatedTickers?: string[];
  thumbnail?: {
    resolutions?: Array<{
      url: string;
      width: number;
      height: number;
    }>;
  };
}

interface YahooSearchResponse {
  quotes?: YahooSearchQuote[];
  news?: YahooSearchNewsItem[];
}

const YAHOO_CACHE = new Map<string, { stories: MarketStory[]; expiresAt: number }>();
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes cache per ticker
const MAX_YAHOO_CACHE_SIZE = 200;

/** Company names that collide with common English words or market jargon */
const AMBIGUOUS_COMPANY_TERMS = new Set([
  'target',
  'block',
  'gap',
  'visa',
  'match',
  'ford',
  'box',
  'square',
  'matter',
  'snap',
  'keys',
  'cat',
  'deck',
  'pool',
  'dish',
  'fast',
  'play',
  'race',
  'ride',
  'run',
  'zoom',
  'now',
  'car',
  'can',
  'on',
  'all',
  'top',
  'best',
  'free',
]);

function getYahooCache(key: string): { stories: MarketStory[]; expiresAt: number } | undefined {
  const item = YAHOO_CACHE.get(key);
  if (item) {
    // Re-insert to refresh recency (True LRU)
    YAHOO_CACHE.delete(key);
    YAHOO_CACHE.set(key, item);
  }
  return item;
}

function setYahooCache(key: string, value: { stories: MarketStory[]; expiresAt: number }): void {
  if (YAHOO_CACHE.has(key)) {
    YAHOO_CACHE.delete(key);
  } else if (YAHOO_CACHE.size >= MAX_YAHOO_CACHE_SIZE) {
    const oldest = YAHOO_CACHE.keys().next().value;
    if (oldest !== undefined) {
      YAHOO_CACHE.delete(oldest);
    }
  }
  YAHOO_CACHE.set(key, value);
}

function cleanCompanyName(name: string): string {
  if (!name) return '';
  return name
    .replace(/ (inc|corp|corporation|co|company|ltd|limited|sa|plc|ag|nv|holdings?|group|enterprises?)\.?$/i, '')
    .replace(/ (inc|corp|co|ltd|sa|plc|ag|nv)\.?$/i, '')
    .trim();
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectDirection(text: string): 'BULLISH' | 'BEARISH' | 'NEUTRAL' {
  const t = text.toLowerCase();
  if (/\b(beat|beats|record|surge|surges|jump|jumps|rally|rallies|gain|gains|rise|rises|upgrade|upgraded|breakout|growth|expansion|profit)\b/.test(t)) {
    return 'BULLISH';
  }
  if (/\b(miss|misses|slump|slumps|drop|drops|plunge|plunges|fall|falls|downgrade|downgraded|loss|losses|warning|cut|cuts|lawsuit|fraud|sec)\b/.test(t)) {
    return 'BEARISH';
  }
  return 'NEUTRAL';
}

function detectImportance(publisher: string, title: string): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
  const p = (publisher || '').toLowerCase();
  const t = title.toLowerCase();
  if (/\b(breaking|fbi|sec charges|halted|merger|acquisition|bankruptcy|investigation|fda approval)\b/.test(t)) {
    return 'CRITICAL';
  }
  if (p.includes('reuters') || p.includes('bloomberg') || p.includes('wall street journal') || p.includes('wsj') || p.includes('barron')) {
    return 'HIGH';
  }
  return 'MEDIUM';
}

/**
 * Normalizes input symbol to format expected by Yahoo Finance:
 * e.g. "NASDAQ:AAPL" -> "AAPL", "TSE:7974" -> "7974.T", "PAR:UBI" -> "UBI.PA"
 */
export function normalizeForYahoo(symbol: string): string {
  const trimmed = symbol.trim().toUpperCase();
  if (trimmed.includes(':')) {
    const [exchange, raw] = trimmed.split(':');
    if (exchange === 'TSE') return `${raw}.T`;
    if (exchange === 'PAR') return `${raw}.PA`;
    if (exchange === 'LSE') return `${raw}.L`;
    if (exchange === 'FRA') return `${raw}.F`;
    if (exchange === 'HKEX') return `${raw}.HK`;
    return raw;
  }
  return trimmed;
}

/**
 * Fetches verified, ticker-specific news for individual stocks from Yahoo Finance.
 * Handles US stocks, ADRs, and international exchanges (Tokyo, Paris, London, etc.).
 */
export async function fetchYahooStockNews(rawSymbol: string): Promise<MarketStory[]> {
  const symbol = normalizeForYahoo(rawSymbol);
  const now = Date.now();

  const cached = getYahooCache(symbol);
  if (cached && cached.expiresAt > now) {
    return cached.stories;
  }

  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

  try {
    const url1 = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=3&newsCount=15`;
    const res1 = await fetch(url1, {
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(6_000),
    });

    if (!res1.ok) {
      return [];
    }

    const data1: YahooSearchResponse = await res1.json();
    const newsList = data1.news ? [...data1.news] : [];
    const quotes = data1.quotes || [];

    const normTarget = symbol.replace(/[-_]/g, '.');
    const matchedQuote = quotes.find((q) => {
      if (!q.symbol) return false;
      const s = q.symbol.toUpperCase().replace(/[-_]/g, '.');
      return s === normTarget || s === symbol || s.split('.')[0] === normTarget.split('.')[0];
    });

    // Explicit path: If no matching quote exists in search results, do not guess or fall back to unrelated quotes[0]
    if (!matchedQuote) {
      setYahooCache(symbol, { stories: [], expiresAt: now + 60_000 });
      return [];
    }

    const rawCompany = matchedQuote.longname || matchedQuote.shortname || '';
    const cleanCompany = cleanCompanyName(rawCompany);
    const isAmbiguousName = AMBIGUOUS_COMPANY_TERMS.has(cleanCompany.toLowerCase());

    // If news list is sparse (< 3) and we have a non-ambiguous company name (e.g. Nintendo for 7974.T, Ubisoft for UBI.PA)
    if (!isAmbiguousName && newsList.length < 3 && cleanCompany && cleanCompany.toUpperCase() !== symbol) {
      try {
        const url2 = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(cleanCompany)}&quotesCount=1&newsCount=12`;
        const res2 = await fetch(url2, {
          headers: { 'User-Agent': userAgent },
          signal: AbortSignal.timeout(5_000),
        });

        if (res2.ok) {
          const data2: YahooSearchResponse = await res2.json();
          const moreNews = data2.news || [];
          const seen = new Set(newsList.map((n) => n.uuid || n.link));

          for (const item of moreNews) {
            const id = item.uuid || item.link;
            if (!seen.has(id)) {
              seen.add(id);
              newsList.push(item);
            }
          }
        }
      } catch (err) {
        console.warn(`[YahooNews] Supplementary search failed for ${cleanCompany}:`, err);
      }
    }

    if (newsList.length === 0) {
      setYahooCache(symbol, { stories: [], expiresAt: now + 60_000 });
      return [];
    }

    // STRICT RELEVANCE FILTER:
    // A story MUST actually reference the symbol, related tickers, or company name!
    // This stops random macro/diesel news from leaking into Nintendo or SpaceX.
    const escapedSymbol = escapeRegex(symbol);
    const symRegex = new RegExp(`\\b(\\$?${escapedSymbol})\\b`, 'i');

    const relevantNews = newsList.filter((item) => {
      const titleLower = (item.title || '').toLowerCase();
      const related = (item.relatedTickers || []).map((t) => t.toUpperCase());

      // 1. Explicit relatedTicker match
      if (related.includes(symbol)) return true;
      if (matchedQuote?.symbol && related.includes(matchedQuote.symbol.toUpperCase())) return true;

      // 2. Symbol cashtag or word boundary in title
      if (symRegex.test(item.title)) return true;

      // 3. Company name match in title with ambiguous word protection
      if (cleanCompany && cleanCompany.length >= 3) {
        const cleanCompLower = cleanCompany.toLowerCase();
        const isAmbiguousName = AMBIGUOUS_COMPANY_TERMS.has(cleanCompLower);

        if (isAmbiguousName) {
          // For generic words like "Target", "Block", "Gap", require full corporate name
          // or corporate designator (e.g. "Target Corp", "Target Corporation", "Block Inc")
          const corporateRegex = new RegExp(
            `\\b${escapeRegex(cleanCompany)}\\s+(corp|corporation|inc|co|company|stores|technologies|brands|holdings|group)\\b`,
            'i'
          );
          if (corporateRegex.test(item.title)) {
            return true;
          }
          if (rawCompany && rawCompany.length > cleanCompany.length) {
            const rawClean = rawCompany.replace(/[,\.]/g, '').trim();
            const rawRegex = new RegExp(`\\b${escapeRegex(rawClean)}\\b`, 'i');
            if (rawRegex.test(item.title)) {
              return true;
            }
          }
        } else {
          // Distinct, non-generic company name: require word boundary match
          const compRegex = new RegExp(`\\b${escapeRegex(cleanCompany)}\\b`, 'i');
          if (compRegex.test(item.title)) {
            return true;
          }
        }
      }

      // 4. If short symbol, check if ticker appears in relatedTickers with different exchange
      const bareTicker = symbol.split('.')[0];
      if (bareTicker && bareTicker.length >= 2 && related.some((r) => r.startsWith(bareTicker))) {
        return true;
      }

      return false;
    });

    const stories: MarketStory[] = relevantNews.map((item, idx) => {
      const title = decodeHtmlEntities(item.title.trim());
      const publisher = (item.publisher || 'Yahoo Finance').trim();
      const publishTimeMs = (item.providerPublishTime || Math.floor(now / 1000)) * 1000;
      const imageUrl = item.thumbnail?.resolutions?.[0]?.url || undefined;
      const classification = classifyHeadline(title);
      const detectedDir = detectDirection(title);
      const dir = detectedDir !== 'NEUTRAL' ? detectedDir : classification.direction;
      const imp = detectImportance(publisher, title);

      return {
        id: `yahoo_${symbol}_${item.uuid || idx}_${publishTimeMs}`,
        headline: title,
        summary: title,
        status: 'STABLE',
        category: classification.category,
        importance: imp || classification.importance,
        confidence: 0.95,
        primaryAuthority: publisher,
        tickers: [symbol],
        macroAssets: classification.macroAssets || [],
        direction: dir,
        impactSummary: classification.impactSummary || `${publisher} coverage for ${symbol}`,
        firstReportedAt: publishTimeMs,
        lastUpdatedAt: publishTimeMs,
        sourceCount: 1,
        sources: [
          {
            sourceId: 'yahoo-finance',
            name: publisher,
            url: item.link,
            tier: 'media',
            reportedAt: publishTimeMs,
          },
        ],
        imageUrl,
        isAiEnriched: false,
      };
    });

    // Deduplicate by headline
    const seenHeadlines = new Set<string>();
    const deduped: MarketStory[] = [];
    for (const story of stories) {
      const key = story.headline.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seenHeadlines.has(key)) {
        seenHeadlines.add(key);
        deduped.push(story);
      }
    }

    setYahooCache(symbol, { stories: deduped, expiresAt: now + CACHE_TTL_MS });
    return deduped;
  } catch (err) {
    console.error(`[YahooNews] Fetch failed for ${symbol}:`, err);
    return [];
  }
}
