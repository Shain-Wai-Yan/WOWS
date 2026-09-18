'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped window.TradingView global */

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { ForwardedRef } from 'react';
import { loadChartingLibrary } from '@/lib/charting-library-loader';
import { chartingLibraryOverrides } from '@/lib/widget-theme';
import type { ResolvedTheme } from '@/lib/widget-theme';
import type { ScaleReport } from '@/lib/chart-sync';
import { ReplayController } from '@/lib/chart/replay/replay-controller';
import { PaneDatafeedAdapter } from '@/lib/chart/replay/pane-datafeed-adapter';
import { ChartReplayBar } from '@/components/charts/ChartReplayBar';
import { getDefaultReplayResolution, type ReplayStateReport } from '@/lib/chart/replay/replay-types';
import type { UDFDatafeed } from '@/lib/udf-datafeed';

export type { ScaleReport };

export interface ChartPaneHandle {
  getWidget(): any;
  getChart(): any;
  startReplay(): Promise<void>;
  isReplayActive(): boolean;
}

/** How many times the opening range is retried before the pane keeps what it has. */
const RANGE_ATTEMPTS = 5;

/** Base gap between retries; it lengthens with each attempt. */
const RANGE_RETRY_MS = 400;

const EMPTY_REPLAY_STATE: ReplayStateReport = {
  isActive: false,
  isSelectingCandle: false,
  isLoading: false,
  isAnimating: false,
  isPlaying: false,
  speedMs: 1000,
  symbol: null,
  chartResolution: '1D',
  replayResolution: '15',
  currentTimeMs: null,
  hasMoreBars: false,
};

interface ChartPaneProps {
  index: number;
  symbol: string;
  interval: string;
  rangeDays: number;
  chartStyle: number;
  theme: ResolvedTheme;
  datafeed: UDFDatafeed;
  isActive: boolean;
  showRing: boolean;
  isSplit: boolean;
  onActivate: (index: number) => void;
  onReady: (index: number, chart: any) => void;
  onRangeChange: (event: ScaleReport) => void;
  onRemoved: (index: number) => void;
  shouldReportRange: (index: number) => boolean;
}

