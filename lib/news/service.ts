import type { MarketStory } from './types.ts';
import { getCachedStories } from './storage/redis-cache.ts';
import { readNewsSnapshot } from './storage/turso-store.ts';
import { isValidTickerSymbol } from './entity-resolver.ts';
import { isMeaningfulHeadline } from './html-decode.ts';

export interface GetStoriesOptions {
  category?: string;
  symbol?: string;
  importance?: string;
  search?: string;
  /** Bypass process memory only. Never triggers collection or persistence. */
  forceRefresh?: boolean;
}

const MEMORY_TTL_MS = 60_000;
const FORCE_READ_COOLDOWN_MS = 15_000;
let lastGoodStories: MarketStory[] = [];
let lastReadAt = Number.NEGATIVE_INFINITY;
let inflightRead: Promise<MarketStory[]> | undefined;

async function readStoredStories(forceRefresh: boolean): Promise<MarketStory[]> {
  if (Date.now() - lastReadAt < (forceRefresh ? FORCE_READ_COOLDOWN_MS : MEMORY_TTL_MS)) return lastGoodStories;
  if (inflightRead) return inflightRead;
  inflightRead = (async () => {
    const cached = await getCachedStories().catch(() => null);
    const stored = cached?.length ? cached : await readNewsSnapshot().catch(() => []);
    if (stored.length) lastGoodStories = stored;
    // Briefly cache empty/failing reads too: do not hammer storage during an outage.
    lastReadAt = Date.now();
    return lastGoodStories;
  })();
  try { return await inflightRead; }
  finally { inflightRead = undefined; }
}

/** Read-only in every host: collection is an explicit worker operation. */
export async function getMarketStories(options: GetStoriesOptions = {}): Promise<MarketStory[]> {
  const { category, symbol, importance, search, forceRefresh = false } = options;
  const stories = await readStoredStories(forceRefresh);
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

  // Filter stored coverage only; missing symbols must not trigger provider work.
  if (symbol) {
    const sym = symbol.toUpperCase().trim();
    const symbolMatches = result.filter(
      (s) => s.tickers.includes(sym) || s.macroAssets.includes(sym)
    );

    result = symbolMatches;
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

  return cleanStories(result);
}

/** Index the stored snapshot before deduplication to preserve per-symbol coverage. */
export async function getMarketStoryIndex() {
  const stories = await readStoredStories(false);
  const bySymbol = new Map<string, MarketStory[]>();
  for (const story of stories) {
    for (const symbol of new Set([...story.tickers, ...story.macroAssets])) {
      const matches = bySymbol.get(symbol) ?? [];
      matches.push(story);
      bySymbol.set(symbol, matches);
    }
  }
  for (const [symbol, matches] of bySymbol) bySymbol.set(symbol, cleanStories(matches));
  return { general: cleanStories(stories), bySymbol };
}

function cleanStories(result: MarketStory[]): MarketStory[] {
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
