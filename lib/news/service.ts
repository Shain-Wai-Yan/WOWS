import type { MarketStory } from './types.ts';
import { collectAndClusterNews } from './aggregator.ts';
import { getCachedStories, setCachedStories } from './storage/redis-cache.ts';
import { getStoriesDurable, saveStoriesDurable } from './storage/turso-store.ts';
import { isValidTickerSymbol } from './entity-resolver.ts';
import { fetchYahooStockNews } from './ingestion/yahoo-news.ts';
import { isMeaningfulHeadline } from './html-decode.ts';

export interface GetStoriesOptions {
  category?: string;
  symbol?: string;
  importance?: string;
  search?: string;
  forceRefresh?: boolean;
}

const IN_MEMORY_CACHE_TTL_MS = 60 * 1000; // 1 minute local hot memory
let inMemoryStories: MarketStory[] | null = null;
let lastInMemoryFetch = 0;
let inflightAggregationPromise: Promise<MarketStory[]> | null = null;

/**
 * Executes a single aggregated news cycle with in-flight deduplication.
 */
async function runDeduplicatedAggregation(): Promise<MarketStory[]> {
  if (inflightAggregationPromise) {
    return inflightAggregationPromise;
  }

  inflightAggregationPromise = (async () => {
    try {
      const fresh = await collectAndClusterNews();
      if (fresh.length > 0) {
        inMemoryStories = fresh;
        lastInMemoryFetch = Date.now();
        void setCachedStories(fresh, 180);
        void saveStoriesDurable(fresh);
        return fresh;
      }
      // If collection returned empty, fallback to durable Turso storage
      if (process.env.NEXT_PHASE !== 'phase-production-build') {
        console.warn('[NewsService] Fresh aggregation returned 0 stories, falling back to Turso store');
      }
      return inMemoryStories || (await getStoriesDurable(1000));
    } catch (err) {
      console.error('[NewsService] Failed to collect stories, falling back to Turso store:', err);
      return inMemoryStories || (await getStoriesDurable(1000));
    } finally {
      inflightAggregationPromise = null;
    }
  })();

  return inflightAggregationPromise;
}

/**
 * Returns latest clustered market stories with multi-tier caching:
 * 1. Process memory hot buffer (1 min)
 * 2. Shared Upstash Redis cache (3 min)
 * 3. Fresh aggregation cycle with in-flight deduplication
 * 4. Fallback: Durable Turso libSQL store
 */