function ChartPaneInner(
  {
    index,
    symbol,
    interval,
    rangeDays,
    chartStyle,
    theme,
    datafeed,
    isActive,
    showRing,
    isSplit,
    onActivate,
    onReady,
    onRangeChange,
    onRemoved,
    shouldReportRange,
  }: ChartPaneProps,
  ref: ForwardedRef<ChartPaneHandle>
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<any>(null);
  const chartRef = useRef<any>(null);
  const readyRef = useRef(false);
  const replayStartGenerationRef = useRef(0);
  const [readyTick, setReadyTick] = useState(0);

  // Pane-scoped ReplayController & Datafeed Adapter
  const paneId = `pane_${index}`;
  const [replayState, setReplayState] = useState<ReplayStateReport>(EMPTY_REPLAY_STATE);

  const replayControllerRef = useRef<ReplayController | null>(null);
  if (!replayControllerRef.current) {
    replayControllerRef.current = new ReplayController(paneId, setReplayState);
  }
  const replayController = replayControllerRef.current;

  const paneDatafeed = useMemo(
    () => new PaneDatafeedAdapter(paneId, datafeed, replayController),
    [paneId, datafeed, replayController]
  );

  const startReplay = useCallback(async () => {
    const widget = widgetRef.current;
    const chart = chartRef.current;
    if (!widget || !chart) return;
    const request = ++replayStartGenerationRef.current;

    // A new cutoff must be selected against the full chart, not the history
    // currently truncated by an active replay session.
    if (replayController.isReplayActive()) {
      await replayController.exitReplay(widget, chart);
      if (
        request !== replayStartGenerationRef.current ||
        widgetRef.current !== widget ||
        chartRef.current !== chart
      ) return;
    }

    const cutoffTimeMs = await replayController.promptSelectCandle(chart);
    if (cutoffTimeMs === null || request !== replayStartGenerationRef.current) return;

    const currentResolution = chart.resolution?.() || interval;
    const currentSymbol = chart.symbol?.() || symbol;
    const defaultReplayResolution = getDefaultReplayResolution(currentResolution);

    // Both buffers are inclusive: the selected candle is the first candle to
    // reveal. Parent bars are also the calendar/session map for child updates.
    const [parentBars, childBars] = await Promise.all([
      datafeed.getBarsFrom(currentSymbol, currentResolution, cutoffTimeMs, 1000),
      defaultReplayResolution === currentResolution
        ? Promise.resolve([])
        : datafeed.getBarsFrom(currentSymbol, defaultReplayResolution, cutoffTimeMs, 3000),
    ]);

    // Ignore a completed request if another selection started, the pane was
    // rebuilt, or its symbol/resolution changed while history was loading.
    if (
      request !== replayStartGenerationRef.current ||
      widgetRef.current !== widget ||
      chartRef.current !== chart ||
      (chart.symbol?.() || symbol) !== currentSymbol ||
      (chart.resolution?.() || interval) !== currentResolution
    ) return;

    const effectiveReplayResolution =
      childBars.length > 0 ? defaultReplayResolution : currentResolution;

    const replayBars = childBars.length > 0 ? childBars : parentBars;

    await replayController.enterReplay(
      widget,
      chart,
      currentSymbol,
      currentResolution,
      effectiveReplayResolution,
      cutoffTimeMs,
      replayBars,
      parentBars
    );
  }, [datafeed, interval, replayController, symbol]);

  const handleReplayIntervalChange = useCallback(async (newInterval: string) => {
    const widget = widgetRef.current;
    const chart = chartRef.current;
    if (!widget || !chart || !replayController.isReplayActive()) return;

    const currentResolution = chart.resolution?.() || interval;
    const currentSymbol = chart.symbol?.() || symbol;
    const targetRes = newInterval === 'chart' ? currentResolution : newInterval;

    await replayController.setReplayResolution(
      widget,
      chart,
      targetRes,
      async (res, cutoff) => {
        return (
          (await datafeed.getBarsAfter(
            currentSymbol,
            res,
            cutoff,
            res === currentResolution ? 1000 : 3000
          )) || []
        );
      }
    );
  }, [datafeed, interval, replayController, symbol]);

  useImperativeHandle(ref, () => ({
    getWidget: () => widgetRef.current,
    getChart: () => chartRef.current,
    startReplay,
    isReplayActive: () => replayController.isReplayActive(),
  }), [replayController, startReplay]);

  // Latest callbacks
  const cbRef = useRef({ onReady, onRangeChange, onActivate, onRemoved, shouldReportRange });
  cbRef.current = { onReady, onRangeChange, onActivate, onRemoved, shouldReportRange };

  // Build once per theme and split mode
  useEffect(() => {
    let isMounted = true;
    readyRef.current = false;

    loadChartingLibrary()
      .then(() => {
        if (!isMounted || !containerRef.current) return;
        const TV = (window as any).TradingView;
        if (!TV?.widget) throw new Error('TradingView unavailable');

        const widget = new TV.widget({
          symbol,
          interval,
          container: containerRef.current,
          theme,
          timezone: 'Etc/UTC',
          datafeed: paneDatafeed,
          library_path: '/charting_library/',
          autosize: true,
          fullscreen: false,
          style: chartStyle,
          workers: { enabled: true },
          disabled_features: [
            'use_localstorage_for_settings',
            'save_chart_properties_to_local_storage',
            'study_templates',
            ...(isSplit
              ? [
                  'header_widget',
                  'left_toolbar',
                  'timeframes_toolbar',
                  'control_bar',
                  'main_series_scale_menu',
                  'edit_buttons_in_legend',
                  'show_hide_button_in_legend',
                  'format_button_in_legend',
                  'delete_button_in_legend',
                  'border_around_the_chart',
                ]
              : []),
          ],
          enabled_features: [
            'iframe_loading_same_origin',
            'show_symbol_logos',
            'show_symbol_logo_in_legend',
            'header_in_fullscreen_mode',
            'side_toolbar_in_fullscreen_mode',
            'header_fullscreen_button',
          ],
          overrides: {
            ...chartingLibraryOverrides(theme),
            'mainSeriesProperties.style': chartStyle,
            'mainSeriesProperties.showCountdown': true,
          },
        });
        widgetRef.current = widget;

        const whenReady: Promise<void> = typeof widget.chartReady === 'function'
          ? widget.chartReady()
          : new Promise<void>((resolve) => widget.onChartReady(resolve));

        whenReady
          .then(() => {
            if (!isMounted) return;
            readyRef.current = true;

            const chart = widget.activeChart();
            chartRef.current = chart;

            try {
              const scale = chart.getTimeScale();
              const announce = () => {
                if (!cbRef.current.shouldReportRange(index)) return;
                try {
                  const barSpacing = scale.barSpacing();
                  const rightOffset = scale.rightOffset();
                  if (Number.isFinite(barSpacing) && Number.isFinite(rightOffset)) {
                    cbRef.current.onRangeChange({ index, scale: { barSpacing, rightOffset } });
                  }
                } catch { /* silent */ }
              };
              scale.barSpacingChanged().subscribe(null, announce);
              scale.rightOffsetChanged().subscribe(null, announce);
            } catch { /* sync unavailable */ }

            cbRef.current.onReady(index, chart);
            setReadyTick((n) => n + 1);
          })
          .catch((e) => {
            if (isMounted) console.error(`[ChartPane ${index}] Ready failed:`, e);
          });
      })
      .catch((e) => {
        if (isMounted) console.error(`[ChartPane ${index}] Library load failed:`, e);
      });

    return () => {
      isMounted = false;
      readyRef.current = false;
      replayStartGenerationRef.current += 1;
      const chart = chartRef.current;
      replayController.dispose(chart);
      if (widgetRef.current) {
        try { widgetRef.current.remove?.(); } catch { /* silent */ }
        widgetRef.current = null;
      }
      chartRef.current = null;
      cbRef.current.onRemoved(index);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, index, isSplit]);

  // Handle symbol changes cleanly with replay exit
  useEffect(() => {
    if (!readyRef.current || !chartRef.current) return;
    try {
      if (chartRef.current.symbol() === symbol) return;
      const widget = widgetRef.current;
      if (widget && replayController.isReplayActive()) {
        void replayController.exitReplay(widget, chartRef.current);
      }
      chartRef.current.setSymbol(symbol)?.catch?.(() => {});
    } catch { /* silent */ }
  }, [symbol, readyTick, replayController]);

  // Handle resolution changes cleanly with replay exit
  useEffect(() => {
    const chart = chartRef.current;
    if (!readyRef.current || !chart) return;

    const widget = widgetRef.current;
    if (widget && replayController.isReplayActive()) {
      void replayController.exitReplay(widget, chart);
    }

    let cancelled = false;
    let attempt = 0;
    let timer = 0;

    const applyRange = () => {
      if (cancelled) return;
      const to = Math.floor(Date.now() / 1000);
      const retry = () => {
        if (cancelled || attempt >= RANGE_ATTEMPTS) return;
        attempt += 1;
        timer = window.setTimeout(applyRange, RANGE_RETRY_MS * attempt);
      };
      try {
        const pending = chart.setVisibleRange(
          { from: to - rangeDays * 86_400, to },
          { applyDefaultRightMargin: true }
        );
        if (pending?.catch) pending.catch(retry);
      } catch {
        retry();
      }
    };

    try {
      const pending = chart.setResolution(interval);
      if (pending?.then) pending.then(applyRange).catch(() => {});
      else applyRange();
    } catch { /* silent */ }

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [interval, rangeDays, readyTick, replayController]);

  useEffect(() => {
    if (!readyRef.current || !chartRef.current) return;
    try { chartRef.current.setChartType(chartStyle)?.catch?.(() => {}); } catch { /* silent */ }
  }, [chartStyle, readyTick]);

  return (
    <div
      onPointerDownCapture={() => onActivate(index)}
      className={`relative h-full w-full overflow-hidden rounded-lg bg-surface-1 ${
        isSplit ? 'ring-1 ring-hairline' : ''
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Floating Replay HUD / Selection Banner */}
      <ChartReplayBar
        state={replayState}
        onCancelSelection={() => {
          const chart = chartRef.current;
          if (chart) replayController.cancelCandleSelection(chart);
        }}
        onStepForward={() => {
          void replayController.stepForward();
        }}
        onTogglePlay={() => replayController.togglePlay()}
        onSpeedChange={(speed) => replayController.setSpeed(speed)}
        onReplayIntervalChange={handleReplayIntervalChange}
        onExitReplay={() => {
          const widget = widgetRef.current;
          const chart = chartRef.current;
          if (widget && chart) void replayController.exitReplay(widget, chart);
        }}
        onSelectNewCutoff={startReplay}
      />

      {isSplit && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-lg ring-2 ring-inset ring-accent-ink transition-opacity duration-700 ${
            showRing && isActive ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

const ChartPane = memo(forwardRef<ChartPaneHandle, ChartPaneProps>(ChartPaneInner));
export default ChartPane;
