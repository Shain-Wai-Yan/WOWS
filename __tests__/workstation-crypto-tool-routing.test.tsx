// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

const child = vi.hoisted(() => vi.fn());
vi.mock('@/components/market-engine/VenueLadder', () => ({ default: () => { child('venues'); return null; } }));
vi.mock('@/components/market-engine/OrderBookPane', () => ({ default: () => { child('book'); return null; } }));
vi.mock('@/components/trade/TradeTape', () => ({ default: () => { child('tape'); return null; } }));
vi.mock('@/components/trade/MarketDataLog', () => ({ default: () => null }));
vi.mock('@/components/trade/MarketDepthVisualizer', () => ({ default: () => null }));
vi.mock('@/components/trade/PairInfoView', () => ({ default: () => null }));

import MarketToolPanel from '../components/market-engine/MarketToolPanel';
import BottomTerminalDock from '../components/trade/BottomTerminalDock';

it('does not mount crypto subscriptions for a linked stock, then enables them for a crypto pair', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  child.mockClear();
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  const render = (symbol: string) => root.render(<>
    <MarketToolPanel symbol={symbol} primaryVenue="okx" onSelectPrimaryVenue={() => {}} />
    <BottomTerminalDock symbol={symbol} compact />
  </>);
  try {
    await act(async () => render('NVDA'));
    expect(child).not.toHaveBeenCalled();
    expect(host.textContent).toContain('requires a crypto pair');
    await act(async () => render('BTC/USDT'));
    expect(child.mock.calls.map(([name]) => name)).toEqual(expect.arrayContaining(['venues', 'book', 'tape']));
  } finally {
    await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals();
  }
});