export async function getMarketStories(options: GetStoriesOptions = {}): Promise<MarketStory[]> {
  const { category, symbol, importance, search, forceRefresh } = options;
  const now = Date.now();

  let stories: MarketStory[] | null = null;

  // 1. Process memory hot buffer
  if (!forceRefresh && inMemoryStories && now - lastInMemoryFetch < IN_MEMORY_CACHE_TTL_MS) {
    stories = inMemoryStories;
  }

  // 2. Upstash Redis shared cache
  if (!stories && !forceRefresh) {
    stories = await getCachedStories();
    if (stories && stories.length > 0) {
      inMemoryStories = stories;
      lastInMemoryFetch = now;
    }
  }

  // 3. Fresh aggregation cycle (or durable fallback if aggregation fails)
  if (!stories || forceRefresh || stories.length === 0) {
    if (process.env.NEXT_PHASE === 'phase-production-build') {
      stories = inMemoryStories || (await getStoriesDurable(1000).catch(() => []));
      if (stories && stories.length > 0) {
        inMemoryStories = stories;
        lastInMemoryFetch = now;
      }
    } else {
      stories = await runDeduplicatedAggregation();
    }
  }

  let result = stories || [];

  // Filter by category
  if (category && category !== 'all') {
    const targetCat = category.toUpperCase().trim();
    result = result.filter((s) => s.category.toUpperCase() === targetCat);
  }

  // Filter by importance
  if (importance && importance !== 'all') {
    const targetImp = importance.toUpperCase().trim();
    result = result.filter((s) => s.importance.toUpperCase() === targetImp);
  }

  // Filter by ticker / symbol with Yahoo Finance integration & strict relevance
  if (symbol) {
    const sym = symbol.toUpperCase().trim();
    const symbolMatches = result.filter(
      (s) => s.tickers.includes(sym) || s.macroAssets.includes(sym)
    );

    // Fetch Yahoo Finance stock news for accurate individual equity coverage
    const [yahooStories, companyStories] = await Promise.all([
      fetchYahooStockNews(sym).catch(() => []),
      symbolMatches.length === 0 ? fetchFallbackCompanyStories(sym).catch(() => []) : Promise.resolve([]),
    ]);

    const combined = [...yahooStories, ...symbolMatches, ...companyStories];

    const seen = new Set<string>();
    const symbolStories: MarketStory[] = [];
    for (const item of combined) {
      const k = item.headline.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seen.has(k)) {
        seen.add(k);
        symbolStories.push(item);
      }
    }

    // Crucial: assign result to symbolStories directly so it never leaks general news
    result = symbolStories;
  }

  // Search filter
  if (search && search.trim().length > 0) {
    const query = search.toLowerCase().trim();
    result = result.filter(
      (s) =>
        s.headline.toLowerCase().includes(query) ||
        s.summary.toLowerCase().includes(query) ||
        s.tickers.some((t) => t.toLowerCase().includes(query))
    );
  }

  // Deduplicate identical or near-identical headlines and filter out stubs
  const seenKeys = new Set<string>();
  const deduped: MarketStory[] = [];
  for (const s of result) {
    const rawH = (s.headline || '').trim();
    if (!isMeaningfulHeadline(rawH)) {
      continue;
    }
    const key = rawH.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(s);
  }

  return deduped.map((s) => ({
    ...s,
    tickers: (s.tickers || []).filter(isValidTickerSymbol).slice(0, 8),
  }));
}

/**
 * Fallback for individual stock pages when an obscure stock is not in main wire feeds.
 */
async function fetchFallbackCompanyStories(symbol: string): Promise<MarketStory[]> {
  const token = process.env.FINNHUB_API_KEY;
  if (!token || process.env.NEXT_PHASE === 'phase-production-build') return [];

  const today = new Date();
  const lastWeek = new Date(today);
  lastWeek.setDate(today.getDate() - 7);

  const toDate = today.toISOString().split('T')[0];
  const fromDate = lastWeek.toISOString().split('T')[0];
  const url = `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(
    symbol
  )}&from=${fromDate}&to=${toDate}&token=${token}`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data.slice(0, 10).map((art: Record<string, unknown>, idx: number) => {
      const reportedMs = (typeof art.datetime === 'number' ? art.datetime : Math.floor(Date.now() / 1000)) * 1000;
      const authority = typeof art.source === 'string' ? art.source : 'Finnhub';
      const articleUrl = typeof art.url === 'string' ? art.url : '#';
      return {
        id: `fallback_${symbol}_${(art.id as string | number) || idx}`,
        headline: (art.headline as string) || 'Company Update',
        summary: (art.summary as string) || (art.headline as string) || '',
        status: 'STABLE' as const,
        category: 'EARNINGS' as const,
        importance: 'MEDIUM' as const,
        confidence: 0.8,
        primaryAuthority: authority,
        tickers: [symbol],
        macroAssets: [],
        direction: 'NEUTRAL' as const,
        impactSummary: 'Company-specific market coverage',
        firstReportedAt: reportedMs,
        lastUpdatedAt: reportedMs,
        sourceCount: 1,
        sources: [
          {
            sourceId: 'finnhub',
            name: authority,
            url: articleUrl,
            tier: 'aggregator' as const,
            reportedAt: reportedMs,
          },
        ],
        isAiEnriched: false,
      };
    });
  } catch {
    return [];
  }
}
