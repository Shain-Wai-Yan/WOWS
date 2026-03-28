import { CRYPTO_CURRENCY_OVERVIEW_CONFIG } from "@/lib/constants";
import BitcoinPriceChart from "@/components/BitcoinPriceChart";
import TopCryptoOverview from "@/components/TopCryptoOverview";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Crypto Market Dashboard",
  description: "Real-time cryptocurrency market trends, Bitcoin price charts, and global crypto metrics. Stay ahead of the market with WOWS.",
  alternates: {
    canonical: "/crypto-dashboard",
  },
};

const CryptoDashboard = async () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <main className="min-h-screen bg-[#0B0E11] p-6 lg:p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl lg:text-4xl font-bold text-white mb-2">Crypto Market Dashboard</h1>
        <p className="text-gray-400">Monitor Bitcoin and cryptocurrency market trends in real-time</p>
      </div>

      {/* Main Grid Layout: 2/3 chart + 1/3 sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Left: Bitcoin Chart - 2/3 Width */}
        <section className="lg:col-span-2">
          <BitcoinPriceChart height={700} />
        </section>

        {/* Right: Dashboard Info - 1/3 Width */}
        <section className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col h-fit lg:h-[700px]">
          <div className="p-6 border-b border-white/5 bg-[#0F1419]">
            <h2 className="text-lg font-semibold text-white">Market Overview</h2>
            <p className="text-sm text-gray-400 mt-1">Key insights & statistics</p>
          </div>
          
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Market Stats */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">Global Metrics</h3>
              <div className="space-y-3">
                <div className="bg-[#0F1419] rounded-lg p-4">
                  <p className="text-xs text-gray-400 mb-1">Total Market Cap</p>
                  <p className="text-lg font-bold text-white">$2.1T</p>
                  <p className="text-xs text-green-400 mt-1">+2.4% (24h)</p>
                </div>
                <div className="bg-[#0F1419] rounded-lg p-4">
                  <p className="text-xs text-gray-400 mb-1">BTC Dominance</p>
                  <p className="text-lg font-bold text-white">44.2%</p>
                  <p className="text-xs text-red-400 mt-1">-0.8% (24h)</p>
                </div>
                <div className="bg-[#0F1419] rounded-lg p-4">
                  <p className="text-xs text-gray-400 mb-1">24h Volume</p>
                  <p className="text-lg font-bold text-white">$92.5B</p>
                  <p className="text-xs text-green-400 mt-1">+5.2% (24h)</p>
                </div>
              </div>
            </div>

            {/* Top Gainers */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">Top Gainers</h3>
              <div className="space-y-2">
                {[
                  { symbol: 'SOL', name: 'Solana', change: '+8.4%' },
                  { symbol: 'XRP', name: 'Ripple', change: '+6.2%' },
                  { symbol: 'DOGE', name: 'Dogecoin', change: '+4.1%' },
                ].map((crypto) => (
                  <div key={crypto.symbol} className="flex items-center justify-between bg-[#0F1419] rounded-lg p-3">
                    <div>
                      <p className="text-sm font-semibold text-white">{crypto.symbol}</p>
                      <p className="text-xs text-gray-400">{crypto.name}</p>
                    </div>
                    <p className="text-sm font-semibold text-green-400">{crypto.change}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Losers */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">Top Losers</h3>
              <div className="space-y-2">
                {[
                  { symbol: 'BCH', name: 'Bitcoin Cash', change: '-3.2%' },
                  { symbol: 'LTC', name: 'Litecoin', change: '-2.8%' },
                  { symbol: 'LINK', name: 'Chainlink', change: '-2.1%' },
                ].map((crypto) => (
                  <div key={crypto.symbol} className="flex items-center justify-between bg-[#0F1419] rounded-lg p-3">
                    <div>
                      <p className="text-sm font-semibold text-white">{crypto.symbol}</p>
                      <p className="text-xs text-gray-400">{crypto.name}</p>
                    </div>
                    <p className="text-sm font-semibold text-red-400">{crypto.change}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Market Overview Section - Full Width Below */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Crypto Screener - 2/3 Width */}
        <section className="lg:col-span-2 bg-[#131722] rounded-2xl overflow-hidden border border-white/5">
          <div className="p-4 border-b border-white/5 bg-[#0F1419]">
            <h2 className="text-lg font-semibold text-white">Crypto Market Screener</h2>
            <p className="text-sm text-gray-400 mt-1">Browse all cryptocurrencies by market cap and trends</p>
          </div>
          <div style={{ height: '600px', width: '100%' }}>
            <TradingViewWidget
              scriptUrl={`${scriptUrl}screener.js`}
              config={{ 
                  "width": "100%", 
                  "height": 600, 
                  "defaultColumn": "overview", 
                  "screener_type": "crypto_mkt", 
                  "displayCurrency": "USD", 
                  "colorTheme": "dark", 
                  "locale": "en",
                  "isTransparent": true
              }}
              height={600}
            />
          </div>
        </section>

        {/* Crypto Overview - 1/3 Width */}
        <section className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col h-[680px]">
          <div className="p-4 border-b border-white/5 bg-[#0F1419]">
            <h2 className="text-lg font-semibold text-white">Top Cryptocurrencies</h2>
            <p className="text-sm text-gray-400 mt-1">Popular crypto assets by market cap</p>
          </div>
          <div className="flex-1 overflow-hidden">
            <TopCryptoOverview />
          </div>
        </section>
      </div>
    </main>
  );
};

export default CryptoDashboard;
