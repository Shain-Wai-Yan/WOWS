"use client";

import { useState, useEffect, useRef } from 'react';

interface BitcoinPriceChartProps {
  height?: number;
}

const RANGES = [
  { label: '1D', range: '1D', interval: '15' },
  { label: '7D', range: '5D', interval: '60' },
  { label: '1M', range: '1M', interval: '240' },
  { label: '3M', range: '3M', interval: 'D' },
  { label: '1Y', range: '12M', interval: 'W' },
  { label: 'MAX', range: 'ALL', interval: 'M' },
];

const CHART_TYPES = [
  { label: 'Line', value: '1' },
  { label: 'Candle', value: '2' },
  { label: 'Area', value: '3' },
];

const BitcoinPriceChart = ({ height = 650 }: BitcoinPriceChartProps) => {
  const chartContainer = useRef<HTMLDivElement>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [change24h, setChange24h] = useState<number | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [activeRange, setActiveRange] = useState('1M');
  const [chartType, setChartType] = useState('1');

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

  // Load TradingView chart when range changes
  useEffect(() => {
    if (!chartContainer.current) return;

    const currentRange = RANGES.find(r => r.label === activeRange) || RANGES[2];
    
    // Clear previous content
    chartContainer.current.innerHTML = "";
    
    // Create and inject script with all advanced features
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      "autosize": true,
      "symbol": "INDEX:BTCUSD",
      "interval": currentRange.interval,
      "range": currentRange.range,
      "timezone": "Etc/UTC",
      "theme": "dark",
      "style": "1",
      "locale": "en",
      // Toolbar Features
      "toolbar_bg": "#f1f3f6",
      "enable_publishing": false,
      "allow_symbol_change": true,
      "save_image": true,
      "calendar": true,
      // Chart Features
      "hide_top_toolbar": false,
      "hide_legend": false,
      "details": true,
      "hotlist": true,
      "watchlist": false,
      "studies": [
        "STD;EMA:17:close",
        "STD;RSI:14:close",
        "STD;MACD:12:26:9:close"
      ],
      // Additional Features
      "show_popup_button": true,
      "popup_width": "1000",
      "popup_height": "650"
    });

    chartContainer.current.appendChild(script);
  }, [activeRange]);

  return (
    <div className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col h-full">
      {/* Header Section */}
      <div className="p-6 border-b border-white/5 bg-[#0F1419]">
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

        {/* Time Range Buttons */}
        <div className="flex gap-2 flex-wrap">
          {RANGES.map((r) => (
            <button
              key={r.label}
              onClick={() => setActiveRange(r.label)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeRange === r.label
                  ? 'bg-blue-600 text-white' 
                  : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart Container - fills remaining space */}
      <div 
        className="flex-1 w-full"
        ref={chartContainer}
        style={{ minHeight: `${height - 140}px` }}
      />
    </div>
  );
};

export default BitcoinPriceChart;
