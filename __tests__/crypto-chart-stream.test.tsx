// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Candle, Trade } from '../lib/market-engine/types';

const stream = vi.hoisted(() => ({
  trades: [] as Array<(trade: Trade) => void>,
  candles: [] as Array<(candle: Candle) => void>,
  releases: [] as Array<ReturnType<typeof vi.fn>>,
  candleSubscriptions: vi.fn(), tradeSubscriptions: vi.fn(),
}));
vi.mock('../lib/market-engine/trade-store.ts', () => ({ tradeStore: {
  subscribeRawTrades: (venue: string, pair: string, cb: (trade: Trade) => void) => {
    stream.tradeSubscriptions(venue, pair); stream.trades.push(cb);
    const release = vi.fn(); stream.releases.push(release); return release;
  },
} }));
vi.mock('../lib/market-engine/ccxt-runtime.ts', () => ({ cryptoMarketAdapter: {
  subscribeCandles: (venue: string, pair: string, timeframe: string, cb: (candle: Candle) => void) => {
    stream.candleSubscriptions(venue, pair, timeframe); stream.candles.push(cb);
    const release = vi.fn(); stream.releases.push(release); return release;
  },
} }));
vi.mock('../lib/live-ticks.ts', () => ({ liveTicks: {
  subscribe: vi.fn(() => vi.fn()), isSymbolAccepted: () => true, onAcceptedChange: () => () => {},
} }));

import { UDFDatafeed } from '../lib/udf-datafeed';
import { PaneDatafeedAdapter } from '../lib/chart/replay/pane-datafeed-adapter';
import { useLiveSymbolStatus } from '../hooks/useLiveSymbolStatus';
import { SUPPORTED_CRYPTO_VENUES } from '../lib/market-engine/types';
import { chartVenueSymbol } from '../lib/chart/venue-symbol';

let feed: UDFDatafeed;
let root: Root | undefined;
let host: HTMLDivElement | undefined;
const symbol = { ticker: 'OKX:BTCUSDT', name: 'BTC' };
const candle = (offset = 0): Candle => ({ ts: Math.floor(Date.now() / 60_000) * 60_000 + offset,
  open: 80_000, high: 80_100, low: 79_900, close: 80_020, volume: 12 });
const print = (price: number) => ({ price, timestamp: Date.now() } as Trade);
const flushFrame = () => vi.advanceTimersByTime(20);

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-25T16:20:05Z'));
  vi.clearAllMocks(); stream.trades = []; stream.candles = []; stream.releases = [];
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 16));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  feed = new UDFDatafeed('/api/tradingview');
});
afterEach(async () => {
  feed.destroy();
  if (root) await act(async () => root!.unmount());
  root = undefined; host?.remove(); host = undefined;
  vi.useRealTimers(); vi.unstubAllGlobals();
});

it('streams complete exchange candles without a cached history seed or a poll, then folds trades and rolls over', () => {
  const received = vi.fn(); const status = vi.fn();
  feed.subscribeBars(symbol, '1', received, 'one-minute', undefined, status);
  expect(stream.candleSubscriptions).toHaveBeenCalledWith('okx', 'BTC/USDT', '1m');
  expect(stream.tradeSubscriptions).toHaveBeenCalledWith('okx', 'BTC/USDT');
  stream.candles[0](candle()); flushFrame();
  expect(received).toHaveBeenLastCalledWith({ time: candle().ts, open: 80000, high: 80100, low: 79900, close: 80020, volume: 12 });
  expect(status).toHaveBeenLastCalledWith(true);
  stream.trades[0](print(80_050)); flushFrame();
  expect(received.mock.lastCall![0]).toMatchObject({ close: 80050, volume: 12 });
  stream.candles[0]({ ...candle(60_000), close: 80_030, volume: 2 }); flushFrame();
  expect(received.mock.lastCall![0]).toMatchObject({ time: candle(60_000).ts, close: 80030, volume: 2 });
  const count = received.mock.calls.length;
  stream.candles[0](candle(-60_000)); flushFrame();
  expect(received).toHaveBeenCalledTimes(count);
});

