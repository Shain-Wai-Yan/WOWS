'use client';

import { useState, useEffect } from 'react';
import TradingViewWidget from '@/components/TradingViewWidget';

const TestChartPage = () => {
  const [symbol, setSymbol] = useState('AAPL');
  const [inputSymbol, setInputSymbol] = useState('AAPL');
  const [resolution, setResolution] = useState('D');
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    // Listen for console errors
    const handleError = (event: ErrorEvent) => {
      setErrors((prev) => [...prev, event.message]);
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  const scriptUrl = '/charting_library/charting_library.standalone.js';

  const config = {
    symbol,
    interval: resolution,
    timezone: 'Etc/UTC',
    datafeedUrl: '/api/tradingview',
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    studies_overrides: {},
    theme: 'dark',
  };

  const handleUpdateSymbol = () => {
    if (inputSymbol.trim()) {
      setSymbol(inputSymbol.toUpperCase());
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleUpdateSymbol();
    }
  };

  return (
    <div className="w-full min-h-screen flex flex-col bg-black p-6 gap-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Advanced Chart Test</h1>
        <p className="text-gray-400">Test the TradingView advanced chart with UDF datafeed</p>
      </div>

      {/* Controls */}
      <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-4 flex-shrink-0">
        {/* Symbol Input */}
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Symbol (e.g., AAPL, BINANCE:BTCUSDT)
            </label>
            <input
              type="text"
              value={inputSymbol}
              onChange={(e) => setInputSymbol(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Enter symbol..."
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            onClick={handleUpdateSymbol}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-medium"
          >
            Update
          </button>
        </div>

        {/* Resolution Select */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Resolution
          </label>
          <select
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500"
          >
            <option value="1">1 Minute</option>
            <option value="5">5 Minutes</option>
            <option value="15">15 Minutes</option>
            <option value="30">30 Minutes</option>
            <option value="60">1 Hour</option>
            <option value="D">Daily</option>
            <option value="W">Weekly</option>
            <option value="M">Monthly</option>
          </select>
        </div>

        {/* Test Info */}
        <div className="text-sm text-gray-400 bg-gray-900 p-2 rounded">
          <p><strong>Current:</strong> {symbol} | {resolution}</p>
          <p><strong>Datafeed:</strong> /api/tradingview</p>
          <p><strong>Library:</strong> /charting_library/charting_library.standalone.js</p>
        </div>
      </div>

      {/* Chart - Grows to fill available space */}
      <div className="w-full border border-gray-700 rounded-lg overflow-hidden bg-gray-900 flex-1" style={{ minHeight: '600px' }}>
        <TradingViewWidget
          scriptUrl={scriptUrl}
          config={config}
          height={600}
          className="h-[600px]"
        />
      </div>

      {/* Error Display */}
      {errors.length > 0 && (
        <div className="bg-red-900 border border-red-600 rounded-lg p-4 max-h-40 overflow-y-auto flex-shrink-0">
          <h3 className="font-semibold text-red-200 mb-2">Errors:</h3>
          <ul className="text-sm text-red-300 space-y-1">
            {errors.map((err, i) => (
              <li key={i}>- {err}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default TestChartPage;
