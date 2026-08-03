'use client';

import { useEffect, useRef, useState } from 'react';
import { UDFDatafeed } from "@/lib/udf-datafeed";
import { loadChartingLibrary } from "@/lib/charting-library-loader";
import { ChartError } from "@/components/ChartSkeleton";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import useLiveStreamStatus from "@/hooks/useLiveStreamStatus";
import { chartingLibraryOverrides } from "@/lib/widget-theme";
import { chartMetrics } from "@/lib/chart-metrics";

const SYMBOLS = [
  { label: 'NVDA', value: 'NVDA' },
  { label: 'AAPL', value: 'AAPL' },
  { label: 'MSFT', value: 'MSFT' },
  { label: 'TSLA', value: 'TSLA' },
  { label: 'BTC', value: 'BTCUSD' },
  { label: 'ETH', value: 'ETHUSD' },
];

const INTERVALS = [
  { label: '1D', value: 'D' },
  { label: '1W', value: 'W' },
  { label: '1M', value: 'M' },
  { label: '1H', value: '60' },
  { label: '15m', value: '15' },
];

const CHART_STYLES = [
  { label: 'Candles', value: 1 },
  { label: 'Line', value: 2 },
  { label: 'Area', value: 3 },
];

const AdvancedChart = () => {
  const [symbol, setSymbol] = useState('NVDA');
  const [interval, setIntervalState] = useState('D');
  const [chartStyle, setChartStyle] = useState(1);

  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const widgetRef = useRef<any>(null);
  const datafeedRef = useRef<UDFDatafeed | null>(null);
  const chartReadyRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const theme = useResolvedTheme();
  const streaming = useLiveStreamStatus();

  // Create the widget once; subsequent control changes update it in place.
  useEffect(() => {
    // Wait for the resolved theme rather than guessing: the charting library
    // bakes `theme` in at construction, so getting it wrong means a full
    // teardown and re-download of the library's chart.
    if (!theme) return;

    let isMounted = true;
    chartReadyRef.current = false;
    setFailed(false);
    // Milestones are measured from navigation start, not from here, so they
    // include the library bundle download — the part that actually dominates.
    chartMetrics.markChartMount();

    // Built before the library rather than after it, so the symbol and its
    // history are already on the wire while the 2.1MB bundle downloads. By the
    // time the library boots and asks, the answers are usually in memory —
    // roughly one upstream round trip hidden behind a download that has to
    // happen anyway. `destroy()` in the cleanup below cancels both if the chart
    // is torn down first, which StrictMode does on every mount.
    const datafeed = new UDFDatafeed('/api/tradingview');
    datafeedRef.current = datafeed;
    datafeed.prefetch(symbol, interval);

    loadChartingLibrary()
      .then(() => {
        if (!isMounted || !containerRef.current) return;
        const TV = (window as unknown as { TradingView?: { widget?: new (c: object) => unknown } }).TradingView;
        if (!TV?.widget) throw new Error('TradingView unavailable');

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const widget: any = new TV.widget({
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
          ],
          enabled_features: [
            // Required for workers.enabled above: the library resolves the worker
            // URL against document.baseURI, and in its default blob: iframe that
            // relative path cannot resolve, so worker startup fails silently and
            // the chart quietly stays on the main thread.
            'iframe_loading_same_origin',
            'show_symbol_logos',
            'show_symbol_logo_in_legend',
          ],
          overrides: {
            // Surface, grid and scale colours tracking the app tokens, so the
            // chart canvas blends into its card instead of showing a seam.
            ...chartingLibraryOverrides(theme),
            'mainSeriesProperties.style': chartStyle,
            // v32 extends the bar-close countdown to daily/weekly/monthly.
            'mainSeriesProperties.showCountdown': true,
          },
        });
        widgetRef.current = widget;

        // v32 deprecates the onChartReady callback in favour of a promise, but the
        // library is reached through an untyped global, so feature-detect it.
        const whenReady: Promise<void> = typeof widget.chartReady === 'function'
          ? widget.chartReady()
          : new Promise<void>((resolve) => widget.onChartReady(resolve));

        whenReady
          .then(() => {
            if (!isMounted) return;
            chartReadyRef.current = true;
            chartMetrics.markChartReady();
          })
          .catch(() => { /* torn down before ready */ });
      })
      .catch((e) => {
        console.error('[AdvancedChart] load error:', e);
        if (isMounted) setFailed(true);
      });

    return () => {
      isMounted = false;
      chartReadyRef.current = false;
      if (widgetRef.current?.remove) {
        try { widgetRef.current.remove(); } catch { /* silent */ }
        widgetRef.current = null;
      }
      // Cancels polling and any in-flight request the widget can't reach itself.
      datafeedRef.current?.destroy();
      datafeedRef.current = null;
    };
    // Recreate on explicit retry or a theme change — other control changes are
    // handled live below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey, theme]);

  // Live updates — no teardown/rebuild.
  useEffect(() => {
    if (!chartReadyRef.current || !widgetRef.current) return;
    try { widgetRef.current.activeChart().setSymbol(symbol)?.catch?.(() => {}); } catch { /* silent */ }
  }, [symbol]);

  useEffect(() => {
    if (!chartReadyRef.current || !widgetRef.current) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    try { widgetRef.current.activeChart().setResolution(interval as any)?.catch?.(() => {}); } catch { /* silent */ }
  }, [interval]);

  useEffect(() => {
    if (!chartReadyRef.current || !widgetRef.current) return;
    // Since CL v32 setChartType returns a promise that rejects when the new type
    // cannot load data; a bare try/catch would leave that rejection unhandled.
    try { widgetRef.current.activeChart().setChartType(chartStyle)?.catch?.(() => {}); } catch { /* silent */ }
  }, [chartStyle]);

  return (
    <div className="advanced-chart-root w-full relative">
      {/* Ambient glow layers */}
      {/* `inset-0` below sm, not `-inset-px`. The chart is full-bleed on a
          phone (the parent cancels the container gutter with `-mx-4`), so a
          bloom that reaches one pixel past its own box reaches one pixel past
          the viewport — enough to give the whole page a horizontal scrollbar.
          From sm up the chart is inset from the gutter, so the pixel has room
          and the glow can sit outside the rounded edge as intended. */}
      <div className="pointer-events-none absolute inset-0 sm:-inset-px sm:rounded-2xl bg-gradient-to-br from-blue-600/10 via-transparent to-yellow-400/5 blur-2xl" />
      <div className="pointer-events-none absolute inset-0 sm:rounded-2xl ring-1 ring-hairline" />

      {/* Card — square edges on mobile (full-bleed), rounded on sm+ */}
      <div className="relative overflow-hidden border-y border-hairline bg-surface-1 shadow-elev-2 sm:rounded-2xl sm:border">

        {/* Header */}
        <div className="flex flex-col gap-2.5 border-b border-hairline bg-tint px-3 py-2.5 backdrop-blur-sm sm:gap-3 sm:px-4 sm:py-3 lg:flex-row lg:items-center">

          {/* Left — Title + Live Badge */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {/* Reflects the actual feed rather than asserting "Live" unconditionally.
                The distinction is real: streaming ticks move the price within a
                second, while the 60s poll is what supplies volume in both states —
                so the tooltip says so rather than implying the whole bar is live. */}
            <div
              className="flex items-center gap-2"
              title={streaming
                ? 'Real-time price from a single venue. Volume and OHLC reconcile to consolidated data every 60s.'
                : 'Prices refresh every 60 seconds.'}
            >
              <span
                className={streaming ? 'live-indicator' : 'live-indicator live-indicator-idle'}
                aria-hidden="true"
              />
              <span
                className={`text-[10px] font-semibold uppercase tracking-widest ${
                  streaming ? 'text-emerald-400' : 'text-gray-500'
                }`}
              >
                {streaming ? 'Live' : 'Delayed'}
              </span>
            </div>
            <div className="h-4 w-px bg-tint-strong" />
            <h2 className="truncate text-sm font-semibold tracking-wide text-gray-200">
              Advanced Chart
              <span className="ml-2 font-mono text-accent-ink">{symbol}</span>
            </h2>
          </div>

          {/* Controls. Fourteen buttons can't share one row on a phone: below lg
              the three groups sit on a single horizontally scrollable strip
              with comfortable 32px-tall targets. */}
          <div className="scroll-x scroll-x-fade -mx-3 gap-2 px-3 sm:-mx-4 sm:px-4 lg:mx-0 lg:ml-auto lg:flex-nowrap lg:px-0">

            {/* Symbol Picker */}
            <div
              role="group"
              aria-label="Symbol"
              className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1"
            >
              {SYMBOLS.map((s) => (
                <button
                  key={s.value}
                  onClick={() => setSymbol(s.value)}
                  aria-pressed={symbol === s.value}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    symbol === s.value
                      ? 'bg-yellow-400 text-ink shadow-sm shadow-yellow-400/30'
                      : 'text-gray-400 hover:bg-tint-hover hover:text-gray-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Interval Picker */}
            <div
              role="group"
              aria-label="Interval"
              className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1"
            >
              {INTERVALS.map((iv) => (
                <button
                  key={iv.value}
                  onClick={() => setIntervalState(iv.value)}
                  aria-pressed={interval === iv.value}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    interval === iv.value
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                      : 'text-gray-400 hover:bg-tint-hover hover:text-gray-100'
                  }`}
                >
                  {iv.label}
                </button>
              ))}
            </div>

            {/* Chart Style Picker */}
            <div
              role="group"
              aria-label="Chart style"
              className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1"
            >
              {CHART_STYLES.map((cs) => (
                <button
                  key={cs.value}
                  onClick={() => setChartStyle(cs.value)}
                  aria-pressed={chartStyle === cs.value}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    chartStyle === cs.value
                      ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/30'
                      : 'text-gray-400 hover:bg-tint-hover hover:text-gray-100'
                  }`}
                >
                  {cs.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chart Body — a chart shorter than ~420px is unusable, and it should
            grow with the viewport on large displays. */}
        <div className="relative h-[420px] w-full sm:h-[520px] md:h-[600px] xl:h-[680px]">
          <div
            id="tv_advanced_chart_container"
            ref={containerRef}
            className="h-full w-full"
          />
          {failed && <ChartError onRetry={() => setRetryKey((k) => k + 1)} />}
        </div>

        {/* Footer */}
        {/* `bg-tint`, not `bg-black/20`: this is a footer strip inside a card, not
            a scrim over imagery — a 20% black wash turns a white card grey. */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-hairline bg-tint">
          <span className="text-[10px] text-gray-500 tracking-wide uppercase">WOWS Market Terminal</span>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-gray-500 hover:text-accent-ink transition-colors"
          >
            Powered by TradingView
          </a>
        </div>
      </div>
    </div>
  );
};

export default AdvancedChart;
