import BitcoinPriceChart from "@/components/BitcoinPriceChart";
import TopCryptoOverview from "@/components/TopCryptoOverview";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Crypto Market Dashboard",
  description: "Real-time cryptocurrency market trends, Bitcoin price charts, and global crypto metrics. Stay ahead of the market with WOWS.",
  alternates: {
    canonical: "/crypto-dashboard",
  },
};

/**
 * Placeholder figures for the sidebar. These are NOT live — they are hardcoded
 * sample values, so the UI labels them as such rather than presenting them as
 * market data. Wire them to a metrics endpoint to make the section real.
 */
const GLOBAL_METRICS = [
  { label: "Total Market Cap", value: "$2.1T", change: "+2.4%", up: true },
  { label: "BTC Dominance", value: "44.2%", change: "-0.8%", up: false },
  { label: "24h Volume", value: "$92.5B", change: "+5.2%", up: true },
];

const TOP_GAINERS = [
  { symbol: "SOL", name: "Solana", change: "+8.4%" },
  { symbol: "XRP", name: "Ripple", change: "+6.2%" },
  { symbol: "DOGE", name: "Dogecoin", change: "+4.1%" },
];

const TOP_LOSERS = [
  { symbol: "BCH", name: "Bitcoin Cash", change: "-3.2%" },
  { symbol: "LTC", name: "Litecoin", change: "-2.8%" },
  { symbol: "LINK", name: "Chainlink", change: "-2.1%" },
];

function MoverRow({ symbol, name, change, up }: { symbol: string; name: string; change: string; up: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-surface-2 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-gray-100">{symbol}</p>
        <p className="truncate text-xs text-gray-500">{name}</p>
      </div>
      <span
        className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tnum ${
          up ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
        }`}
      >
        {change}
      </span>
    </li>
  );
}

const CryptoDashboard = async () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="page-shell pb-16">

      {/* ── Page header ── */}
      <header className="mb-5 sm:mb-7">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl lg:text-4xl">
          Crypto Market Dashboard
        </h1>
        <p className="mt-1 text-sm text-gray-400 sm:text-base">
          Monitor Bitcoin and cryptocurrency market trends in real time
        </p>
      </header>

      {/* ── Row 1: Bitcoin chart + sidebar ── */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">

        <section className="min-w-0 lg:col-span-2">
          <BitcoinPriceChart />
        </section>

        <Panel>
          <PanelHeader
            title="Market Overview"
            subtitle="Key insights & statistics"
            actions={
              <span className="rounded-md border border-hairline-strong bg-tint px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                Sample
              </span>
            }
          />

          <div className="space-y-5 overflow-y-auto p-4 sm:p-5">
            {/* Global metrics — 2-up on mobile, stacked in the desktop rail */}
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Global Metrics
              </h3>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                {GLOBAL_METRICS.map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-hairline bg-surface-2 p-3">
                    <p className="mb-1 text-xs text-gray-400">{stat.label}</p>
                    <p className="text-base font-bold text-gray-100 tnum sm:text-lg">{stat.value}</p>
                    <p className={`mt-1 text-xs font-medium tnum ${stat.up ? "text-green-400" : "text-red-400"}`}>
                      {stat.change} (24h)
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Top Gainers
              </h3>
              <ul className="space-y-2">
                {TOP_GAINERS.map((c) => (
                  <MoverRow key={c.symbol} {...c} up />
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Top Losers
              </h3>
              <ul className="space-y-2">
                {TOP_LOSERS.map((c) => (
                  <MoverRow key={c.symbol} {...c} up={false} />
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      </div>

      {/* ── Row 2: Screener + top cryptos ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">

        <Panel className="widget-frame min-w-0 lg:col-span-2">
          <PanelHeader
            title="Crypto Market Screener"
            subtitle="Browse all cryptocurrencies by market cap and trends"
          />
          <PanelBody height="lg">
            <TradingViewWidget
              scriptUrl={`${scriptUrl}screener.js`}
              config={{
                width: "100%",
                height: "100%",
                defaultColumn: "overview",
                screener_type: "crypto_mkt",
                displayCurrency: "USD",
                colorTheme: "dark",
                locale: "en",
                isTransparent: true,
              }}
              className="h-full w-full"
              hideAttribution
            />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Top Cryptocurrencies" subtitle="Popular crypto assets by market cap" />
          <PanelBody height="lg" className="overflow-hidden">
            <TopCryptoOverview />
          </PanelBody>
        </Panel>

      </div>
    </div>
  );
};

export default CryptoDashboard;
