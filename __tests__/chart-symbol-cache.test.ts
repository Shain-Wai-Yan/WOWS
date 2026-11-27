import { afterEach, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('next/cache', () => ({
  unstable_cache: (load: (...args: string[]) => Promise<unknown>) => async (...args: string[]) => {
    const key = JSON.stringify(args);
    if (stored.has(key)) return stored.get(key);
    const value = await load(...args);
    stored.set(key, value);
    return value;
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  stored.clear();
});

function lookup(symbol: string) {
  return new Request(`http://localhost/api/tradingview/symbols?symbol=${encodeURIComponent(symbol)}`);
}

it('reuses verified curated metadata across route instances and keeps listing identity', async () => {
  vi.stubEnv('FINNHUB_API_KEY', '');
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({ chart: { result: [{
    meta: { symbol: '0700.HK', currency: 'HKD', fullExchangeName: 'HKSE', exchangeTimezoneName: 'Asia/Hong_Kong' },
  }] } }));
  vi.stubGlobal('fetch', fetch);

  const first = await (await import('../app/api/tradingview/symbols/route')).GET(lookup('HKEX:700'));
  expect(await first.json()).toMatchObject({ ticker: 'HKEX:700', currency_code: 'HKD', timezone: 'Asia/Hong_Kong' });
  expect(String(fetch.mock.calls[0][0])).toContain('/chart/0700.HK');

  vi.resetModules();
  const second = await (await import('../app/api/tradingview/symbols/route')).GET(lookup('hkex:700'));
  expect(await second.json()).toMatchObject({ ticker: 'HKEX:700', currency_code: 'HKD', timezone: 'Asia/Hong_Kong' });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('keeps a provider outage out of the shared cache and recovers on a cold route', async () => {
  vi.resetModules();
  vi.stubEnv('FINNHUB_API_KEY', '');
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ chart: { result: [{
      meta: { symbol: 'AAPL', currency: 'USD', fullExchangeName: 'Nasdaq', exchangeTimezoneName: 'America/New_York' },
    }] } }));
  vi.stubGlobal('fetch', fetch);
  const first = await (await import('../app/api/tradingview/symbols/route')).GET(lookup('AAPL'));
  expect(first.headers.get('Cache-Control')).toBe('no-store');
  expect(stored.size).toBe(0);

  vi.resetModules();
  const retry = await (await import('../app/api/tradingview/symbols/route')).GET(lookup('AAPL'));
  expect(await retry.json()).toMatchObject({ ticker: 'AAPL', timezone: 'America/New_York' });
  expect(stored.size).toBe(1);
  expect(fetch).toHaveBeenCalledTimes(2);
});
