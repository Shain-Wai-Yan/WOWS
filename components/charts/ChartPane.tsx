'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped window.TradingView global */

import { memo, useEffect, useRef, useState } from 'react';
import { loadChartingLibrary } from '@/lib/charting-library-loader';
import { chartingLibraryOverrides } from '@/lib/widget-theme';
import type { ResolvedTheme } from '@/lib/widget-theme';

import type { ScaleReport } from '@/lib/chart-sync';

export type { ScaleReport };

/** How many times the opening range is retried before the pane keeps what it has. */
const RANGE_ATTEMPTS = 5;

/** Base gap between retries; it lengthens with each attempt. */
const RANGE_RETRY_MS = 400;

interface ChartPaneProps {
  index: number;
  symbol: string;
  interval: string;
  /**
   * Days of history the chart should open on for the current timeframe.
   *
   * Applied together with the resolution, because the two are one decision: a
   * resolution change reloads the series, and setting the range before that
   * lands would be overwritten by the reload.
   */
  rangeDays: number;
  chartStyle: number;
  theme: ResolvedTheme;
  /**
   * Shared across every pane in the grid.
   *
   * One datafeed rather than one each: subscriptions are keyed by
   * `subscriberUID` so it serves any number of symbols, and — more importantly
   * — `lib/live-ticks.ts` multiplexes every symbol over a single EventSource.
   * Eight datafeeds would mean eight connections to a worker that caps clients,
   * and eight separate warm-ups of the same stream.
   */
  datafeed: unknown;
  isActive: boolean;
  /**
   * Whether the active-pane outline should currently be drawn.
   *
   * Separate from `isActive` because the outline is a transient answer to
   * "which pane did I just select", not a permanent border. The parent raises
   * it on a selection and lowers it a couple of seconds later; the pane stays
   * active either way.
   */
  showRing: boolean;
  /** Whether the grid shows more than one pane; trims chrome that does not fit. */
  isSplit: boolean;
  /** Receives this pane's index, so the parent can pass one stable function to every pane. */
  onActivate: (index: number) => void;
  /** Called once the pane's chart is usable, with its `IChartWidgetApi`. */
  onReady: (index: number, chart: any) => void;
  /** Fired when the user zooms or pans this pane. */
  onRangeChange: (event: ScaleReport) => void;
  onRemoved: (index: number) => void;
  /**
   * Asked before this pane reads or reports its time scale.
   *
   * Returns false while the grid is applying a synced scale, because the
   * announcement a pane makes about a value it was just given tells the parent
   * nothing it did not already know. Checked *before* the read, which crosses
   * an iframe boundary.
   *
   * A getter rather than a boolean prop so the parent can flip it inside an
   * animation frame without re-rendering eight panes to deliver the news.
   */
  shouldReportRange: (index: number) => boolean;
}

/**
 * One chart in the grid: a single charting-library widget in its own iframe.
 *
 * Deliberately not one widget split into panes. The library's own multi-chart
 * layout (`setLayout('4')`) is a Trading Edition feature and is inert in the
 * edition this app licenses — it accepts the call, throws nothing, and leaves a
 * single chart on screen, which is exactly how it reached production the first
 * time. Independent widgets in a CSS grid produce the same thing on screen and
 * actually work; what they cost is the native drag-to-resize divider between
 * panes, and a crosshair that cannot be driven across panes (`setCrossHairXY`
 * does not exist here either).
 */
