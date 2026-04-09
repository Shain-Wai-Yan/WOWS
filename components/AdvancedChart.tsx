'use client';

import { useState } from 'react';
import TradingViewWidget from "@/components/TradingViewWidget";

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
  const [interval, setInterval] = useState('D');
  const [chartStyle, setChartStyle] = useState(1);

  const scriptUrl = '/charting_library/charting_library.standalone.js';

  const config = {
    symbol,
    interval,
    theme: 'dark',
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview',
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    style: chartStyle,
    studies_overrides: {},
    enabled_features: [],
    disabled_features: ['use_localstorage_for_settings', 'study_templates'],
    overrides: {
      "mainSeriesProperties.style": chartStyle,
      "paneProperties.background": "#0d0f14",
      "paneProperties.backgroundType": "solid",
      "scalesProperties.textColor": "#9095A1",
    },
  };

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
                  onClick={() => setInterval(iv.value)}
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
        <div className="w-full h-[420px] sm:h-[520px] md:h-[600px] xl:h-[680px]">
          <TradingViewWidget
            key={`${symbol}-${interval}-${chartStyle}`}
            scriptUrl={scriptUrl}
            config={config}
            containerId="tv_advanced_chart_container"
            className="h-full w-full"
            hideAttribution
          />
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
