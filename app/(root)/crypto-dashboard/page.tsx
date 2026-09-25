import CryptoMarketOverview from "@/components/crypto/CryptoMarketOverview";
import TopCryptoOverview from "@/components/TopCryptoOverview";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { 
  CRYPTO_HEATMAP_WIDGET_CONFIG, 
  CRYPTO_TECH_ANALYSIS_WIDGET_CONFIG 
} from "@/lib/constants";

export const metadata: Metadata = buildMetadata({
  title: "Crypto Market Dashboard",
  description: "Real-time cryptocurrency market trends, live market pulse metrics, and interactive movers screener. Stay ahead of the market with WOWS.",
  path: "/crypto-dashboard",
});

const CryptoDashboard = async () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="page-shell pt-3 pb-16">

      {/* ── Row 1: Market Pulse & Movers (Combined Compact Container) + Right Panel ── */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">

        {/* Left: Combined Market Pulse + Movers */}
        <section className="min-w-0 lg:col-span-2">
          <CryptoMarketOverview />
        </section>

        {/* Right: Bitcoin Technicals */}
        <div className="flex flex-col">
          <Panel className="h-full">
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

      </div>

      {/* ── Row 2: Heatmap + Top Cryptocurrencies ── */}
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
          <PanelHeader title="Top Cryptocurrencies" subtitle="Popular crypto assets by market cap" />
          <PanelBody height="lg" className="overflow-hidden">
            <TopCryptoOverview />
          </PanelBody>
        </Panel>

      </div>

      {/* ── Row 3: Screener (Full Width) ── */}
      <div className="mt-4 sm:mt-6">
        <Panel className="widget-frame min-w-0 w-full">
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
      </div>

    </div>
  );
};

export default CryptoDashboard;
