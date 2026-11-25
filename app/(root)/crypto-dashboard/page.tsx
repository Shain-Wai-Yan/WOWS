import CryptoMarketOverview from "@/components/crypto/CryptoMarketOverview";
import TopCryptoOverview from "@/components/TopCryptoOverview";
import CryptoHeatmap from "@/components/crypto/CryptoHeatmap";
import CryptoNewsFeed from "@/components/crypto/CryptoNewsFeed";
import CryptoScreener from "@/components/crypto/CryptoScreener";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import MobileSectionNav, { type MobileNavSection } from "@/components/MobileSectionNav";
import { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Crypto Market Dashboard",
  description: "Real-time cryptocurrency market trends, live market pulse metrics, and interactive movers screener. Stay ahead of the market with WOWS.",
  path: "/crypto-dashboard",
});

const CRYPTO_SECTIONS: MobileNavSection[] = [
  {
    id: "crypto-pulse",
    label: "Market Pulse & Movers",
    shortLabel: "Pulse",
    iconName: "activity",
    badge: "Live",
    description: "Dominance, fear & greed, gainers",
  },
  {
    id: "crypto-news",
    label: "Crypto News Wire",
    shortLabel: "News",
    iconName: "zap",
    description: "Breaking crypto & macro news stream",
  },
  {
    id: "crypto-heatmap",
    label: "Crypto Heatmap",
    shortLabel: "Heatmap",
    iconName: "layout-grid",
    description: "Coin market cap & sector matrix",
  },
  {
    id: "crypto-coins",
    label: "Top Cryptocurrencies",
    shortLabel: "Coins",
    iconName: "coins",
    description: "Top assets by market cap & volume",
  },
  {
    id: "crypto-screener",
    label: "Crypto Screener",
    shortLabel: "Screener",
    iconName: "search",
    description: "Multi-parameter filter table",
  },
];

const CryptoDashboard = async () => {
  return (
    <div className="w-full max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8 pt-0 sm:pt-4 pb-16 flex flex-col gap-4 sm:gap-6">

      <h1 className="sr-only">Crypto Market Dashboard</h1>

      {/* ── Row 1: Market Pulse & Movers (Left 2 cols) + News & Intelligence (Right 1 col) ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3 items-start">

        {/* Left: Combined Market Pulse + Movers */}
        <section id="crypto-pulse" className="min-w-0 lg:col-span-2">
          <CryptoMarketOverview />
        </section>

        {/* Right: Live Crypto & Macro News Wire (Matches left 10-movers box height exactly at 732px) */}
        <div id="crypto-news" className="min-w-0 flex flex-col h-[560px] sm:h-[640px] lg:h-[732px] lg:max-h-[732px] overflow-hidden">
          <CryptoNewsFeed className="h-full max-h-full flex-1 min-h-0" />
        </div>

      </div>

      {/* ── Row 2: Heatmap + Top Cryptocurrencies ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3 items-start">

        <div id="crypto-heatmap" className="min-w-0 lg:col-span-2">
          <CryptoHeatmap />
        </div>

        <div id="crypto-coins" className="min-w-0">
          <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden flex flex-col">
            <PanelHeader title="Top Cryptocurrencies" subtitle="Popular crypto assets · Top 10" />
            <PanelBody className="overflow-hidden pt-1.5 sm:pt-2 flex-1 min-h-0">
              <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                <TopCryptoOverview />
              </div>
            </PanelBody>
          </Panel>
        </div>

      </div>

      {/* ── Row 3: Screener (Full Width) ── */}
      <div id="crypto-screener" className="w-full">
        <CryptoScreener />
      </div>

      {/* Mobile Floating Quick Navigator (Right Edge Thumb Control) */}
      <MobileSectionNav sections={CRYPTO_SECTIONS} />

    </div>
  );
};

export default CryptoDashboard;
