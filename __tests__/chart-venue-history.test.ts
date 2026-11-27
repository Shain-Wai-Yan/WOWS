import { afterEach, expect, it, vi } from 'vitest';

const { provider, readSeries } = vi.hoisted(() => ({ provider: vi.fn(), readSeries: vi.fn() }));
vi.mock('@/lib/providers/venue-history', () => ({ fetchVenueHistory: provider }));
vi.mock('@/lib/warm-cache/refresh', () => ({ WARM_RESOLUTION: 'D' }));
vi.mock('@/lib/warm-cache/store', () => ({ readSeries }));

import { GET } from '../app/api/tradingview/history/route';
import { curatedChartSymbol } from '../lib/curated-chart-symbol';
import { formatForTVWidgets } from '../lib/seo/symbol-format';
import { SYMBOL_DIRECTORY } from '../lib/seo/symbol-universe';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); provider.mockReset(); readSeries.mockReset(); });

it('uses the curated Hong Kong listing for settled history and keeps recent candles on the provider', async () => {
  const today = Math.floor(Date.now() / 86_400_000) * 86_400;
  const before = today - 5 * 86_400;
  const start = today - 20 * 86_400;
  const t = [start, before, today - 86_400];
  const prices = [10, 11, 12];
  readSeries.mockResolvedValue({
    lastTime: t[2], updatedAt: Date.now(),
    payload: { t, o: prices, h: prices, l: prices, c: prices, v: prices },
  });
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({ chart: { result: [{
    timestamp: [today], indicators: { quote: [{ open: [13], high: [13], low: [13], close: [13], volume: [1] }] },
    meta: { symbol: '0700.HK', exchangeTimezoneName: 'Asia/Hong_Kong' },
  }] } }));
  vi.stubGlobal('fetch', fetch);
  const query = (from: number, to: number) => GET(new Request(`http://localhost/api/tradingview/history?symbol=HKEX:700&resolution=D&from=${from}&to=${to}`));

  const completed = await query(start, before);
  expect(readSeries).toHaveBeenCalledWith('0700.HK', 'D');
  expect(completed.headers.get('X-Cache')).toBe('WARM');
  expect(await completed.json()).toMatchObject({ s: 'ok', c: [10, 11] });
  expect(fetch).not.toHaveBeenCalled();

  const recent = await query(today - 86_400, Math.floor(Date.now() / 1000) + 1);
  expect(await recent.json()).toMatchObject({ s: 'ok', c: [13] });
  expect(readSeries).toHaveBeenCalledTimes(1);
  expect(String(fetch.mock.calls[0][0])).toContain('/chart/0700.HK');
});

it('resolves every directory widget symbol without merging listings on other exchanges', () => {
  for (const { symbol, exchange } of SYMBOL_DIRECTORY) {
    expect(curatedChartSymbol(formatForTVWidgets(symbol)), symbol).toBe(symbol);
    expect(curatedChartSymbol(`${exchange}:${symbol}`), symbol).toBe(symbol);
  }
  expect(curatedChartSymbol('NYSE:SAP')).toBe('SAP');
  expect(curatedChartSymbol('FWB:SAP')).toBeUndefined();
  expect(curatedChartSymbol('BINANCE:BRK.B')).toBeUndefined();
});

it.each([
  ['HKEX:700', '1', '0700.HK', '1m'],
  ['LSE:BP.', '5', 'BP.L', '5m'],
  ['XETRA:SAP', '15', 'SAP.DE', '15m'],
  ['XETRA:SAP.DE', '30', 'SAP.DE', '30m'],
  ['XETR:SAP', '60', 'SAP.DE', '60m'],
  ['NYSE:BRK.B', 'W', 'BRK-B', '1wk'],
  ['BRK-B', 'M', 'BRK-B', '1mo'],
  ['BRK.B', '1W', 'BRK-B', '1wk'],
  ['NYSE:SAP', '1M', 'SAP', '1mo'],
])('routes %s at %s to Yahoo listing %s without reading daily warm data', async (symbol, resolution, ticker, interval) => {
  const from = 1_790_000_000;
  const to = from + 600;
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({ chart: { result: [{
    timestamp: [from + 60],
    indicators: { quote: [{ open: [13], high: [13], low: [13], close: [13], volume: [1] }] },
  }] } }));
  vi.stubGlobal('fetch', fetch);
  const params = new URLSearchParams({ symbol, resolution, from: String(from), to: String(to) });
  const response = await GET(new Request(`http://localhost/api/tradingview/history?${params}`));
  expect(await response.json()).toMatchObject({ s: 'ok', c: [13] });
  expect(fetch).toHaveBeenCalledTimes(1);
  const providerUrl = new URL(String(fetch.mock.calls[0][0]));
  expect(providerUrl.hostname).toBe('query1.finance.yahoo.com');
  expect(providerUrl.pathname).toBe(`/v8/finance/chart/${ticker}`);
  expect(providerUrl.searchParams.get('interval')).toBe(interval);
  expect(readSeries).not.toHaveBeenCalled();
});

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
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({ data: [] })); vi.stubGlobal('fetch', fetch);
  const response = await GET(new Request('http://localhost/api/tradingview/history?symbol=OKX:ETHUSDT&resolution=1&from=1790000000&to=1790000600'));
  expect((await response.json()).s).toBe('no_data');
  expect(fetch.mock.calls.length).toBeGreaterThan(1);
  for (const [url] of fetch.mock.calls) expect(String(url)).toContain('https://www.okx.com/');
  expect(provider).not.toHaveBeenCalled();
});