it('expires a silent feed, recovers on a fresh candle, and releases both channels on an interval switch', () => {
  const status = vi.fn(); const received = vi.fn();
  feed.subscribeBars(symbol, '1', received, 'old', undefined, status);
  stream.candles[0](candle()); flushFrame();
  vi.advanceTimersByTime(20_000);
  expect(status).toHaveBeenLastCalledWith(false);
  stream.candles[0](candle()); flushFrame();
  expect(status).toHaveBeenLastCalledWith(true);
  feed.unsubscribeBars('old');
  stream.releases.forEach((release) => expect(release).toHaveBeenCalledTimes(1));
  const count = received.mock.calls.length;
  stream.candles[0](candle()); stream.trades[0](print(80_060)); flushFrame();
  expect(received).toHaveBeenCalledTimes(count);
  feed.subscribeBars(symbol, '1D', received, 'daily');
  expect(stream.candleSubscriptions).toHaveBeenLastCalledWith('okx', 'BTC/USDT', '1d');
});

it('rejects stale callbacks after TradingView reuses a subscription ID for another interval', () => {
  const received = vi.fn();
  feed.subscribeBars(symbol, '1', received, 'reused');
  feed.unsubscribeBars('reused');
  feed.subscribeBars(symbol, '1D', received, 'reused');
  stream.candles[0](candle()); stream.trades[0](print(80_060)); flushFrame();
  expect(received).not.toHaveBeenCalled();
  const daily = { ...candle(), ts: Date.UTC(2026, 9, 25) };
  stream.candles[1](daily); flushFrame();
  expect(received.mock.lastCall![0]).toMatchObject({ time: daily.ts, close: daily.close });
});

it('switches live trades and candles across every ladder venue and ignores the previous venue', () => {
  const received = vi.fn();
  SUPPORTED_CRYPTO_VENUES.forEach((venue, index) => {
    feed.unsubscribeBars('venue-chart');
    const ticker = chartVenueSymbol('BTCUSD', venue);
    feed.subscribeBars({ ticker, name: ticker }, '1', received, 'venue-chart');
    const pair = venue === 'kraken' ? 'BTC/USD' : venue === 'bitvavo' ? 'BTC/EUR' : 'BTC/USDT';
    expect(stream.tradeSubscriptions).toHaveBeenLastCalledWith(venue, pair);
    expect(stream.candleSubscriptions).toHaveBeenLastCalledWith(venue, pair, '1m');
    const count = received.mock.calls.length;
    if (index > 0) {
      stream.candles[index - 1](candle()); stream.trades[index - 1](print(1)); flushFrame();
      expect(received).toHaveBeenCalledTimes(count);
    }
    stream.candles[index]({ ...candle(), close: 80_000 + index }); flushFrame();
    expect(received.mock.lastCall![0].close).toBe(80_000 + index);
  });
  feed.unsubscribeBars('venue-chart');
  stream.releases.forEach((release) => expect(release).toHaveBeenCalledTimes(1));
});

it('drives the badge from the chart subscription despite a different worker acceptance status', async () => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  const replay = { shouldSuppressLiveTicks: () => false, registerRealtimeCallback: vi.fn(), unregisterRealtimeCallback: vi.fn() };
  function Badge({ live }: { live: boolean }) { return <span>{useLiveSymbolStatus('BTC', live).label}</span>; }
  const render = (live: boolean) => act(() => root!.render(<Badge live={live} />));
  await render(false);
  expect(host.textContent).toBe('Delayed');
  const adapter = new PaneDatafeedAdapter('pane:1', feed, replay as never, (live) => { render(live); });
  adapter.subscribeBars(symbol as never, '1' as never, vi.fn(), 'chart', vi.fn());
  await act(async () => { stream.candles[0](candle()); flushFrame(); });
  expect(host.textContent).toBe('Live');
  await act(async () => { vi.advanceTimersByTime(20_000); });
  expect(host.textContent).toBe('Delayed');
  await act(async () => adapter.dispose());
});
