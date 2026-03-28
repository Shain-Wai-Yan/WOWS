'use client';

import { useState, useEffect } from 'react';

interface CryptoData {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  price_change_percentage_24h: number;
  market_cap: number;
  total_volume: number;
  circulating_supply: number;
}

const TopCryptoOverview = () => {
  const [cryptos, setCryptos] = useState<CryptoData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('top10');

  useEffect(() => {
    const fetchTopCryptos = async () => {
      try {
        const symbols = 'BTC,ETH,SOL,BNB,XRP,ADA,DOGE,TRX,LINK,AVAX';
        const response = await fetch(`/api/tradingview/quote?symbols=${symbols}`);
        const data = await response.json();
        
        if (Array.isArray(data)) {
          const mappedData: CryptoData[] = data.map((item: any, index: number) => ({
            id: item.symbol,
            symbol: item.symbol.replace('-USD', '').toLowerCase(),
            name: item.name,
            image: item.image,
            current_price: item.price,
            price_change_percentage_24h: item.changePercent,
            market_cap: item.marketCap || 0, // Yahoo might not have all these in the compact quote
            total_volume: item.volume || 0,
            circulating_supply: 0,
          }));
          setCryptos(mappedData);
          setLoading(false);
        }
      } catch (error) {
        console.error('Error fetching crypto data:', error);
        setLoading(false);
      }
    };

    fetchTopCryptos();
    const interval = setInterval(fetchTopCryptos, 60000);
    return () => clearInterval(interval);
  }, []);

  const formatNumber = (num: number) => {
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
    return `$${num.toFixed(2)}`;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Tabs */}
      <div className="flex gap-2 px-4 pt-4 border-b border-white/5">
        <button
          onClick={() => setActiveTab('top10')}
          className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
            activeTab === 'top10'
              ? 'bg-blue-600 text-white'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          Top 10
        </button>
        <button
          onClick={() => setActiveTab('stats')}
          className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
            activeTab === 'stats'
              ? 'bg-blue-600 text-white'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          Analytics
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeTab === 'top10' ? (
          loading ? (
            <div className="flex items-center justify-center h-full text-gray-400">
              Loading...
            </div>
          ) : (
            <div className="overflow-y-auto p-4" style={{ maxHeight: 'calc(100% - 0px)', height: '100%' }}>
              <div className="space-y-2">
                {cryptos.map((crypto, index) => (
                  <div key={crypto.id} className="bg-[#0F1419] rounded-lg p-3 hover:bg-[#1a1f2e] transition-colors">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-500 w-6">{index + 1}</span>
                        <img src={crypto.image || "/placeholder.svg"} alt={crypto.name} className="w-6 h-6 rounded-full" />
                        <div>
                          <p className="text-sm font-semibold text-white">{crypto.symbol.toUpperCase()}</p>
                          <p className="text-xs text-gray-500">{crypto.name}</p>
                        </div>
                      </div>
                      <div className={`text-xs font-semibold ${
                        crypto.price_change_percentage_24h >= 0 ? 'text-green-400' : 'text-red-400'
                      }`}>
                        {crypto.price_change_percentage_24h >= 0 ? '+' : ''}
                        {crypto.price_change_percentage_24h.toFixed(2)}%
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <p className="text-gray-500">Price</p>
                        <p className="text-white font-semibold">${crypto.current_price.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-gray-500">Market Cap</p>
                        <p className="text-white font-semibold">{formatNumber(crypto.market_cap)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : (
          <div className="overflow-y-auto flex-1 p-4">
            <div className="space-y-3">
              <div className="bg-[#0F1419] rounded-lg p-3">
                <p className="text-xs text-gray-400 mb-1">Total Top 10 Market Cap</p>
                <p className="text-lg font-bold text-white">
                  {formatNumber(cryptos.reduce((sum, c) => sum + (c.market_cap || 0), 0))}
                </p>
                <p className="text-xs text-green-400 mt-1">
                  Avg Change: {(cryptos.reduce((sum, c) => sum + c.price_change_percentage_24h, 0) / cryptos.length).toFixed(2)}%
                </p>
              </div>

              <div className="bg-[#0F1419] rounded-lg p-3">
                <p className="text-xs text-gray-400 mb-1">Total 24h Volume</p>
                <p className="text-lg font-bold text-white">
                  {formatNumber(cryptos.reduce((sum, c) => sum + (c.total_volume || 0), 0))}
                </p>
              </div>

              <div className="bg-[#0F1419] rounded-lg p-3">
                <p className="text-xs text-gray-400 mb-1">Avg Circulating Supply</p>
                <p className="text-lg font-bold text-white">
                  {(cryptos.reduce((sum, c) => sum + (c.circulating_supply || 0), 0) / cryptos.length).toFixed(0)}
                </p>
              </div>

              <div className="bg-[#0F1419] rounded-lg p-3">
                <p className="text-xs text-gray-400 mb-2">Top Gainers</p>
                <div className="space-y-1">
                  {[...cryptos]
                    .sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h)
                    .slice(0, 3)
                    .map((crypto) => (
                      <div key={crypto.id} className="flex justify-between text-xs">
                        <span className="text-white">{crypto.symbol.toUpperCase()}</span>
                        <span className="text-green-400 font-semibold">+{crypto.price_change_percentage_24h.toFixed(2)}%</span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-[#0F1419] rounded-lg p-3">
                <p className="text-xs text-gray-400 mb-2">Top Losers</p>
                <div className="space-y-1">
                  {[...cryptos]
                    .sort((a, b) => a.price_change_percentage_24h - b.price_change_percentage_24h)
                    .slice(0, 3)
                    .map((crypto) => (
                      <div key={crypto.id} className="flex justify-between text-xs">
                        <span className="text-white">{crypto.symbol.toUpperCase()}</span>
                        <span className="text-red-400 font-semibold">{crypto.price_change_percentage_24h.toFixed(2)}%</span>
                      </div>
                  ))}
              </div>
            </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TopCryptoOverview;
