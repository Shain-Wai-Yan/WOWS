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
    <main className="min-h-screen bg-[#0B0E11] px-4 py-6 sm:px-6 lg:px-8 pb-20">

      {/* ── Page Header ── */}
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-1 sm:mb-2">
          Crypto Market Dashboard
        </h1>
        <p className="text-sm sm:text-base text-gray-400">
          Monitor Bitcoin and cryptocurrency market trends in real-time
        </p>
      </div>

      {/* ── Row 1: Bitcoin Chart + Sidebar ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 mb-4 sm:mb-6">

        {/* BTC Chart — full width mobile, 2/3 desktop */}
        <section className="lg:col-span-2 min-w-0">
          <BitcoinPriceChart />
        </section>

        {/* Sidebar — stacks below on mobile, 1/3 on desktop */}
        <section className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col">
          <div className="p-4 sm:p-5 border-b border-white/5 bg-[#0F1419] shrink-0">
            <h2 className="text-base sm:text-lg font-semibold text-white">Market Overview</h2>
            <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Key insights &amp; statistics</p>
          </div>

          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
            {/* Global Metrics — 2-col grid on mobile */}
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Global Metrics
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-3">
                {[
                  { label: 'Total Market Cap', value: '$2.1T',  change: '+2.4%', up: true  },
                  { label: 'BTC Dominance',    value: '44.2%', change: '-0.8%', up: false },
                  { label: '24h Volume',       value: '$92.5B', change: '+5.2%', up: true  },
                ].map((stat) => (
                  <div key={stat.label} className="bg-[#0F1419] rounded-xl p-3 border border-white/5">
                    <p className="text-xs text-gray-400 mb-1">{stat.label}</p>
                    <p className="text-base sm:text-lg font-bold text-white">{stat.value}</p>
                    <p className={`text-xs mt-1 font-medium ${stat.up ? 'text-green-400' : 'text-red-400'}`}>
                      {stat.change} (24h)
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Gainers */}
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Top Gainers
              </h3>
              <div className="space-y-2">
                {[
                  { symbol: 'SOL',  name: 'Solana',   change: '+8.4%' },
                  { symbol: 'XRP',  name: 'Ripple',   change: '+6.2%' },
                  { symbol: 'DOGE', name: 'Dogecoin', change: '+4.1%' },
                ].map((c) => (
                  <div key={c.symbol} className="flex items-center justify-between bg-[#0F1419] rounded-xl px-3 py-2.5 border border-white/5">
                    <div>
                      <p className="text-sm font-semibold text-white">{c.symbol}</p>
                      <p className="text-xs text-gray-500">{c.name}</p>
                    </div>
                    <span className="text-xs font-bold text-green-400 bg-green-500/10 px-2 py-0.5 rounded-md">
                      {c.change}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Losers */}
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Top Losers
              </h3>
              <div className="space-y-2">
                {[
                  { symbol: 'BCH',  name: 'Bitcoin Cash', change: '-3.2%' },
                  { symbol: 'LTC',  name: 'Litecoin',     change: '-2.8%' },
                  { symbol: 'LINK', name: 'Chainlink',    change: '-2.1%' },
                ].map((c) => (
                  <div key={c.symbol} className="flex items-center justify-between bg-[#0F1419] rounded-xl px-3 py-2.5 border border-white/5">
                    <div>
                      <p className="text-sm font-semibold text-white">{c.symbol}</p>
                      <p className="text-xs text-gray-500">{c.name}</p>
                    </div>
                    <span className="text-xs font-bold text-red-400 bg-red-500/10 px-2 py-0.5 rounded-md">
                      {c.change}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ── Row 2: Screener + Top Cryptos ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">

        {/* Crypto Screener — full width mobile, 2/3 desktop */}
        <section className="lg:col-span-2 bg-[#131722] rounded-2xl overflow-hidden border border-white/5 min-w-0">
          <div className="p-4 sm:p-5 border-b border-white/5 bg-[#0F1419]">
            <h2 className="text-base sm:text-lg font-semibold text-white">Crypto Market Screener</h2>
            <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
              Browse all cryptocurrencies by market cap and trends
            </p>
          </div>
          <div className="h-[480px] sm:h-[560px] w-full">
            <TradingViewWidget
              scriptUrl={`${scriptUrl}screener.js`}
              config={{
                width: "100%",
                height: 560,
                defaultColumn: "overview",
                screener_type: "crypto_mkt",
                displayCurrency: "USD",
                colorTheme: "dark",
                locale: "en",
                isTransparent: true,
              }}
              height={560}
              hideAttribution
            />
          </div>
        </section>

        {/* Top Cryptos — full width mobile, 1/3 desktop. Fixed list region so it
            shows ~5 at a time and scrolls, matching the screener height (no gap). */}
        <section className="bg-[#131722] rounded-2xl overflow-hidden border border-white/5 flex flex-col">
          <div className="p-4 sm:p-5 border-b border-white/5 bg-[#0F1419] shrink-0">
            <h2 className="text-base sm:text-lg font-semibold text-white">Top Cryptocurrencies</h2>
            <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Popular crypto assets by market cap</p>
          </div>
          <div className="h-[480px] sm:h-[560px] overflow-hidden">
            <TopCryptoOverview />
          </div>
        </section>

      </div>
    </main>
  );
};

export default CryptoDashboard;
