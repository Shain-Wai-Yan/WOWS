'use client';

import { useEffect, useRef, useState } from 'react';
import { UDFDatafeed } from "@/lib/udf-datafeed";
import { loadChartingLibrary } from "@/lib/charting-library-loader";
import { ChartError } from "@/components/ChartSkeleton";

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
  const chartReadyRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // Create the widget once; subsequent control changes update it in place.
  useEffect(() => {
    let isMounted = true;
    chartReadyRef.current = false;
    setFailed(false);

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
          theme: 'dark',
          timezone: 'Etc/UTC',
          datafeed: new UDFDatafeed('/api/tradingview'),
          library_path: '/charting_library/',
          autosize: true,
          fullscreen: false,
          style: chartStyle,
          disabled_features: [
            'use_localstorage_for_settings',
            'save_chart_properties_to_local_storage',
            'study_templates',
          ],
          overrides: {
            'mainSeriesProperties.style': chartStyle,
            'paneProperties.background': '#0d0f14',
            'paneProperties.backgroundType': 'solid',
            'scalesProperties.textColor': '#9095A1',
          },
        });
        widgetRef.current = widget;
        widget.onChartReady(() => {
          if (!isMounted) return;
          chartReadyRef.current = true;
        });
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
    };
    // Recreate only on explicit retry — control changes are handled live below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey]);

  // Live updates — no teardown/rebuild.
  useEffect(() => {
    if (!chartReadyRef.current || !widgetRef.current) return;
    try { widgetRef.current.activeChart().setSymbol(symbol); } catch { /* silent */ }
  }, [symbol]);

  useEffect(() => {
    if (!chartReadyRef.current || !widgetRef.current) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    try { widgetRef.current.activeChart().setResolution(interval as any); } catch { /* silent */ }
  }, [interval]);

  useEffect(() => {
    if (!chartReadyRef.current || !widgetRef.current) return;
    try { widgetRef.current.activeChart().setChartType(chartStyle); } catch { /* silent */ }
  }, [chartStyle]);

  return (
    <div className="advanced-chart-root w-full relative">
      {/* Ambient glow layers */}
      <div className="pointer-events-none absolute -inset-px sm:rounded-2xl bg-gradient-to-br from-blue-600/10 via-transparent to-yellow-400/5 blur-2xl" />
      <div className="pointer-events-none absolute inset-0 sm:rounded-2xl ring-1 ring-white/5" />

      {/* Card — square edges on mobile (full-bleed), rounded on sm+ */}
      <div className="relative sm:rounded-2xl overflow-hidden bg-[#0d0f14] border-y sm:border border-white/[0.06] shadow-[0_8px_60px_rgba(0,0,0,0.7)]">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 border-b border-white/[0.06] bg-white/[0.02] backdrop-blur-sm">

          {/* Left — Title + Live Badge */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <span className="live-indicator" aria-label="Live" />
              <span className="text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">Live</span>
            </div>
            <div className="h-4 w-px bg-white/10" />
            <h2 className="text-sm font-semibold text-gray-200 tracking-wide truncate">
              Advanced Chart
              <span className="ml-2 text-yellow-400 font-mono">{symbol}</span>
            </h2>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:ml-auto">

            {/* Symbol Picker */}
            <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1">
              {SYMBOLS.map((s) => (
                <button
                  key={s.value}
                  onClick={() => setSymbol(s.value)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all duration-200 ${
                    symbol === s.value
                      ? 'bg-yellow-400 text-black shadow-sm shadow-yellow-400/30'
                      : 'text-gray-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Interval Picker */}
            <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1">
              {INTERVALS.map((iv) => (
                <button
                  key={iv.value}
                  onClick={() => setIntervalState(iv.value)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all duration-200 ${
                    interval === iv.value
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                      : 'text-gray-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {iv.label}
                </button>
              ))}
            </div>

            {/* Chart Style Picker */}
            <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1">
              {CHART_STYLES.map((cs) => (
                <button
                  key={cs.value}
                  onClick={() => setChartStyle(cs.value)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all duration-200 ${
                    chartStyle === cs.value
                      ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/30'
                      : 'text-gray-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {cs.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chart Body */}
        <div className="relative w-full h-[420px] sm:h-[520px] md:h-[600px] xl:h-[680px]">
          <div
            id="tv_advanced_chart_container"
            ref={containerRef}
            className="h-full w-full"
          />
          {failed && <ChartError onRetry={() => setRetryKey((k) => k + 1)} />}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-white/[0.04] bg-black/20">
          <span className="text-[10px] text-gray-600 tracking-wide uppercase">WOWS Market Terminal</span>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-gray-600 hover:text-yellow-400 transition-colors"
          >
            Powered by TradingView
          </a>
        </div>
      </div>
    </div>
  );
};

export default AdvancedChart;
