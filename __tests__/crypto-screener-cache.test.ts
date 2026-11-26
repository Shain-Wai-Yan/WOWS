import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/market-engine/crypto-pulse/state', () => ({
  state: { snapshot: null },
}));

const market = {
  id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', current_price: 60_200,
  market_cap: 1e12, market_cap_rank: 1,
};

const startTime = new Date('2026-11-26T12:00:00Z');

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(startTime);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shares a failed cold refresh, backs off and coalesces recovery', async () => {
  const fetchMarket = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetchMarket);
  const { GET } = await import('../app/api/crypto/screener/route');

  const failures = await Promise.all(Array.from({ length: 8 }, () => GET()));
  expect(fetchMarket).toHaveBeenCalledTimes(1);
  for (const response of failures) {
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Retry-After')).toBe('5');
  }

  fetchMarket.mockImplementation(async () => Response.json([market]));
  expect((await GET()).status).toBe(503);
  expect(fetchMarket).toHaveBeenCalledTimes(1);

  vi.setSystemTime(startTime.getTime() + 5_000);
  const recovered = await Promise.all(Array.from({ length: 8 }, () => GET()));
  expect(fetchMarket).toHaveBeenCalledTimes(2);
  for (const response of recovered) {
    expect(response.ok).toBe(true);
    expect(await response.json()).toMatchObject({ s: 'ok', data: [{ symbol: 'BTC' }] });
  }
});

it('serves the last good rows as stale to every caller when refresh returns no rows', async () => {
  const fetchMarket = vi.fn()
    .mockResolvedValueOnce(Response.json([market]))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetchMarket);
  const { GET } = await import('../app/api/crypto/screener/route');
  const initial = await (await GET()).json();

  vi.setSystemTime(startTime.getTime() + 60_001);
  const stale = await Promise.all(Array.from({ length: 8 }, () => GET()));
  expect(fetchMarket).toHaveBeenCalledTimes(2);
  for (const response of stale) {
    expect(response.headers.get('Cache-Control')).toContain('s-maxage=30');
    expect(await response.json()).toEqual({ ...initial, stale: true });
  }
});
