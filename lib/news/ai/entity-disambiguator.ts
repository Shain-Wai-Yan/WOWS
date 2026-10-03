import { getNewsAIProvider } from './nvidia-nim.ts';
import type { NewsDisambiguationResult } from './provider.ts';

const AI_TICKER_CACHE = new Map<string, { result: NewsDisambiguationResult; expiresAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour memory cache
const MAX_AI_CACHE_SIZE = 500;

function getAiTickerCache(key: string): { result: NewsDisambiguationResult; expiresAt: number } | undefined {
  const item = AI_TICKER_CACHE.get(key);
  if (item) {
    // Re-insert to refresh recency (True LRU)
    AI_TICKER_CACHE.delete(key);
    AI_TICKER_CACHE.set(key, item);
  }
  return item;
}

function setAiTickerCache(key: string, value: { result: NewsDisambiguationResult; expiresAt: number }): void {
  if (AI_TICKER_CACHE.has(key)) {
    AI_TICKER_CACHE.delete(key);
  } else if (AI_TICKER_CACHE.size >= MAX_AI_CACHE_SIZE) {
    const oldest = AI_TICKER_CACHE.keys().next().value;
    if (oldest !== undefined) {
      AI_TICKER_CACHE.delete(oldest);
    }
  }
  AI_TICKER_CACHE.set(key, value);
}

/**
 * Intelligent AI-assisted stock entity & ticker disambiguator.
 * Uses centralized getNewsAIProvider() polymorphic interface to identify true stock
 * ticker associations while eliminating false positive crossovers (e.g. Filecoin / crypto
 * tagged as GOOGL, or general diesel/oil tagged as Nintendo).
 *
 * Fully supports multi-provider failover chains (ResilientNewsAIProvider) without
 * relying on concrete class instanceof checks.
 */
export async function disambiguateStoryWithAI(
  headline: string,
  summary: string = ''
): Promise<string[]> {
  const provider = getNewsAIProvider();
  if (!provider) return [];

  const cacheKey = `${headline.trim().toLowerCase().slice(0, 120)}`;
  const cached = getAiTickerCache(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result.stockTickers;
  }

  try {
    const result = await provider.disambiguateStory(
      { headline, summary },
      AbortSignal.timeout(4_000)
    );

    if (result && Array.isArray(result.stockTickers)) {
      setAiTickerCache(cacheKey, {
        result,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return result.stockTickers;
    }

    return [];
  } catch {
    // Fail-open quietly to prevent blocking ingestion
    return [];
  }
}
