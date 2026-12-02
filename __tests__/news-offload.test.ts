import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { storedStory } from './fixtures/news-story.ts';
import { resolveNewsRefreshCron } from '../lib/news/refresh-policy.ts';

const mocks = vi.hoisted(() => ({
  redis: vi.fn(), durable: vi.fn(), collect: vi.fn(), publish: vi.fn(), cache: vi.fn(),
}));
vi.mock('../lib/news/storage/redis-cache.ts', () => ({ getCachedStories: mocks.redis, setCachedStories: mocks.cache }));
vi.mock('../lib/news/storage/turso-store.ts', () => ({ readNewsSnapshot: mocks.durable, writeNewsSnapshot: mocks.publish }));
vi.mock('../lib/news/aggregator.ts', () => ({ collectAndClusterNews: mocks.collect }));

beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks();
  mocks.redis.mockResolvedValue(null); mocks.durable.mockResolvedValue([]);
  mocks.publish.mockResolvedValue(undefined); mocks.cache.mockResolvedValue(undefined);
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unexpected network call in news read'); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('read-only news', () => {
  it('limits sequential force-refresh storage reads to once per 15 seconds', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-15T00:00:00Z'));
      const { getMarketStories } = await import('../lib/news/service.ts');
      await getMarketStories({ forceRefresh: true });
      for (let i = 0; i < 20; i++) await getMarketStories({ forceRefresh: true });
      expect(mocks.durable).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(15_001);
      await getMarketStories({ forceRefresh: true });
      expect(mocks.durable).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
  it('cold/refresh reads never collect or publish, even with no stored data', async () => {
    const { getMarketStories } = await import('../lib/news/service.ts');
    expect(await getMarketStories({ forceRefresh: true })).toEqual([]);
    expect(await getMarketStories({ forceRefresh: true, symbol: 'SPY' })).toEqual([]);
    expect(mocks.collect).not.toHaveBeenCalled(); expect(mocks.publish).not.toHaveBeenCalled();
    expect(mocks.cache).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it('shares one durable read for concurrent cold requests and caches empty results', async () => {
    mocks.durable.mockImplementation(async () => { await Promise.resolve(); return []; });
    const { getMarketStories } = await import('../lib/news/service.ts');
    await Promise.all(Array.from({ length: 100 }, () => getMarketStories()));
    await getMarketStories();
    expect(mocks.durable).toHaveBeenCalledTimes(1);
  });
  it('returns last-good data during both storage outages, without source requests', async () => {
    mocks.redis.mockResolvedValue([storedStory]);
    const { getMarketStories } = await import('../lib/news/service.ts');
    expect(await getMarketStories()).toHaveLength(1);
    mocks.redis.mockRejectedValue(new Error('Redis unavailable'));
    mocks.durable.mockRejectedValue(new Error('Turso unavailable'));
    expect(await getMarketStories({ forceRefresh: true })).toEqual([storedStory]);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('filters stored symbols and never substitutes general news for an unknown ticker', async () => {
    mocks.redis.mockResolvedValue([storedStory]);
    const { getMarketStories } = await import('../lib/news/service.ts');
    expect(await getMarketStories({ symbol: 'spy' })).toEqual([storedStory]);
    expect(await getMarketStories({ symbol: 'UNKNOWN' })).toEqual([]);
    expect(await getMarketStories({ symbol: 'TLT', category: 'monetary_policy' })).toEqual([storedStory]);
  });
  it('legacy getNews performs no RSS/Yahoo/Finnhub fallback for missing ticker news', async () => {
    const { getNews } = await import('../lib/actions/finnhub.actions.ts');
    expect(await getNews(['UNKNOWN'])).toEqual([]);
    expect(await getNews()).toEqual([]);
    expect(fetch).not.toHaveBeenCalled(); expect(mocks.collect).not.toHaveBeenCalled();
  });
  it('uses one stored snapshot for a batch and retains the general fallback', async () => {
    mocks.redis.mockResolvedValue([storedStory]);
    const { getNews, getNewsForWatchlists } = await import('../lib/actions/finnhub.actions.ts');
    const results = await getNewsForWatchlists([[' spy ', 'TLT'], ['UNKNOWN'], []], 6);
    expect(results[0]).toEqual(await getNews(['SPY', 'TLT']));
    expect(results[1]).toEqual(await getNews());
    expect(results[2]).toEqual(results[1]);
    expect(mocks.redis).toHaveBeenCalledTimes(1);
  });
});

describe('explicit worker refresh', () => {
  it('publishes durable storage before attempting the read cache, without AI', async () => {
    mocks.collect.mockResolvedValue([storedStory]);
    const order: string[] = [];
    mocks.publish.mockImplementation(async () => { order.push('durable'); });
    mocks.cache.mockImplementation(async () => { order.push('cache'); });
    const { refreshNewsSnapshot } = await import('../lib/news/refresh.ts');
    expect(await refreshNewsSnapshot()).toEqual({ published: true, count: 1 });
    expect(order).toEqual(['durable', 'cache']);
    expect(mocks.collect).toHaveBeenCalledWith({ signal: expect.any(AbortSignal), enrich: false, respectSourceIntervals: true });
  });
  it('preserves the preceding snapshot when collection is empty or fails', async () => {
    const { refreshNewsSnapshot } = await import('../lib/news/refresh.ts');
    mocks.collect.mockResolvedValue([]);
    expect(await refreshNewsSnapshot()).toEqual({ published: false, count: 0 });
    mocks.collect.mockRejectedValue(new Error('Provider outage'));
    await expect(refreshNewsSnapshot()).rejects.toThrow('Provider outage');
    expect(mocks.publish).not.toHaveBeenCalled(); expect(mocks.cache).not.toHaveBeenCalled();
  });
  it('propagates durable write failure for retry without publishing Redis', async () => {
    mocks.collect.mockResolvedValue([storedStory]); mocks.publish.mockRejectedValue(new Error('Write failed'));
    const { refreshNewsSnapshot } = await import('../lib/news/refresh.ts');
    await expect(refreshNewsSnapshot()).rejects.toThrow('Write failed');
    expect(mocks.cache).not.toHaveBeenCalled();
  });
  it('rejects an aborted collection before persisting partial results', async () => {
    const controller = new AbortController();
    mocks.collect.mockImplementation(async () => { controller.abort(); return [storedStory]; });
    const { refreshNewsSnapshot } = await import('../lib/news/refresh.ts');
    await expect(refreshNewsSnapshot({ signal: controller.signal })).rejects.toThrow();
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it('cannot execute on Vercel', async () => {
    vi.stubEnv('VERCEL', '1');
    const { refreshNewsSnapshot } = await import('../lib/news/refresh.ts');
    await expect(refreshNewsSnapshot()).rejects.toThrow('Vercel');
    expect(mocks.collect).not.toHaveBeenCalled();
  });
});

describe('schedule activation', () => {
  const cloud = { K_SERVICE: 'worker', NEWS_REFRESH_BUDGET_APPROVED: 'true' };
  it('is absent by default and can switch between quarter-hour, hourly and off', () => {
    expect(resolveNewsRefreshCron({})).toBeNull();
    expect(resolveNewsRefreshCron({ ...cloud, NEWS_REFRESH_SCHEDULE: '15m' })).toBe('*/15 * * * *');
    expect(resolveNewsRefreshCron({ ...cloud, NEWS_REFRESH_SCHEDULE: 'hourly' })).toBe('0 * * * *');
    expect(resolveNewsRefreshCron({ ...cloud, NEWS_REFRESH_SCHEDULE: 'off' })).toBeNull();
  });
  it('rejects missing approval, non-Cloud Run hosts, Vercel, and invalid cadences', () => {
    for (const env of [
      { NEWS_REFRESH_SCHEDULE: '15m' }, { K_SERVICE: 'worker', NEWS_REFRESH_SCHEDULE: '15m' },
      { ...cloud, NEWS_REFRESH_SCHEDULE: '15m', VERCEL: '1' }, { ...cloud, NEWS_REFRESH_SCHEDULE: '5m' },
    ]) expect(() => resolveNewsRefreshCron(env)).toThrow();
  });
});
