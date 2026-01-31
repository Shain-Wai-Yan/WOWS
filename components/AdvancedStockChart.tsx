'use client';

import TradingViewWidget from "@/components/TradingViewWidget";

interface AdvancedStockChartProps {
  symbol: string;
  height?: number;
  style?: number; // 1 = candle, 10 = baseline/line
  containerId?: string;
}

const AdvancedStockChart = ({ 
  symbol, 
  height = 700, 
  style = 1,
  containerId = "tv_advanced_stock_chart" 
}: AdvancedStockChartProps) => {
  const scriptUrl = '/charting_library/charting_library.standalone.js';

  const config = {
  symbol: symbol.toUpperCase(),
  interval: 'D',
  theme: 'dark',
  timezone: 'Etc/UTC',
  datafeedUrl: '/api/tradingview',
  library_path: '/charting_library/',
  container_id: containerId,
  
  // 1. Set the style directly
  style: style.toString(), 

  // 2. Add these to prevent the two charts from overwriting each other in browser memory
  charts_storage_api_version: "1.1",
  client_id: 'tradingview.com',
  user_id: 'public_user_id',
  
  // 3. FORCE the style by disabling persistence for this instance
  disabled_features: [
    "header_saveload", 
    "use_localstorage_for_settings" // This prevents it from loading your previous 'candle' preference
  ],

  autosize: false,
  height: height,
  width: "100%",

  overrides: {
    "mainSeriesProperties.style": style, // Keep this as a backup
    "paneProperties.background": "#131722",
    "paneProperties.backgroundType": "solid",
  },
};


  return (
    <div 
      className="w-full relative bg-[#131722] rounded-lg border border-white/5 overflow-hidden"
      style={{ height: `${height}px` }} // Strict height on the wrapper
    >
      <TradingViewWidget
        scriptUrl={scriptUrl}
        config={config}
        containerId={containerId}
        height={height}
        className="absolute inset-0 w-full h-full" // Use absolute positioning to fill parent
      />
    </div>
  );
};

export default AdvancedStockChart;