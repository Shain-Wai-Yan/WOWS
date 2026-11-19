import { getRedis } from '../../redis/client.ts';
import type { MarketStory } from '../types.ts';
import { parseStoredStories } from '../snapshot.ts';
import { encodeNewsPayload } from '../snapshot-codec.ts';

const STORIES_CACHE_KEY = 'wows:news:stories:latest';
const DEFAULT_TTL_SECONDS = 3600;

export async function getCachedStories(): Promise<MarketStory[] | null> {
  const redis = getRedis();
  if (!redis) return null;

  try {
    const raw = await redis.get<string | MarketStory[]>(STORIES_CACHE_KEY);
    if (!raw) return null;
    return parseStoredStories(raw);
  } catch (err: unknown) {
    const errorObj = err as { digest?: string; message?: string } | null;
    if (errorObj?.digest !== 'DYNAMIC_SERVER_USAGE' && !errorObj?.message?.includes('Dynamic server usage')) {
      console.warn('[NewsCache] Redis get failed (fail-open):', err);
    }
    return null;
  }
}

export async function setCachedStories(stories: MarketStory[], ttlSeconds: number = DEFAULT_TTL_SECONDS, unchanged = false): Promise<void> {
  const redis = getRedis();
  if (!redis || !stories || stories.length === 0) return;

  try {
    if (unchanged && await redis.expire(STORIES_CACHE_KEY, ttlSeconds)) return;
    await redis.set(STORIES_CACHE_KEY, encodeNewsPayload(stories), { ex: ttlSeconds });
  } catch (err: unknown) {
    const errorObj = err as { digest?: string; message?: string } | null;
    if (errorObj?.digest !== 'DYNAMIC_SERVER_USAGE' && !errorObj?.message?.includes('Dynamic server usage')) {
      console.warn('[NewsCache] Redis set failed (fail-open):', err);
    }
  }
}
