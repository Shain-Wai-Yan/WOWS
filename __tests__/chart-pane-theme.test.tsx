// @vitest-environment jsdom
import React, { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UDFDatafeed } from "../lib/udf-datafeed";

vi.mock('@/lib/charting-library-loader', () => ({ loadChartingLibrary: async () => {} }));
vi.mock('@/lib/widget-theme', async () => import('../lib/widget-theme'));
vi.mock('@/lib/chart/live-theme', async () => import('../lib/chart/live-theme'));
vi.mock('@/lib/chart/replay/replay-controller', () => ({ ReplayController: class { dispose = vi.fn(); isReplayActive = () => false; } }));
vi.mock('@/lib/chart/replay/pane-datafeed-adapter', () => ({ PaneDatafeedAdapter: class { dispose = vi.fn(); } }));
vi.mock('@/lib/chart/replay/replay-types', () => ({ getDefaultReplayResolution: () => '15' }));
vi.mock('@/components/charts/ChartReplayBar', () => ({ ChartReplayBar: () => null }));
vi.mock('@/components/ChartSkeleton', () => ({ ChartError: () => null }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

import ChartPane, { type ChartPaneHandle } from "../components/charts/ChartPane";

const events = () => ({ subscribe: vi.fn(), unsubscribe: vi.fn() });
let ready: Promise<void>;
class TestWidget {
  static instances: TestWidget[] = [];
  theme: string;
  studies = [{ id: "rsi-custom", inputs: { length: 21 }, visible: true }];
  drawings = [{ id: "trend-line", points: [170, 200] }];
  range = { from: 100, to: 500 };
  currentSymbol = 'BTC';
  intervalEvents = events();
  symbolEvents = events();
  chart = {
    dataReady: vi.fn(async () => true), resetData: vi.fn(),
    symbol: () => this.currentSymbol, resolution: () => "1D", setChartType: vi.fn(),
    setSymbol: vi.fn(async (symbol: string) => { this.currentSymbol = symbol; }),
    setTimeFrame: vi.fn(),
    setVisibleRange: vi.fn(async () => {}), setResolution: vi.fn(async () => {}),
    getTimeScale: () => ({ barSpacingChanged: events, rightOffsetChanged: events }),
    onSymbolChanged: () => this.symbolEvents, onIntervalChanged: () => this.intervalEvents,
  };
  resetCache = vi.fn();
  changeTheme = vi.fn(async (theme: string) => { this.theme = theme; });
  applyOverrides = vi.fn(); remove = vi.fn(); subscribe = vi.fn(); unsubscribe = vi.fn(); onShortcut = vi.fn();
  constructor(options: { theme: string; symbol: string }) { this.theme = options.theme; this.currentSymbol = options.symbol; TestWidget.instances.push(this); }
  chartReady() { return ready; }
  activeChart() { return this.chart; }
}

let root: Root;
let host: HTMLDivElement;
const ref = createRef<ChartPaneHandle>();
const datafeed = {} as UDFDatafeed;
const callbacks = { onActivate: vi.fn(), onReady: vi.fn(), onRangeChange: vi.fn(), onRemoved: vi.fn(), shouldReportRange: () => false, onIntervalChange: vi.fn(), onSymbolChange: vi.fn() };
async function render(theme: "light" | "dark", interval = "1D", rangeDays = 365, symbol = 'BTC') {
  await act(async () => root.render(<ChartPane ref={ref} theme={theme} index={0} symbol={symbol} interval={interval} rangeDays={rangeDays} chartStyle={1} datafeed={datafeed} isActive isSplit={false} {...callbacks} />));
}

beforeEach(() => {
  TestWidget.instances = []; ready = Promise.resolve(); vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('TradingView', { widget: TestWidget });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

it("switches light/dark on the same live chart without resetting studies, drawings, viewport or subscriptions", async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  const studies = widget.studies; const drawings = widget.drawings; const range = widget.range;
  const readyCalls = callbacks.onReady.mock.calls.length;
  const rangeCalls = widget.chart.setTimeFrame.mock.calls.length;
  await render('light'); await render('dark');
  expect(TestWidget.instances).toHaveLength(1);
  expect(ref.current?.getWidget()).toBe(widget);
  expect(widget.changeTheme.mock.calls.map(([theme]) => theme)).toEqual(['light', 'dark']);
  expect(widget.studies).toBe(studies); expect(widget.drawings).toBe(drawings); expect(widget.range).toBe(range);
  expect(widget.studies[0].inputs.length).toBe(21);
  expect(widget.remove).not.toHaveBeenCalled(); expect(widget.unsubscribe).not.toHaveBeenCalled(); expect(callbacks.onRemoved).not.toHaveBeenCalled();
  expect(callbacks.onReady).toHaveBeenCalledTimes(readyCalls);
  expect(widget.chart.setTimeFrame).toHaveBeenCalledTimes(rangeCalls);
});

it("uses the latest theme when the user switches before the widget is ready", async () => {
  let resolve!: () => void; ready = new Promise<void>((done) => { resolve = done; });
  await render('dark'); await render('light');
  expect(TestWidget.instances).toHaveLength(1);
  const widget = TestWidget.instances[0];
  await act(async () => resolve());
  expect(widget.theme).toBe('light'); expect(widget.remove).not.toHaveBeenCalled();
  expect(ref.current?.getWidget()).toBe(widget);
});

it('retains crypto venue identity in TradingView symbol announcements', async () => {
  await render('dark');
  const announce = TestWidget.instances[0].symbolEvents.subscribe.mock.calls[0][1];
  await act(async () => announce({ ticker: 'BYBIT:BTCUSDT' }));
  expect(callbacks.onSymbolChange).toHaveBeenLastCalledWith(0, 'BYBIT:BTCUSDT');
  await act(async () => announce({ ticker: 'BITVAVO:BTCEUR' }));
  expect(callbacks.onSymbolChange).toHaveBeenLastCalledWith(0, 'BITVAVO:BTCEUR');
  await act(async () => announce({ ticker: 'NASDAQ:NVDA' }));
  expect(callbacks.onSymbolChange).toHaveBeenLastCalledWith(0, 'NVDA');
});

it('applies venue changes through the existing widget without losing chart state', async () => {
  await render('dark', '1D', 365, 'OKX:BTCUSDT');
  const widget = TestWidget.instances[0];
  await render('dark', '1D', 365, 'BYBIT:BTCUSDT');
  expect(widget.chart.setSymbol).toHaveBeenLastCalledWith('BYBIT:BTCUSDT');
  await render('dark', '1D', 365, 'OKX:BTCUSDT');
  expect(widget.chart.setSymbol).toHaveBeenLastCalledWith('OKX:BTCUSDT');
  expect(TestWidget.instances).toHaveLength(1);
  expect(widget.remove).not.toHaveBeenCalled();
  expect(widget.studies[0].inputs.length).toBe(21);
  expect(widget.drawings[0].id).toBe('trend-line');
});

it("sets the minute viewport before native data loading and ignores duplicate interval announcements", async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  const announce = widget.intervalEvents.subscribe.mock.calls[0][1] as (resolution: string, parameters: { timeframe?: unknown }) => void;
  const parameters: { timeframe?: unknown } = {};
  await act(async () => { announce('1', parameters); announce('1', {}); });
  expect(parameters.timeframe).toEqual({ type: 'period-back', value: '1D' });
  expect(callbacks.onIntervalChange).toHaveBeenCalledTimes(1);
  const explicit = { timeframe: { type: 'period-back', value: '5D' } };
  await act(async () => announce('1', explicit));
  expect(explicit.timeframe.value).toBe('5D');
});

it("sets the one-day range and minute resolution together before waiting for data", async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  let loaded!: (ready: boolean) => void;
  widget.chart.dataReady.mockImplementation(() => new Promise<boolean>((resolve) => { loaded = resolve; }));
  await render('dark', '1', 1);
  expect(widget.chart.setTimeFrame).toHaveBeenLastCalledWith({ val: { type: 'period-back', value: '1D' }, res: '1' });
  expect(widget.chart.setTimeFrame.mock.invocationCallOrder.at(-1)).toBeLessThan(widget.chart.dataReady.mock.invocationCallOrder.at(-1)!);
  expect(widget.chart.setResolution).not.toHaveBeenCalled();
  expect(widget.chart.setVisibleRange).not.toHaveBeenCalled();
  await act(async () => loaded(true));
  expect(widget.chart.setVisibleRange).not.toHaveBeenCalled();
  expect(TestWidget.instances).toHaveLength(1);
  expect(widget.studies[0].id).toBe('rsi-custom');
  expect(widget.remove).not.toHaveBeenCalled();
});

it("offers data retry for a stuck interval without removing the chart or studies", async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  widget.chart.dataReady.mockImplementation(() => new Promise<boolean>(() => {}));
  vi.useFakeTimers();
  try {
    await render('dark', '1', 1);
    await act(async () => vi.advanceTimersByTime(25000));
    const retry = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Retry chart data');
    expect(retry).toBeTruthy();
    await act(async () => retry!.click());
    expect(widget.resetCache).toHaveBeenCalledTimes(1);
    expect(widget.chart.resetData).toHaveBeenCalledTimes(1);
    expect(widget.remove).not.toHaveBeenCalled();
    expect(TestWidget.instances).toHaveLength(1);
    expect(widget.studies[0].inputs.length).toBe(21);
  } finally { vi.useRealTimers(); }
});

