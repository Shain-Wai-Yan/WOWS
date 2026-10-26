'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped window.TradingView global */

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ForwardedRef } from 'react';
import { loadChartingLibrary } from '@/lib/charting-library-loader';
import { chartingLibraryOverrides } from '@/lib/widget-theme';
import type { ResolvedTheme } from '@/lib/widget-theme';
import { createLiveChartTheme } from '@/lib/chart/live-theme';
import type { ScaleReport } from '@/lib/chart-sync';
import { ReplayController } from '@/lib/chart/replay/replay-controller';
import { PaneDatafeedAdapter } from '@/lib/chart/replay/pane-datafeed-adapter';
import { ChartReplayBar } from '@/components/charts/ChartReplayBar';
import { ChartError } from '@/components/ChartSkeleton';
import { getDefaultReplayResolution, type ReplayStateReport } from '@/lib/chart/replay/replay-types';
import type { UDFDatafeed } from '@/lib/udf-datafeed';
import { detectCryptoVenueAndSymbol } from '@/lib/stream/symbols';
import { toast } from 'sonner';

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

/**
 * Stop leaving a genuinely dead pane behind an endless spinner. The timer is
 * armed only after widget construction; later panes in a large grid should not
 * spend their readiness budget waiting for the shared library to load.
 */
const READY_TIMEOUT_MS = 45_000;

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
  timeframeVersion?: number;
  chartStyle: number;
  theme: ResolvedTheme;
  datafeed: UDFDatafeed;
  isActive: boolean;
  isSplit: boolean;
  isWorkstationRoute?: boolean;
  onActivate: (index: number) => void;
  onReady: (index: number, chart: any) => void;
  onRangeChange: (event: ScaleReport) => void;
  onRemoved: (index: number) => void;
  shouldReportRange: (index: number) => boolean;
  onSymbolChange?: (index: number, symbol: string) => void;
  onIntervalChange?: (index: number, interval: string) => void;
  onLiveStatusChange?: (index: number, live: boolean) => void;
  onWorkspaceChange?: () => void;
  onTerminalShortcut?: (action: 'next-symbol' | 'previous-symbol') => void;
}

