import { describe, expect, it } from 'vitest';
import type { Bar, ResolutionString } from '../public/charting_library/datafeed-api';
import {
  ReplayController,
  aggregateReplayBar,
  buildPartialReplayBar,
  findParentBarForChild,
} from '../lib/chart/replay/replay-controller';
import {
  getAvailableReplayIntervals,
  isReplayResolutionAvailable,
  type ReplayStateReport,
} from '../lib/chart/replay/replay-types';

const DAY = 86_400_000;
const CUTOFF = Date.UTC(2025, 0, 2);

const bar = (time: number, open = 100, high = 110, low = 90, close = 105): Bar => ({
  time,
  open,
  high,
  low,
  close,
  volume: 10,
});

function chartHarness() {
  return {
    widget: { resetCache() {} },
    chart: {
      resetData() {},
      dataReady: async () => {},
      applyOverrides() {},
    },
  };
}

describe('replay candle construction', () => {
  it('keeps aggregate OHLCV monotonic while child bars form a parent candle', () => {
    const first = aggregateReplayBar(null, bar(CUTOFF + 60_000, 100, 104, 98, 103), CUTOFF);
    const second = aggregateReplayBar(first, bar(CUTOFF + 120_000, 103, 108, 101, 107), CUTOFF);

    expect(second).toEqual({
      time: CUTOFF,
      open: 100,
      high: 108,
      low: 98,
      close: 107,
      volume: 20,
    });
  });

  it('builds bounded partial candles and returns the exact final candle at completion', () => {
    const final = bar(CUTOFF, 100, 115, 92, 110);
    const partial = buildPartialReplayBar(final, 0.5);

    expect(partial.high).toBeLessThanOrEqual(final.high);
    expect(partial.low).toBeGreaterThanOrEqual(final.low);
    expect(partial.volume).toBe(5);
    expect(buildPartialReplayBar(final, 1)).toEqual(final);
  });

  it('maps a child update to the selected parent candle at the inclusive boundary', () => {
    const parents = [bar(CUTOFF), bar(CUTOFF + DAY)];
    expect(findParentBarForChild(CUTOFF + 60 * 60_000, parents)?.time).toBe(CUTOFF);
  });
});

describe('replay interval availability', () => {
  const NOW = Date.UTC(2026, 8, 18);

  it('disables minute history outside provider retention while keeping hourly replay', () => {
    const oldReplay = NOW - 240 * DAY;
    expect(isReplayResolutionAvailable('15', oldReplay, NOW)).toBe(false);
    expect(isReplayResolutionAvailable('60', oldReplay, NOW)).toBe(true);

    const options = getAvailableReplayIntervals('1D', oldReplay, NOW);
    expect(options.find((option) => option.value === '15')?.disabled).toBe(true);
    expect(options.find((option) => option.value === '60')?.disabled).toBeUndefined();
    expect(options.find((option) => option.value === 'chart')?.disabled).toBeUndefined();
  });

  it('keeps lower intervals available for recent replay dates', () => {
    const options = getAvailableReplayIntervals('1D', NOW - 7 * DAY, NOW);
    expect(options.every((option) => !option.disabled)).toBe(true);
  });
});