it("ignores a superseded minute load when the user switches intervals again", async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  let minuteLoaded!: (ready: boolean) => void;
  let fiveMinuteLoaded!: (ready: boolean) => void;
  widget.chart.dataReady
    .mockImplementationOnce(() => new Promise<boolean>((resolve) => { minuteLoaded = resolve; }))
    .mockImplementationOnce(() => new Promise<boolean>((resolve) => { fiveMinuteLoaded = resolve; }));
  vi.useFakeTimers();
  try {
    await render('dark', '1', 1);
    await render('dark', '5', 5);
    await act(async () => vi.advanceTimersByTime(25000));
    expect(host.textContent).toContain('Retry chart data');
    await act(async () => minuteLoaded(true));
    expect(host.textContent).toContain('Retry chart data');
    await act(async () => fiveMinuteLoaded(true));
    expect(host.textContent).not.toContain('Retry chart data');
    expect(widget.chart.setTimeFrame).toHaveBeenLastCalledWith({ val: { type: 'period-back', value: '5D' }, res: '5' });
    expect(widget.chart.setVisibleRange).not.toHaveBeenCalled();
    expect(TestWidget.instances).toHaveLength(1);
  } finally { vi.useRealTimers(); }
});

it("offers recovery when the library rejects a timeframe request", async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  widget.chart.setTimeFrame.mockImplementation(() => { throw new Error('Data unavailable'); });
  await render('dark', '1', 1);
  expect(host.textContent).toContain('Retry chart data');
  expect(widget.remove).not.toHaveBeenCalled();
});

it('does not echo a parent-requested interval back into another loading transition', async () => {
  await render('dark');
  const widget = TestWidget.instances[0];
  const announce = widget.intervalEvents.subscribe.mock.calls[0][1];
  await render('dark', '1', 1);
  await act(async () => announce('1', {}));
  expect(callbacks.onIntervalChange).not.toHaveBeenCalled();
});
