import { getRedis } from '../../redis/client.ts';
import type { MarketStory } from '../types.ts';

const STORIES_CACHE_KEY = 'wows:news:stories:latest';
const DEFAULT_TTL_SECONDS = 180; // 3 minutes

export async function getCachedStories(): Promise<MarketStory[] | null> {
  const redis = getRedis();
  if (!redis) return null;

  try {
    const raw = await redis.get<string | MarketStory[]>(STORIES_CACHE_KEY);
    if (!raw) return null;
    if (Array.isArray(raw)) return raw;
    return typeof raw === 'string' ? JSON.parse(raw) : null;
  } catch (err: any) {
    if (err?.digest !== 'DYNAMIC_SERVER_USAGE' && !err?.message?.includes('Dynamic server usage')) {
      console.warn('[NewsCache] Redis get failed (fail-open):', err);
    }
    return null;
  }
}

export async function setCachedStories(stories: MarketStory[], ttlSeconds: number = DEFAULT_TTL_SECONDS): Promise<void> {
  const redis = getRedis();
  if (!redis || !stories || stories.length === 0) return;

  try {
    await redis.set(STORIES_CACHE_KEY, JSON.stringify(stories), { ex: ttlSeconds });
  } catch (err: any) {
    if (err?.digest !== 'DYNAMIC_SERVER_USAGE' && !err?.message?.includes('Dynamic server usage')) {
      console.warn('[NewsCache] Redis set failed (fail-open):', err);
    }
  }
}
