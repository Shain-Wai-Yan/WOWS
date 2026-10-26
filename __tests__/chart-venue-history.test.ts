import { afterEach, expect, it, vi } from 'vitest';

const provider = vi.hoisted(() => vi.fn());
vi.mock('@/lib/providers/venue-history', () => ({ fetchVenueHistory: provider }));
vi.mock('@/lib/warm-cache/refresh', () => ({ WARM_RESOLUTION: 'D' }));
vi.mock('@/lib/warm-cache/store', () => ({ readSeries: vi.fn() }));
vi.mock('@/lib/seo/symbol-universe', () => ({ SYMBOL_UNIVERSE: [] }));

import { GET } from '../app/api/tradingview/history/route';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); provider.mockReset(); });

it.each([
  ['BYBIT:BTCUSDT', 'bybit', 'BTCUSDT'],
  ['KRAKEN:BTCUSD', 'kraken', 'BTCUSD'],
  ['BITVAVO:BTCEUR', 'bitvavo', 'BTCEUR'],
  ['HTX:BTCUSDT', 'htx', 'BTCUSDT'],
  ['CRYPTOCOM:BTCUSDT', 'cryptocom', 'BTCUSDT'],
  ['UPBIT:BTCUSDT', 'upbit', 'BTCUSDT'],
])('fetches %s history only from the selected exchange', async (symbol, venue, pair) => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  provider.mockResolvedValue([{ time: 1_790_000_060, open: 11, high: 12, low: 10, close: 12, volume: 5 }]);
  const response = await GET(new Request(`http://localhost/api/tradingview/history?symbol=${symbol}&resolution=1&from=1790000000&to=1790000600`));
  expect(provider).toHaveBeenCalledWith(venue, pair, '1m', 1_790_000_000, 1_790_000_600);
  expect(await response.json()).toMatchObject({ s: 'ok', c: [12], coveredFrom: 1_790_000_060 });
  expect(response.headers.get('X-Provider-Status')).toBe(venue);
  expect(fetch).not.toHaveBeenCalled();
});

it('returns a retryable error instead of switching exchanges when selected history fails', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  provider.mockRejectedValue(new Error('connection interrupted'));
  const response = await GET(new Request('http://localhost/api/tradingview/history?symbol=KRAKEN:ETHUSD&resolution=1&from=1790000000&to=1790000600'));
  expect(await response.json()).toMatchObject({ s: 'error' });
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(fetch).not.toHaveBeenCalled();
});

it('keeps an empty OKX history request and its older-data probe on OKX', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ data: [] })); vi.stubGlobal('fetch', fetch);
  const response = await GET(new Request('http://localhost/api/tradingview/history?symbol=OKX:ETHUSDT&resolution=1&from=1790000000&to=1790000600'));
  expect((await response.json()).s).toBe('no_data');
  expect(fetch).toHaveBeenCalled();
  for (const [url] of fetch.mock.calls) expect(String(url)).toContain('https://www.okx.com/');
  expect(provider).not.toHaveBeenCalled();
});
