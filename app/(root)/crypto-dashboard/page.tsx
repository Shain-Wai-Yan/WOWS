import BitcoinPriceChart from "@/components/BitcoinPriceChart";
import TopCryptoOverview from "@/components/TopCryptoOverview";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import { Metadata } from "next";
import { connection } from "next/server";
import { getMovers, type Mover } from "@/lib/markets/screener";
import SymbolLogo from "@/components/SymbolLogo";
import { parseCryptoSymbol } from "@/lib/instruments/crypto-symbol";
import { buildMetadata } from "@/lib/seo";
import { 
  CRYPTO_HEATMAP_WIDGET_CONFIG, 
  CRYPTO_TECH_ANALYSIS_WIDGET_CONFIG 
} from "@/lib/constants";

export const metadata: Metadata = buildMetadata({
  title: "Crypto Market Dashboard",
  description: "Real-time cryptocurrency market trends, Bitcoin price charts, and global crypto metrics. Stay ahead of the market with WOWS.",
  path: "/crypto-dashboard",
});

/**
 * The sidebar used to render hardcoded sample figures ("$2.1T market cap",
 * "SOL +8.4%") behind a "Sample" badge. It now reads the same live crypto
 * screener that backs `/markets`.
 *
 * The global-metrics tiles (total market cap, BTC dominance, 24h volume) are
 * gone rather than kept: Yahoo's screener does not carry them, and inventing
 * plausible numbers on a finance dashboard is worse than showing none.
 */
function MoverRow({ mover, change, up }: { mover: Mover; change: string; up: boolean }) {
  // The logo needs the full Yahoo pair (`BTC-USD`); the label wants the bare
  // ticker. `parseCryptoSymbol` also drops the numeric collision id Yahoo
  // appends to contested tickers, so this reads "HYPE" and not "HYPE32196".
  const parts = parseCryptoSymbol(mover.symbol);
  const label = parts ? parts.base : mover.symbol;

  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-surface-2 px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <SymbolLogo symbol={mover.symbol} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-gray-100">{label}</p>
          <p className="truncate text-xs text-gray-500">{mover.name}</p>
        </div>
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

  // The screener is live data. Defer it until a visitor requests this page so
  // Next does not attempt a Yahoo call while generating the deployment.
  await connection();

  // One screener call serves both lists. A failure here must not take the whole
  // dashboard down — the charts and widgets below are independent of it.
  let gainers: Mover[] = [];
  let losers: Mover[] = [];

  try {
    const crypto = await getMovers("crypto", 50);
    const ranked = [...crypto].sort((a, b) => b.changePercent - a.changePercent);
    gainers = ranked.slice(0, 3);
    losers = ranked.slice(-3).reverse();
  } catch (error) {
    console.error("[crypto-dashboard] movers failed", error);
  }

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
          <PanelHeader title="Market Movers" subtitle="Live, by 24-hour change" />

          <div className="space-y-5 overflow-y-auto p-4 sm:p-5">
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Top Gainers
              </h3>
              {gainers.length > 0 ? (
                <ul className="space-y-2">
                  {gainers.map((c) => (
                    <MoverRow
                      key={c.symbol}
                      mover={c}
                      change={`${c.changePercent >= 0 ? "+" : ""}${c.changePercent.toFixed(2)}%`}
                      up
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-gray-500">Movers are unavailable right now.</p>
              )}
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Top Losers
              </h3>
              {losers.length > 0 ? (
                <ul className="space-y-2">
                  {losers.map((c) => (
                    <MoverRow
                      key={c.symbol}
                      mover={c}
                      change={`${c.changePercent.toFixed(2)}%`}
                      up={false}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-gray-500">Movers are unavailable right now.</p>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* ── Row 2: Heatmap + Technical Analysis ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        
        <Panel className="widget-frame min-w-0 lg:col-span-2">
          <PanelHeader
            title="Crypto Heatmap"
            subtitle="Market overview visualized by size and performance"
          />
          <PanelBody height="lg">
            <TradingViewWidget
              scriptUrl={`${scriptUrl}crypto-coins-heatmap.js`}
              config={CRYPTO_HEATMAP_WIDGET_CONFIG}
              className="h-full w-full"
              hideAttribution
              fallbackLabel="Crypto Heatmap"
            />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader 
            title="Bitcoin Technicals" 
            subtitle="Live buy/sell gauges based on indicators" 
          />
          <PanelBody height="lg" className="overflow-hidden">
            <TradingViewWidget
              scriptUrl={`${scriptUrl}technical-analysis.js`}
              config={CRYPTO_TECH_ANALYSIS_WIDGET_CONFIG}
              className="h-full w-full"
              hideAttribution
              fallbackLabel="Bitcoin Technical Analysis"
            />
          </PanelBody>
        </Panel>

      </div>

      {/* ── Row 3: Screener + top cryptos ── */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-3">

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
              fallbackLabel="Crypto market screener"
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
