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
  isWorkstationRoute?: boolean;
  onActivate: (index: number) => void;
  onReady: (index: number, chart: any) => void;
  onRangeChange: (event: ScaleReport) => void;
  onRemoved: (index: number) => void;
  shouldReportRange: (index: number) => boolean;
  onSymbolChange?: (index: number, symbol: string) => void;
  onMenuOpenChange?: (index: number, open: boolean) => void;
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
    isWorkstationRoute,
    onActivate,
    onReady,
    onRangeChange,
    onRemoved,
    shouldReportRange,
    onSymbolChange,
    onMenuOpenChange,
  }: ChartPaneProps,
  ref: ForwardedRef<ChartPaneHandle>
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<any>(null);
  const chartRef = useRef<any>(null);
  const readyRef = useRef(false);
  const menuObserverRef = useRef<MutationObserver | null>(null);
  const removeDocListenersRef = useRef<(() => void) | null>(null);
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
  const cbRef = useRef({ onReady, onRangeChange, onActivate, onRemoved, shouldReportRange, onSymbolChange, onMenuOpenChange });
  cbRef.current = { onReady, onRangeChange, onActivate, onRemoved, shouldReportRange, onSymbolChange, onMenuOpenChange };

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

            try {
              chart.onSymbolChanged().subscribe(null, (symbolInfo: any) => {
                const sym = typeof symbolInfo === 'string'
                  ? symbolInfo
                  : (symbolInfo?.ticker || symbolInfo?.name || symbolInfo?.pro_name || '');
                if (sym) {
                  const cleanSym = sym.includes(':') ? sym.split(':')[1] : sym;
                  cbRef.current.onSymbolChange?.(index, cleanSym);
                }
              });
            } catch { /* onSymbolChanged unavailable */ }

            // Observe iframe DOM to detect when TradingView dropdowns, mobile drawers, or dialogs open
            try {
              const iframe = containerRef.current?.querySelector('iframe');
              const iframeDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
              if (iframeDoc?.body) {
                let prevOpen = false;
                const checkMenus = () => {
                  try {
                    // 1. Check for mobile drawers, bottom sheets, backdrops, popup menus, or dialogs
                    const candidate = iframeDoc.querySelector(
                      '[class*="drawer"], [class*="positionBottom"], [class*="backdrop"], [data-role="menu"], [data-name="menu-inner"], [data-name="popup-menu-container"], [class*="menuWrap"], [class*="menuBox"], [class*="popup-menu"], [data-role="dialog"], [class*="dialog-"], .tv-dialog, [class*="contentDefaultAppearanceMobile"]'
                    );

                    let hasMenu = false;
                    if (candidate) {
                      if (candidate instanceof HTMLElement) {
                        const style = iframeDoc.defaultView?.getComputedStyle(candidate);
                        hasMenu = style?.display !== 'none' && style?.visibility !== 'hidden' && style?.opacity !== '0';
                      } else {
                        hasMenu = true;
                      }
                    }

                    // 2. Check overlap-manager-root for any active menu/dialog window
                    if (!hasMenu) {
                      const overlapRoot = iframeDoc.getElementById('overlap-manager-root') || iframeDoc.querySelector('[data-qa-id="overlap-manager-root"]');
                      if (overlapRoot && overlapRoot.children.length > 0) {
                        for (let c = 0; c < overlapRoot.children.length; c++) {
                          const child = overlapRoot.children[c] as HTMLElement;
                          if (child && child.style.display !== 'none') {
                            const isTooltipOnly = child.querySelector('[class*="tooltip"], [class*="lollipop"], [class*="hint"]');
                            if (!isTooltipOnly && (child.offsetWidth > 40 || child.offsetHeight > 40 || child.children.length > 0)) {
                              hasMenu = true;
                              break;
                            }
                          }
                        }
                      }
                    }

                    if (hasMenu !== prevOpen) {
                      prevOpen = hasMenu;
                      cbRef.current.onMenuOpenChange?.(index, hasMenu);
                    }
                  } catch { /* silent */ }
                };

                // Mutation observer on body + attributes so drawer animations and mount/unmount trigger instantly
                const observer = new MutationObserver(checkMenus);
                observer.observe(iframeDoc.body, {
                  childList: true,
                  subtree: true,
                  attributes: true,
                  attributeFilter: ['class', 'style', 'aria-expanded'],
                });
                menuObserverRef.current = observer;

                // Also listen to interactions to capture instantaneous open/close events on touch and click
                const handleInteraction = () => {
                  requestAnimationFrame(checkMenus);
                  setTimeout(checkMenus, 50);
                  setTimeout(checkMenus, 200);
                };
                iframeDoc.addEventListener('pointerdown', handleInteraction, { passive: true });
                iframeDoc.addEventListener('pointerup', handleInteraction, { passive: true });
                iframeDoc.addEventListener('click', handleInteraction, { passive: true });
                iframeDoc.addEventListener('touchstart', handleInteraction, { passive: true });
                iframeDoc.addEventListener('touchend', handleInteraction, { passive: true });

                removeDocListenersRef.current = () => {
                  iframeDoc.removeEventListener('pointerdown', handleInteraction);
                  iframeDoc.removeEventListener('pointerup', handleInteraction);
                  iframeDoc.removeEventListener('click', handleInteraction);
                  iframeDoc.removeEventListener('touchstart', handleInteraction);
                  iframeDoc.removeEventListener('touchend', handleInteraction);
                };

                // Initial check
                checkMenus();
              }
            } catch { /* cross-origin or observer unavailable */ }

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
      menuObserverRef.current?.disconnect();
      menuObserverRef.current = null;
      removeDocListenersRef.current?.();
      removeDocListenersRef.current = null;
      cbRef.current.onMenuOpenChange?.(index, false);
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
      const rawCurrent = chartRef.current.symbol?.();
      const current = (typeof rawCurrent === 'string' ? rawCurrent : '').toUpperCase();
      const target = symbol.toUpperCase();
      if (current === target || current.endsWith(`:${target}`) || current.endsWith(`/${target}`)) return;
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
      className={`relative h-full w-full overflow-hidden ${
        isWorkstationRoute ? 'rounded-none' : isSplit ? 'rounded-lg' : 'rounded-none'
      } bg-surface-1 ${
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
          className={`pointer-events-none absolute inset-0 ${
            isWorkstationRoute ? 'rounded-none' : 'rounded-lg'
          } ring-2 ring-inset ring-accent-ink transition-opacity duration-700 ${
            showRing && isActive ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

const ChartPane = memo(forwardRef<ChartPaneHandle, ChartPaneProps>(ChartPaneInner));
export default ChartPane;