function ChartPane({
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
}: ChartPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<any>(null);
  const chartRef = useRef<any>(null);
  const readyRef = useRef(false);
  /**
   * Bumped when a chart becomes usable, purely so the effects below re-run.
   *
   * They all begin `if (!readyRef.current) return`, and on mount none of them
   * ever passes that line: the chart takes a second or two to build, and by
   * then the effect that would have configured it has long since run and will
   * not run again on its own. So the opening timeframe was never applied to any
   * pane — every chart in the grid sat at the library's default screenful, at
   * the library's default zoom, and only a click on a *different* timeframe
   * ever set one. Measured across four panes: bar spacing 6 and right offset 10
   * on all of them, which are the defaults, not anything this code asked for.
   */
  const [readyTick, setReadyTick] = useState(0);

  // Latest callbacks, so the widget effect below never lists them as
  // dependencies — a new function identity from the parent must not tear down
  // and rebuild a live chart.
  const cbRef = useRef({ onReady, onRangeChange, onActivate, onRemoved, shouldReportRange });
  cbRef.current = { onReady, onRangeChange, onActivate, onRemoved, shouldReportRange };

  // Build once per theme. Everything else is applied live by the effects below;
  // `theme` alone is baked in at construction and cannot be changed after.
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
          datafeed,
          library_path: '/charting_library/',
          autosize: true,
          fullscreen: false,
          style: chartStyle,
          // Runs indicator calculations off the main thread (CL v32). Falls back
          // to the main thread by itself if the worker fails to start.
          workers: { enabled: true },
          disabled_features: [
            'use_localstorage_for_settings',
            'save_chart_properties_to_local_storage',
            'study_templates',
            // Split mode keeps only what identifies the chart: its legend and
            // its price axis. This is how TradingView's own multi-chart layout
            // reads, and the reason is not taste — a full chart carries a
            // header, a drawing rail and two bottom bars, and repeating all
            // four in every tile means six search boxes and six interval
            // pickers competing for the eye before a single candle is seen. At
            // a third of the width there is no room for them, and they would
            // contradict the one control strip above that already drives every
            // pane.
            //
            // Focus mode restores the lot — `isSplit` is false there — so the
            // drawing tools are one click away on whichever pane is selected.
            ...(isSplit
              ? [
                  'header_widget',
                  'left_toolbar',
                  'timeframes_toolbar',
                  'control_bar',
                  'main_series_scale_menu',
                  // The legend stays; its hover buttons do not. Six copies of
                  // eye/settings/delete are noise at this size.
                  'edit_buttons_in_legend',
                  'show_hide_button_in_legend',
                  'format_button_in_legend',
                  'delete_button_in_legend',
                  'border_around_the_chart',
                ]
              : []),
          ],
          enabled_features: [
            // Required for workers.enabled above: the library resolves the worker
            // URL against document.baseURI, and in its default blob: iframe that
            // relative path cannot resolve, so worker startup fails silently and
            // the chart quietly stays on the main thread.
            'iframe_loading_same_origin',
            'show_symbol_logos',
            'show_symbol_logo_in_legend',
            // When an individual chart is viewed or maximized in fullscreen mode,
            // keep the header (indicators, chart types) and side toolbar (drawings) visible.
            'header_in_fullscreen_mode',
            'side_toolbar_in_fullscreen_mode',
            'header_fullscreen_button',
          ],
          overrides: {
            ...chartingLibraryOverrides(theme),
            'mainSeriesProperties.style': chartStyle,
            // v32 extends the bar-close countdown to daily/weekly/monthly.
            'mainSeriesProperties.showCountdown': true,
          },
        });
        widgetRef.current = widget;

        // v32 deprecates the onChartReady callback in favour of a promise, but
        // the library is reached through an untyped global, so feature-detect it.
        const whenReady: Promise<void> = typeof widget.chartReady === 'function'
          ? widget.chartReady()
          : new Promise<void>((resolve) => widget.onChartReady(resolve));

        whenReady
          .then(() => {
            if (!isMounted) return;
            readyRef.current = true;

            const chart = widget.activeChart();
            chartRef.current = chart;

            // Zoom and scroll, reported as the two numbers that define them.
            // Not `onVisibleRangeChanged`: the grid follows through the time
            // scale, because `setVisibleRange` is refused outright by some
            // panes on this build — see lib/chart-sync.ts.
            try {
              const scale = chart.getTimeScale();
              const announce = () => {
                // Before the read, not after: this fires on every pane on every
                // synced write, and reading the scale crosses an iframe
                // boundary. Checking first is the difference between eight
                // cheap no-ops per frame and eight expensive ones.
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
            } catch { /* sync unavailable; panes simply stay independent */ }

            cbRef.current.onReady(index, chart);
            setReadyTick((n) => n + 1);
          })
          .catch(() => { /* torn down before ready */ });
      })
      .catch((e) => { console.error('[ChartPane] load error:', e); });

    return () => {
      isMounted = false;
      readyRef.current = false;
      chartRef.current = null;
      cbRef.current.onRemoved(index);
      if (widgetRef.current?.remove) {
        try { widgetRef.current.remove(); } catch { /* silent */ }
        widgetRef.current = null;
      }
    };
    // `datafeed` is owned by the parent and outlives every pane, so it is not a
    // dependency — a rebuild here would orphan the subscriptions it holds.
    //
    // `isSplit` is one, and has to be: the feature set above is fixed at
    // construction, so entering or leaving split mode is the one change that
    // genuinely cannot be applied to a live widget.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, index, isSplit]);

  useEffect(() => {
    if (!readyRef.current || !chartRef.current) return;
    try {
      if (chartRef.current.symbol() === symbol) return;
      chartRef.current.setSymbol(symbol)?.catch?.(() => {});
    } catch { /* silent */ }
  }, [symbol, readyTick]);

  // Resolution and opening range together: one timeframe button changed both,
  // and the range has to be applied after the resolution settles or the reload
  // it triggers discards it.
  useEffect(() => {
    const chart = chartRef.current;
    if (!readyRef.current || !chart) return;

    let cancelled = false;
    let attempt = 0;
    let timer = 0;

    // `setVisibleRange` is the only way to say "show me a year", and on this
    // build it rejects with `Value is null` on a pane whose series is not yet
    // in a state it likes — permanently, for that chart, if nothing tries
    // again. That is how panes ended up sitting at the library's default
    // screenful while their neighbours showed the timeframe that was asked
    // for. So it retries: the failure is transient, the giving up was not.
    const applyRange = () => {
      if (cancelled) return;
      const to = Math.floor(Date.now() / 1000);
      const retry = () => {
        if (cancelled || attempt >= RANGE_ATTEMPTS) return;
        attempt += 1;
        timer = window.setTimeout(applyRange, RANGE_RETRY_MS * attempt);
      };
      try {
        // Seconds. The library multiplies by 1000 itself, whatever
        // datafeed-api.d.ts claims about milliseconds.
        const pending = chart.setVisibleRange({ from: to - rangeDays * 86_400, to },
          { applyDefaultRightMargin: true });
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

    return () => { cancelled = true; if (timer) window.clearTimeout(timer); };
  }, [interval, rangeDays, readyTick]);

  useEffect(() => {
    if (!readyRef.current || !chartRef.current) return;
    // Since CL v32 setChartType returns a promise that rejects when the new type
    // cannot load data; a bare try/catch would leave that rejection unhandled.
    try { chartRef.current.setChartType(chartStyle)?.catch?.(() => {}); } catch { /* silent */ }
  }, [chartStyle, readyTick]);

  return (
    <div
      // Pointer-down rather than click: the chart iframe swallows clicks, so a
      // click handler here would never see the user selecting a pane.
      onPointerDownCapture={() => onActivate(index)}
      className={`relative h-full w-full overflow-hidden rounded-lg bg-surface-1 ${
        isSplit ? 'ring-1 ring-hairline' : ''
      }`}
    >
      {/* No symbol badge: every pane carries the library's own legend, which
          already names the symbol. */}
      <div ref={containerRef} className="h-full w-full" />

      {/* The selection outline, drawn over the chart rather than as a border on
          it, so raising and lowering it never reflows the pane — a border that
          changes width would resize the chart underneath and make the library
          re-measure on every click.

          It fades instead of persisting: its job is to confirm which pane the
          shared controls just latched onto, and once that has registered a
          permanent heavy frame around one tile is only noise. */}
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

/**
 * Memoised because the grid re-renders on things a chart does not care about —
 * the selection outline going up and down, the active pane changing — and
 * reconciling eight live widgets for a border is wasted work. Every prop is
 * either a primitive or a stable callback, so the default shallow compare is
 * enough.
 */
export default memo(ChartPane);
