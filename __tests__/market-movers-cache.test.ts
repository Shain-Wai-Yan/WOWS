import { afterEach, expect, test, vi } from 'vitest';
import { getMoversSnapshot } from '../lib/markets/movers';
import { GET } from '../app/api/markets/movers/route';
import type { MoversSnapshot } from '../lib/markets/screener';

const { store } = vi.hoisted(() => ({ store: new Map<string, MoversSnapshot>() }));
vi.mock('next/cache', () => ({ unstable_cache: <T>(load: T) => load }));
vi.mock('../lib/redis/client.ts', () => ({
  getRedis: () => ({
    get: async (key: string) => store.get(key) ?? null,
    set: async (key: string, value: MoversSnapshot) => store.set(key, value),
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  store.clear();
});

test('one shared snapshot serves every count and survives an upstream outage', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-25T05:00:00Z'));
  const upstream = vi.fn()
    .mockResolvedValueOnce(Response.json({ finance: { result: [{ quotes: [
      { symbol: 'AAPL', regularMarketPrice: 195 },
      { symbol: 'NVDA', regularMarketPrice: 160 },
    ] }] } }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ finance: { result: [{ quotes: [] }] } }));
  vi.stubGlobal('fetch', upstream);

  const [original, smaller] = await Promise.all([getMoversSnapshot('gainers'), getMoversSnapshot('gainers', 1)]);
  expect(smaller).toEqual({ ...original, movers: original.movers.slice(0, 1) });
  expect(await getMoversSnapshot('gainers')).toEqual(original);
  expect(upstream).toHaveBeenCalledTimes(1);

  vi.setSystemTime(new Date('2026-11-25T05:01:59Z'));
  const request = new Request('http://localhost/api/markets/movers?category=gainers');
  const nearlyExpired = await GET(request);
  expect(nearlyExpired.headers.get('cache-control')).toBe('public, s-maxage=1, stale-while-revalidate=30');
  expect(await nearlyExpired.json()).toMatchObject(original);
  expect(upstream).toHaveBeenCalledTimes(1);

  vi.setSystemTime(new Date('2026-11-25T05:02:01Z'));
  const fallback = await GET(request);
  expect(fallback.headers.get('cache-control')).toBe('public, s-maxage=15');
  expect(await fallback.json()).toMatchObject(original);
  expect(await getMoversSnapshot('gainers', 25, { preferShared: true })).toEqual(original);
  expect(store.get('wows:market-movers:v1:gainers')).toEqual(original);
  expect(upstream).toHaveBeenCalledTimes(3);
});