describe('ReplayController boundaries', () => {
  it('refuses an empty replay without suppressing the live chart', async () => {
    const reports: ReplayStateReport[] = [];
    const controller = new ReplayController('test', (state) => reports.push(state));
    const { widget, chart } = chartHarness();

    expect(
      await controller.enterReplay(
        widget as never,
        chart as never,
        'AAPL',
        '1D',
        '1D',
        CUTOFF,
        []
      )
    ).toBe(false);
    expect(controller.isReplayActive()).toBe(false);
    expect(controller.shouldSuppressLiveTicks()).toBe(false);
    expect(reports.at(-1)?.isLoading).toBe(false);
  });

  it('hides the selected candle until the first direct replay step reveals it', async () => {
    const reports: ReplayStateReport[] = [];
    const delivered: Bar[] = [];
    const controller = new ReplayController('test', (state) => reports.push(state));
    const { widget, chart } = chartHarness();

    await controller.enterReplay(
      widget as never,
      chart as never,
      'AAPL',
      '1D',
      '1D',
      CUTOFF,
      [bar(CUTOFF), bar(CUTOFF + DAY)],
      [bar(CUTOFF), bar(CUTOFF + DAY)]
    );
    controller.registerRealtimeCallback(
      'sub',
      'AAPL',
      '1D' as ResolutionString,
      (next) => delivered.push(next)
    );

    expect(controller.getHistoryBoundaryMs()).toBe(CUTOFF - 1);
    expect(await controller.stepForward(0)).toBe(true);
    expect(delivered.at(-1)?.time).toBe(CUTOFF);
    expect(controller.getHistoryBoundaryMs()).toBe(CUTOFF);
    expect(reports.at(-1)?.symbol).toBe('AAPL');
    expect(reports.at(-1)?.hasMoreBars).toBe(true);
  });

  it('forms the selected parent candle from lower-timeframe bars', async () => {
    const delivered: Bar[] = [];
    const controller = new ReplayController('test');
    const { widget, chart } = chartHarness();

    await controller.enterReplay(
      widget as never,
      chart as never,
      'AAPL',
      '1D',
      '15',
      CUTOFF,
      [bar(CUTOFF + 15 * 60_000)],
      [bar(CUTOFF), bar(CUTOFF + DAY)]
    );
    controller.registerRealtimeCallback(
      'sub',
      'NASDAQ:AAPL',
      'D' as ResolutionString,
      (next) => delivered.push(next)
    );

    expect(await controller.stepForward(0)).toBe(true);
    expect(delivered.at(-1)?.time).toBe(CUTOFF);
    expect(controller.getHistoryBoundaryMs()).toBe(CUTOFF);
  });

  it('keeps the working interval when a replacement interval has no future bars', async () => {
    const reports: ReplayStateReport[] = [];
    const controller = new ReplayController('test', (state) => reports.push(state));
    const { widget, chart } = chartHarness();

    await controller.enterReplay(
      widget as never,
      chart as never,
      'AAPL',
      '1D',
      '1D',
      CUTOFF,
      [bar(CUTOFF), bar(CUTOFF + DAY)]
    );

    expect(
      await controller.setReplayResolution(widget as never, chart as never, '1', async () => [])
    ).toBe(false);
    expect(reports.at(-1)?.replayResolution).toBe('1D');
    expect(reports.at(-1)?.hasMoreBars).toBe(true);
  });

  it('does not rewind or replay a completed parent when switching to a child interval', async () => {
    const delivered: Bar[] = [];
    const reports: ReplayStateReport[] = [];
    const controller = new ReplayController('test', (state) => reports.push(state));
    const { widget, chart } = chartHarness();
    const parents = [bar(CUTOFF), bar(CUTOFF + DAY), bar(CUTOFF + 2 * DAY)];

    await controller.enterReplay(
      widget as never,
      chart as never,
      'AAPL',
      '1D',
      '1D',
      CUTOFF,
      parents,
      parents
    );
    controller.registerRealtimeCallback(
      'sub',
      'AAPL',
      '1D' as ResolutionString,
      (next) => delivered.push(next)
    );
    await controller.stepForward(0);

    const selectedDayChild = bar(CUTOFF + 15 * 60_000);
    const nextDayChild = bar(CUTOFF + DAY + 15 * 60_000);
    expect(
      await controller.setReplayResolution(
        widget as never,
        chart as never,
        '15',
        async () => [selectedDayChild, nextDayChild]
      )
    ).toBe(true);

    expect(controller.getHistoryBoundaryMs()).toBe(CUTOFF);
    expect(await controller.stepForward(0)).toBe(true);
    expect(delivered.at(-1)?.time).toBe(CUTOFF + DAY);
    expect(reports.at(-1)?.currentTimeMs).toBe(nextDayChild.time);
  });
});
