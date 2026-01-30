'use client';

import { useState, useEffect } from 'react';
import TradingViewWidget from "@/components/TradingViewWidget";

interface BitcoinPriceChartProps {
  height?: number;
}

const BitcoinPriceChart = ({ height = 650 }: BitcoinPriceChartProps) => {
  const [price, setPrice] = useState<string | null>(null);
  const [change24h, setChange24h] = useState<number | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>('');

  // Fetch Bitcoin price data
  useEffect(() => {
    const fetchBitcoinData = async () => {
      try {
        const response = await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin&include_24hr_vol=true&include_market_cap=true&include_last_updated_at=true');
        const data = await response.json();
        if (data && data.length > 0) {
          setPrice(data[0].current_price.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
          setChange24h(data[0].price_change_percentage_24h);
          setLogoUrl(data[0].image);
        }
      } catch (error) {
        console.error('Error fetching Bitcoin data:', error);
      }
    };

    fetchBitcoinData();
    const dataInterval = setInterval(fetchBitcoinData, 30000);
    return () => clearInterval(dataInterval);
  }, []);

  // Chart config using charting_library with UDF datafeed
  const chartConfig = {
    symbol: 'BINANCE:BTCUSDT', // Binance Bitcoin/USDT pair - has reliable data
    interval: '60', // default to 1h
    theme: 'dark',
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview', // Use the UDF datafeed
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    studies_overrides: {},
    // Disabling study templates to fix 404 errors until backend support is added
    enabled_features: ['study_templates'],
    disabled_features: ['use_localstorage_for_settings'],
    studies: [
      'Volume@tv-basicstudies',
      'RSI@tv-basicstudies',
      'MACD@tv-basicstudies'
    ],
    overrides: {
      'mainSeriesProperties.style': 1, // Candlestick
      'paneProperties.background': '#131722',
      'paneProperties.backgroundType': 'solid'
    }
  };

  // Increase chart height relative to passed `height` to make it more prominent
  const chartHeight = Math.max(800, height + 200);

  return (
    <div className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col h-full w-full">
      {/* Header Section */}
      <div className="p-6 border-b border-white/5 bg-[#0F1419] flex-shrink-0">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            {logoUrl && <img src={logoUrl || "/placeholder.svg"} alt="Bitcoin" className="w-10 h-10" />}
            <div>
              <h2 className="text-white text-lg font-bold">BITCOIN (BTC)</h2>
              {price && <p className="text-2xl font-bold text-white">{price}</p>}
            </div>
          </div>
          {change24h !== null && (
            <div className={`text-lg font-semibold ${change24h >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {change24h >= 0 ? '+' : ''}{change24h.toFixed(2)}%
            </div>
          )}
        </div>

      </div>

      {/* Chart Container - fills remaining space */}
      <div className="flex-1 w-full h-full overflow-hidden">
        <TradingViewWidget
          scriptUrl="/charting_library/charting_library.standalone.js"
          config={chartConfig}
          height={chartHeight}
          containerId="bitcoin_price_chart_container"
          className="h-full w-full"
        />
      </div>
    </div>
  );
};

export default BitcoinPriceChart;
