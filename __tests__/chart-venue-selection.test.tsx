// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { CryptoVenue } from '../lib/market-engine/types';

const feed = vi.hoisted(() => ({ prefetch: vi.fn(), retainLiveWarm: vi.fn(), destroy: vi.fn() }));
const pane = vi.hoisted(() => ({ props: new Map<number, { symbol: string; onSymbolChange: (index: number, symbol: string) => void }>(), mounts: 0 }));
vi.mock('@/lib/udf-datafeed', () => ({ UDFDatafeed: class {
  prefetch = feed.prefetch; retainLiveWarm = feed.retainLiveWarm; destroy = feed.destroy;
} }));
vi.mock('@/components/charts/ChartPane', () => ({ default: function MockChartPane(props: { index: number; symbol: string; onSymbolChange: (index: number, symbol: string) => void }) {
  pane.props.set(props.index, props);
  React.useEffect(() => { pane.mounts++; }, []);
  return <div data-pane={props.index}>{props.symbol}</div>;
} }));
vi.mock('@/components/charts/ChartTradeOverlay', () => ({ default: () => null }));
vi.mock('@/components/trade/BottomTerminalDock', () => ({ default: () => null }));
vi.mock('@/components/charts/IndicatorModal', () => ({ IndicatorModal: () => null }));
vi.mock('@/components/charts/LayoutPicker', () => ({ default: () => null }));
vi.mock('@/components/charts/WorkspaceMenu', () => ({ default: () => null }));
vi.mock('@/hooks/useResolvedTheme', () => ({ default: () => 'dark' }));
vi.mock('@/hooks/useLiveSymbolStatus', () => ({ default: () => ({ label: 'Delayed' }) }));
vi.mock('@/hooks/useIsDesktopViewport', () => ({ default: () => true }));
vi.mock('@/hooks/useDeviceTier', () => ({ default: () => 4, DEFAULT_PANES: 4 }));
vi.mock('@/hooks/useIsMobileLandscape', () => ({ default: () => false }));
vi.mock('@/lib/tradingview-crosshair-sync', () => ({ TradingViewCrosshairSyncEngine: class {
  setEnabled() {} attach() {} detach() {} destroy() {}
} }));

import AdvancedChart from '../components/AdvancedChart';

it('routes a ladder venue change to chart panes and their history warmup without remounting charts', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.clearAllMocks(); pane.props.clear(); pane.mounts = 0;
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  const symbols = ['BTCUSD', 'NVDA'];
  const render = (venue: CryptoVenue) => act(async () => root.render(
    <AdvancedChart symbols={symbols} defaultPanes={2} primaryVenue={venue} isWorkstationRoute />,
  ));
  try {
    await render('okx');
    expect(pane.props.get(0)?.symbol).toBe('OKX:BTCUSDT');
    expect(pane.props.get(1)?.symbol).toBe('NVDA');
    const mounts = pane.mounts;
    await render('bybit');
    expect(pane.props.get(0)?.symbol).toBe('BYBIT:BTCUSDT');
    expect(feed.prefetch).toHaveBeenCalledWith('BYBIT:BTCUSDT', 'D');
    expect(feed.retainLiveWarm).toHaveBeenLastCalledWith(['BYBIT:BTCUSDT', 'NVDA']);
    // TradingView's symbol announcement must not put the chart back on OKX.
    await act(async () => pane.props.get(0)!.onSymbolChange(0, 'BYBIT:BTCUSDT'));
    expect(pane.props.get(0)?.symbol).toBe('BYBIT:BTCUSDT');
    await render('bitvavo');
    expect(pane.props.get(0)?.symbol).toBe('BITVAVO:BTCEUR');
    await act(async () => pane.props.get(0)!.onSymbolChange(0, 'BITVAVO:BTCEUR'));
    await render('okx');
    expect(pane.props.get(0)?.symbol).toBe('OKX:BTCUSDT');
    expect(pane.props.get(1)?.symbol).toBe('NVDA');
    expect(pane.mounts).toBe(mounts);
  } finally {
    await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals();
  }
});
