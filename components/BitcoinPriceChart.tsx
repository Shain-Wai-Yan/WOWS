'use client';

import { useState, useEffect } from 'react';
import TradingViewWidget from "@/components/TradingViewWidget";

interface BitcoinPriceChartProps {
  height?: number;
}

const BitcoinPriceChart = ({ height = 700 }: BitcoinPriceChartProps) => {
  const [price, setPrice] = useState<string | null>(null);
  const [change24h, setChange24h] = useState<number | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>('');

  // Fetch Bitcoin data for the header
  useEffect(() => {
    const fetchBitcoinData = async () => {
      try {
        const response = await fetch('/api/tradingview/quote?symbol=BTC');
        const data = await response.json();
        if (data && !data.s) {
          setPrice(data.price?.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
          setChange24h(data.changePercent);
          // Use a more reliable logo source or fallback
          setLogoUrl('https://cryptologos.cc/logos/bitcoin-btc-logo.png');
        }
      } catch (error) {
        console.error('Error fetching Bitcoin data:', error);
      }
    };

    fetchBitcoinData();
    const dataInterval = setInterval(fetchBitcoinData, 30000);
    return () => clearInterval(dataInterval);
  }, []);

  // Matching your working file's configuration logic
  const scriptUrl = '/charting_library/charting_library.standalone.js';

  const config = {
    symbol: 'BINANCE:BTCUSDT',
    interval: '60',
    theme: 'dark',
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview',
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true, // Important: allows the chart to fill the container
    enabled_features: [], 
    disabled_features: ['use_localstorage_for_settings', 'study_templates'],
    overrides: {
        "mainSeriesProperties.style": 1,
        "paneProperties.background": "#131722",
        "paneProperties.backgroundType": "solid",
    },
  };

  return (
    <div 
      className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col w-full"
      style={{ height: `${height + 100}px` }} // Add space for the header
    >
      {/* Header Section */}
      <div className="p-6 border-b border-white/5 bg-[#0F1419] flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {logoUrl && <img src={logoUrl} alt="Bitcoin" className="w-10 h-10" />}
            <div>
              <h2 className="text-white text-lg font-bold">BITCOIN (BTC)</h2>
              {price && <p className="text-2xl font-bold text-white">{price}</p>}
            </div>
          </div>
          {change24h !== null && (
            <div className={`text-lg font-semibold px-3 py-1 rounded-lg ${
              change24h >= 0 ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
            }`}>
              {change24h >= 0 ? '+' : ''}{change24h.toFixed(2)}%
            </div>
          )}
        </div>
      </div>

      {/* Chart Container 
          Mirroring the h-[700px] from your working file.
          We use flex-grow to ensure it takes up the remaining space.
      */}
      <div className="flex-grow w-full">
        <TradingViewWidget
          scriptUrl={scriptUrl}
          config={config}
          containerId="bitcoin_price_chart_container"
          height={height}
        />
      </div>
    </div>
  );
};

export default BitcoinPriceChart;