'use client';

import TradingViewWidget from "@/components/TradingViewWidget";

const AdvancedChart = () => {
  // The script for the advanced, standalone charting library
  const scriptUrl = '/charting_library/charting_library.standalone.js';

  // Config for the advanced chart, telling it to use our UDF datafeed
  const config = {
    symbol: 'NASDAQ:NVDA', // Default symbol
    interval: 'D',
    theme: 'dark',
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview', // This is the critical part
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    studies_overrides: {},
    enabled_features: ['study_templates'],
    disabled_features: ['use_localstorage_for_settings'],
    overrides: {
        "mainSeriesProperties.style": 1,
    },
  };

  return (
    <TradingViewWidget
      scriptUrl={scriptUrl}
      config={config}
      containerId="tv_advanced_chart_container" // Use a unique ID
      className="h-[700px]" // Use a unique ID
    />
  );
};

export default AdvancedChart;