function ChartPaneInner(
  {
    index,
    symbol,
    interval,
    rangeDays,
    timeframeVersion,
    chartStyle,
    theme,
    datafeed,
    isActive,
    isSplit,
    isWorkstationRoute,
    onActivate,
    onReady,
    onRangeChange,
    onRemoved,
    shouldReportRange,
    onSymbolChange,
    onIntervalChange,
    onLiveStatusChange,
    onWorkspaceChange,
    onTerminalShortcut,
  }: ChartPaneProps,
  ref: ForwardedRef<ChartPaneHandle>
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<any>(null);
  const chartRef = useRef<any>(null);
  const readyRef = useRef(false);
  const removeDocListenersRef = useRef<(() => void) | null>(null);
  const widgetGenerationRef = useRef(0);
  const replayStartGenerationRef = useRef(0);
  const [readyTick, setReadyTick] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryGeneration, setRetryGeneration] = useState(0);
  const [intervalStalled, setIntervalStalled] = useState(false);
  const [intervalRetry, setIntervalRetry] = useState(0);
  const themeRef = useRef(theme);
  const liveThemeRef = useRef<ReturnType<typeof createLiveChartTheme> | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    void liveThemeRef.current?.setTheme(theme);
  }, [theme]);

  // Pane-scoped ReplayController & Datafeed Adapter
  const paneId = `pane_${index}`;
  const [replayState, setReplayState] = useState<ReplayStateReport>(EMPTY_REPLAY_STATE);

  const replayControllerRef = useRef<ReplayController | null>(null);
  if (!replayControllerRef.current) {
    replayControllerRef.current = new ReplayController(paneId, setReplayState);
  }
  const replayController = replayControllerRef.current;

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
    let parentBars;
    let childBars;
    try {
      [parentBars, childBars] = await Promise.all([
        datafeed.getBarsFrom(currentSymbol, currentResolution, cutoffTimeMs, 1000),
        defaultReplayResolution === currentResolution
          ? Promise.resolve([])
          : datafeed.getBarsFrom(currentSymbol, defaultReplayResolution, cutoffTimeMs, 3000),
      ]);
    } catch {
      if (request === replayStartGenerationRef.current) {
        toast.error('Replay history could not be loaded. Please try another bar.');
      }
      return;
    }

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

    const started = await replayController.enterReplay(
      widget,
      chart,
      currentSymbol,
      currentResolution,
      effectiveReplayResolution,
      cutoffTimeMs,
      replayBars,
      parentBars
    );
    if (!started && request === replayStartGenerationRef.current) {
      toast.error('Replay could not start for that bar. Try another point in history.');
    }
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
  const cbRef = useRef({ onReady, onRangeChange, onActivate, onRemoved, shouldReportRange, onSymbolChange, onIntervalChange, onLiveStatusChange, onWorkspaceChange, onTerminalShortcut });
  cbRef.current = { onReady, onRangeChange, onActivate, onRemoved, shouldReportRange, onSymbolChange, onIntervalChange, onLiveStatusChange, onWorkspaceChange, onTerminalShortcut };

  // Theme updates use the live widget API; rebuilding loses unsaved studies,
  // drawings, viewport, and replay state.
  useEffect(() => {
    let isMounted = true;
    let readyTimer = 0;
    let readinessGraceRemaining = 1;
    const chartSubscriptions: Array<() => void> = [];
    // TradingView subscriber IDs are only unique inside one widget. Include a
    // generation so delayed teardown from an old iframe cannot unsubscribe a
    // replacement created for split/retry changes.
    const widgetGeneration = ++widgetGenerationRef.current;
    const paneDatafeed = new PaneDatafeedAdapter(
      `${paneId}:widget_${widgetGeneration}`,
      datafeed,
      replayController,
      (live) => {
        if (isMounted && widgetGenerationRef.current === widgetGeneration) cbRef.current.onLiveStatusChange?.(index, live);
      },
    );
    readyRef.current = false;
    setIsReady(false);
    setLoadError(false);

    const armReadyTimer = () => {
      window.clearTimeout(readyTimer);
      readyTimer = window.setTimeout(() => {
        if (!isMounted || readyRef.current) return;

        // Background tabs can throttle iframe work and timers for minutes. A
        // timeout observed while hidden says nothing about widget health.
        if (document.visibilityState !== 'visible') {
          armReadyTimer();
          return;
        }

        // A connected iframe means construction succeeded and TradingView is
        // still resolving data/layout. Give it one bounded grace window; this
        // is common for later panes when a large grid starts concurrently.
        const iframeAlive = Boolean(containerRef.current?.querySelector('iframe')?.isConnected);
        if (iframeAlive && readinessGraceRemaining > 0) {
          readinessGraceRemaining -= 1;
          armReadyTimer();
          return;
        }

        console.warn(`[ChartPane ${index}] Chart did not become ready within the allowed time`);
        setLoadError(true);
      }, READY_TIMEOUT_MS);
    };

    loadChartingLibrary()
      .then(() => {
        if (!isMounted || !containerRef.current) return;
        const TV = (window as any).TradingView;
        if (!TV?.widget) throw new Error('TradingView unavailable');

        const initialTheme = themeRef.current;
        const widget = new TV.widget({
          symbol,
          interval,
          container: containerRef.current,
          theme: initialTheme,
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
            ...chartingLibraryOverrides(initialTheme),
            'mainSeriesProperties.style': chartStyle,
            'mainSeriesProperties.showCountdown': true,
            'paneProperties.legendProperties.showLastDayChange': true,
          },
        });
        widgetRef.current = widget;
        armReadyTimer();

        const whenReady: Promise<void> = typeof widget.chartReady === 'function'
          ? widget.chartReady()
          : new Promise<void>((resolve) => widget.onChartReady(resolve));

        whenReady
          .then(() => {
            if (!isMounted) return;
            window.clearTimeout(readyTimer);
            readyRef.current = true;
            setLoadError(false);

            const chart = widget.activeChart();
            chartRef.current = chart;
            const liveTheme = createLiveChartTheme(widget, initialTheme, (error) => {
              console.warn(`[ChartPane ${index}] Theme update failed:`, error);
              toast.error('Chart theme could not be updated. Try switching the theme again.');
            });
            liveThemeRef.current = liveTheme;
            void liveTheme.setTheme(themeRef.current);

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
              const spacingChanged = scale.barSpacingChanged();
              const offsetChanged = scale.rightOffsetChanged();
              spacingChanged.subscribe(null, announce);
              offsetChanged.subscribe(null, announce);
              chartSubscriptions.push(
                () => spacingChanged.unsubscribe(null, announce),
                () => offsetChanged.unsubscribe(null, announce),
              );
            } catch { /* sync unavailable */ }

            try {
              const symbolChanged = chart.onSymbolChanged();
              const announceSymbol = (symbolInfo: any) => {
                const sym = typeof symbolInfo === 'string'
                  ? symbolInfo
                  : (symbolInfo?.ticker || symbolInfo?.name || symbolInfo?.pro_name || '');
                if (sym) {
                  // Crypto's prefix owns both its history and live stream.
                  // Dropping it here sends the next render back to default OKX.
                  const cleanSym = !detectCryptoVenueAndSymbol(sym).isCrypto && sym.includes(':') ? sym.split(':')[1] : sym;
                  cbRef.current.onSymbolChange?.(index, cleanSym);
                }
              };
              symbolChanged.subscribe(null, announceSymbol);
              chartSubscriptions.push(() => symbolChanged.unsubscribe(null, announceSymbol));
            } catch { /* onSymbolChanged unavailable */ }

            try {
              const intervalChanged = chart.onIntervalChanged?.();
              if (intervalChanged) {
                let lastInterval = interval;
                const announceInterval = (res: any, parameters?: { timeframe?: unknown }) => {
                  const resStr = typeof res === 'string' ? res : (res?.interval || res?.value || String(res || ''));
                  // This hook runs BEFORE history loading. Stop a daily/year
                  // viewport from becoming tens of thousands of minute candles.
                  if (resStr === '1' && parameters && !parameters.timeframe) {
                    parameters.timeframe = { value: '1D', type: 'period-back' };
                  }
                  if (resStr && resStr !== lastInterval) {
                    lastInterval = resStr;
                    cbRef.current.onIntervalChange?.(index, resStr);
                  }
                };
                intervalChanged.subscribe(null, announceInterval);
                chartSubscriptions.push(() => intervalChanged.unsubscribe(null, announceInterval));
              }
            } catch { /* onIntervalChanged unavailable */ }

            // This event only marks the current workspace as changed. Saving is
            // always an explicit user action in the workspace manager.
            try {
              const announceWorkspaceChange = () => cbRef.current.onWorkspaceChange?.();
              widget.subscribe('onAutoSaveNeeded', announceWorkspaceChange);
              chartSubscriptions.push(() => widget.unsubscribe('onAutoSaveNeeded', announceWorkspaceChange));
            } catch { /* change notification unavailable */ }

            // Key-code definitions are the v32 API; printable shortcut strings
            // are deprecated. Space is safe to claim because it does not begin
            // TradingView's type-to-search flow.
            try {
              widget.onShortcut(32, () => cbRef.current.onTerminalShortcut?.('next-symbol'));
              widget.onShortcut(['shift', 32], () => cbRef.current.onTerminalShortcut?.('previous-symbol'));
            } catch { /* shortcut API unavailable */ }
            // Events inside an iframe never bubble to the pane wrapper. Keep
            // pane activation here; trade-control positioning/menu detection is
            // owned by ChartTradeOverlay so every advanced-chart host uses one
            // identical implementation.
            try {
              const iframe = containerRef.current?.querySelector('iframe');
              const iframeDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
              if (iframeDoc?.body) {
                const activatePane = () => cbRef.current.onActivate(index);
                iframeDoc.addEventListener('pointerdown', activatePane, { passive: true });

                removeDocListenersRef.current = () => {
                  iframeDoc.removeEventListener('pointerdown', activatePane);
                };
              }
            } catch { /* same-origin iframe interaction unavailable */ }

            cbRef.current.onReady(index, chart);
            setReadyTick((n) => n + 1);
            setIsReady(true);
          })
          .catch((e) => {
            if (isMounted) {
              window.clearTimeout(readyTimer);
              console.error(`[ChartPane ${index}] Ready failed:`, e);
              setLoadError(true);
            }
          });
      })
      .catch((e) => {
        if (isMounted) {
          window.clearTimeout(readyTimer);
          console.error(`[ChartPane ${index}] Library load failed:`, e);
          setLoadError(true);
        }
      });

    return () => {
      isMounted = false;
      window.clearTimeout(readyTimer);
      readyRef.current = false;
      liveThemeRef.current?.dispose();
      liveThemeRef.current = null;
      removeDocListenersRef.current?.();
      removeDocListenersRef.current = null;
      replayStartGenerationRef.current += 1;
      const chart = chartRef.current;
      for (const unsubscribe of chartSubscriptions.splice(0)) {
        try { unsubscribe(); } catch { /* widget may already be tearing down */ }
      }
      replayController.dispose(chart);
      if (widgetRef.current) {
        try { widgetRef.current.remove?.(); } catch { /* silent */ }
        widgetRef.current = null;
      }
      paneDatafeed.dispose();
      chartRef.current = null;
      cbRef.current.onRemoved(index);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, isSplit, retryGeneration, datafeed, replayController]);

  // Handle symbol changes cleanly with replay exit
  useEffect(() => {
    const chart = chartRef.current;
    if (!readyRef.current || !chart) return;
    let cancelled = false;

    const applySymbol = async () => {
      try {
        const rawCurrent = chart.symbol?.();
        const current = (typeof rawCurrent === 'string' ? rawCurrent : '').toUpperCase();
        const target = symbol.toUpperCase();
        if (current === target || current.endsWith(`:${target}`) || current.endsWith(`/${target}`)) return;

        const widget = widgetRef.current;
        if (widget && replayController.isReplayActive()) {
          await replayController.exitReplay(widget, chart);
        }
        if (cancelled || chartRef.current !== chart) return;
        await chart.setSymbol(symbol);
      } catch { /* silent */ }
    };

    void applySymbol();
    return () => { cancelled = true; };
  }, [symbol, readyTick, replayController]);

  // Handle resolution changes cleanly with replay exit
  useEffect(() => {
    const chart = chartRef.current;
    if (!readyRef.current || !chart) return;

    let cancelled = false;
    let attempt = 0;
    let timer = 0;
    setIntervalStalled(false);
    const watchdog = window.setTimeout(() => { if (!cancelled) setIntervalStalled(true); }, 25_000);
    const finished = () => {
      if (cancelled) return;
      window.clearTimeout(watchdog);
      setIntervalStalled(false);
    };

    const applyRange = () => {
      if (cancelled) return;
      const to = Math.floor(Date.now() / 1000);
      const retry = () => {
        if (cancelled) return;
        if (attempt >= RANGE_ATTEMPTS) { finished(); return; }
        attempt += 1;
        timer = window.setTimeout(applyRange, RANGE_RETRY_MS * attempt);
      };
      try {
        const pending = chart.setVisibleRange(
          { from: to - rangeDays * 86_400, to },
          { applyDefaultRightMargin: true }
        );
        if (pending?.then) pending.then(finished, retry);
        else finished();
      } catch {
        retry();
      }
    };

    const applyResolution = async () => {
      try {
        const widget = widgetRef.current;
        if (widget && replayController.isReplayActive()) {
          await replayController.exitReplay(widget, chart);
        }
        if (cancelled || chartRef.current !== chart) return;
        const currentRes = chart.resolution?.();
        if (currentRes !== interval) {
          try {
            await chart.setResolution(interval);
          } catch (error) {
            console.warn('[charts] resolution change failed', error);
            throw error;
          }
        }
        // A native toolbar change announces its interval before its new series
        // is ready. Do not force another range/history pass into that transition.
        await chart.dataReady?.();
        if (cancelled || chartRef.current !== chart) return;
        applyRange();
      } catch {
        if (!cancelled) { window.clearTimeout(watchdog); setIntervalStalled(true); }
      }
    };

    void applyResolution();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      window.clearTimeout(watchdog);
    };
  }, [interval, rangeDays, readyTick, replayController, timeframeVersion, intervalRetry]);

  useEffect(() => {
    if (!readyRef.current || !chartRef.current) return;
    try { chartRef.current.setChartType(chartStyle)?.catch?.(() => {}); } catch { /* silent */ }
  }, [chartStyle, readyTick]);

  return (
    <div
      onPointerDownCapture={() => onActivate(index)}
      className={`relative h-full w-full overflow-hidden ${
        isWorkstationRoute ? 'rounded-none' : isSplit ? 'rounded-lg' : 'rounded-none'
      } bg-surface-1 ${
        isSplit ? 'ring-1 ring-hairline' : ''
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {!isReady && !loadError && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-surface-1"
          role="status"
          aria-label={`Loading ${symbol} chart`}
        >
          <div className="flex items-center gap-2 text-[11px] font-medium text-text-muted">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-hairline border-t-brand-500" />
            Loading {symbol}
          </div>
        </div>
      )}

      {loadError && (
        <ChartError onRetry={() => setRetryGeneration((generation) => generation + 1)} />
      )}

      {isReady && intervalStalled && <div role="status" className="absolute right-2 top-14 z-30 max-w-[calc(100%-1rem)] rounded-md border border-amber-500/30 bg-surface-1 px-3 py-2 text-xs shadow-md">
        <p className="text-text-secondary">Chart data is taking longer than expected.</p>
        <button type="button" className="mt-1 font-semibold text-blue-500" onClick={() => {
          try { widgetRef.current?.resetCache(); chartRef.current?.resetData(); } catch { /* retry the readiness check below */ }
          setIntervalRetry((attempt) => attempt + 1);
        }}>Retry chart data</button>
      </div>}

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
          className={`pointer-events-none absolute inset-0 ${
            isWorkstationRoute ? 'rounded-none' : 'rounded-lg'
          } ring-2 ring-inset ring-[#2962ff] transition-opacity duration-200 ${
            isActive ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

const ChartPane = memo(forwardRef<ChartPaneHandle, ChartPaneProps>(ChartPaneInner));
export default ChartPane;
