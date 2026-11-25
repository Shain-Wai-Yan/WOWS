// @vitest-environment jsdom
import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useLiveWatchlistPrices } from '@/hooks/useLiveWatchlistPrices';

const subscriptions = vi.hoisted(() => new Map<string, (tick: { price: number; timeMs: number }) => void>());
const cryptoSubscriptions = vi.hoisted(() => new Map<string, (tick: { symbol: string; last: number; timestamp: number }) => void>());
vi.mock('@/lib/live-ticks', () => ({ liveTicks: {
  subscribe(symbol: string, receive: (tick: { price: number; timeMs: number }) => void) {
    subscriptions.set(symbol, receive);
    return () => subscriptions.delete(symbol);
  },
} }));
vi.mock('@/lib/market-engine/market-data-hub', () => ({ marketDataHub: {
  subscribeTicker(_venue: string, symbol: string, receive: (tick: { symbol: string; last: number; timestamp: number }) => void) {
    cryptoSubscriptions.set(symbol, receive);
    return () => cryptoSubscriptions.delete(symbol);
  },
} }));

it('commits separate buffered frames and resumes streaming after the symbol set changes', async () => {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  const host = document.createElement('div');
  const root = createRoot(host);

  function Watchlist({ symbols }: { symbols: string[] }) {
    const live = useLiveWatchlistPrices(symbols.map((symbol) => ({ symbol, currentPrice: 100, changePercent: 0, quoteCurrency: 'USD' })));
    return <>{symbols.map((symbol) => <output key={symbol} data-symbol={symbol}>{live[symbol]?.currentPrice ?? 100}</output>)}</>;
  }

  const render = (symbols: string[]) => act(async () => {
    root.render(<StrictMode><Watchlist symbols={symbols} /></StrictMode>);
  });
  const tick = (symbol: string, price: number) => subscriptions.get(symbol)?.({ price, timeMs: 1000 });
  const runFrame = () => {
    const entry = frames.entries().next().value;
    if (!entry) throw new Error('Expected a scheduled quote frame');
    frames.delete(entry[0]);
    entry[1](0);
  };
  const price = (symbol: string) => host.querySelector(`[data-symbol="${symbol}"]`)?.textContent;

  try {
    await render(['AAPL', 'MSFT']);
    await act(async () => {
      tick('AAPL', 105);
      runFrame();
      tick('MSFT', 97);
      runFrame();
    });
    expect(price('AAPL')).toBe('105');
    expect(price('MSFT')).toBe('97');

    tick('AAPL', 106);
    await render(['MSFT']);
    expect(frames.size).toBe(0);
    await act(async () => {
      tick('MSFT', 99);
      runFrame();
    });
    expect(price('MSFT')).toBe('99');

    await render(['BTC']);
    const receiveCrypto = cryptoSubscriptions.get('BTC-USDT');
    expect(receiveCrypto).toBeDefined();
    await act(async () => {
      receiveCrypto?.({ symbol: 'BTC/USDT', last: 110, timestamp: 1000 });
      runFrame();
    });
    expect(price('BTC')).toBe('110');
    receiveCrypto?.({ symbol: 'BTC/EUR', last: 105, timestamp: 2000 });
    expect(frames.size).toBe(0);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
