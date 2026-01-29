'use client';

import TradingViewWidget from "@/components/TradingViewWidget";

const AdvancedChart = () => {
  // The script for the advanced, standalone charting library
  const scriptUrl = '/charting_library/charting_library.standalone.js';

  // Config for the advanced chart, telling it to use our UDF datafeed
  const config = {
    symbol: 'NVDA', // Default symbol
    interval: 'D',
    theme: 'dark',
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview', // This is the critical part
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    studies_overrides: {},
    // Disabling study templates to fix 404 errors until backend support is added
    enabled_features: [], 
    disabled_features: ['use_localstorage_for_settings', 'study_templates'],
    overrides: {
        "mainSeriesProperties.style": 1,
    },
  };

  return (
    <TradingViewWidget
      scriptUrl={scriptUrl}
      config={config}
      containerId="tv_advanced_chart_container" // Use a unique ID
      className="h-[700px]"
    />
  );
};

export default AdvancedChart;
