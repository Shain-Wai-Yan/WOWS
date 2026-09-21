'use client';

import TradingViewWidget from "@/components/TradingViewWidget";
import { usePolledJson } from "@/hooks/usePolledJson";

interface BtcQuote {
  price?: number;
  changePercent?: number;
  /** Present only on the error shape. */
  s?: string;
}

const BitcoinPriceChart = () => {
  // Pauses while the tab is hidden and aborts in flight on unmount — this is a
  // free-tier upstream, so a backgrounded tab should not keep spending it.
  const { data } = usePolledJson<BtcQuote>('/api/tradingview/quote?symbol=BTC', 30_000);

  const quote = data && !data.s ? data : null;
  const price = quote?.price?.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) ?? null;
  const change24h = quote?.changePercent ?? null;

  const scriptUrl = '/charting_library/charting_library.standalone.js';

  const config = {
    symbol: 'BINANCE:BTCUSDT',
    interval: '60',
    theme: 'dark',
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview',
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    enabled_features: [],
    disabled_features: ['use_localstorage_for_settings', 'study_templates'],
    // Surface, grid and scale colours are injected by `themeWidgetConfig` in
    // TradingViewWidget, so only non-colour overrides belong here.
    overrides: {
      "mainSeriesProperties.style": 1,
    },
  };

  const isUp = change24h !== null && change24h >= 0;

  return (
    <div className="bg-surface-1 rounded-2xl overflow-hidden border border-hairline flex flex-col w-full glass-panel">

      {/* ── Header ── */}
      <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-hairline bg-surface-1 shrink-0">
        <div className="flex items-center justify-between gap-3 min-w-0">

          {/* Left: BTC info */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://cryptologos.cc/logos/bitcoin-btc-logo.png"
              alt="Bitcoin"
              className="w-8 h-8 sm:w-10 sm:h-10 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h2 className="text-gray-100 text-sm sm:text-base font-bold tracking-tight truncate">
                  BITCOIN (BTC)
                </h2>
                <div className="live-indicator shrink-0" />
              </div>
              {price && (
                <p className="text-lg sm:text-2xl font-bold text-gray-100 glow-text tick-up leading-tight">
                  {price}
                </p>
              )}
            </div>
          </div>

          {/* Right: 24h badge */}
          {change24h !== null && (
            <div className={`shrink-0 text-sm sm:text-base font-semibold px-2.5 py-1 rounded-lg ${
              isUp ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
            }`}>
              {isUp ? '+' : ''}{change24h.toFixed(2)}%
            </div>
          )}
        </div>
      </div>

      {/* ── Chart ── */}
      <div className="flex-grow w-full h-[380px] sm:h-[480px] lg:h-[600px] xl:h-[700px]">
        <TradingViewWidget
          scriptUrl={scriptUrl}
          config={config}
          containerId="bitcoin_price_chart_container"
          className="h-full w-full"
          hideAttribution
          tradeSymbol="BTCUSDT"
        />
      </div>
    </div>
  );
};

export default BitcoinPriceChart;
