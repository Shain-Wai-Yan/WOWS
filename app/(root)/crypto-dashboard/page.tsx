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
    <div className="w-full max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8 pt-0 sm:pt-3 pb-16">

      {/* ── Row 1: Market Pulse & Movers (Left 2 cols) + News & Intelligence (Right 1 col) ── */}
      <div className="mb-3 sm:mb-4 grid grid-cols-1 gap-3 sm:gap-6 lg:grid-cols-3 items-stretch">

        {/* Left: Combined Market Pulse + Movers */}
        <section id="crypto-pulse" className="min-w-0 lg:col-span-2">
          <CryptoMarketOverview />
        </section>

        {/* Right: Live Crypto & Macro News Wire (Matches left box height exactly: 670px) */}
        <div id="crypto-news" className="min-w-0 flex flex-col h-[670px] max-h-[670px] overflow-hidden">
          <CryptoNewsFeed className="h-full max-h-[670px] min-h-0" />
        </div>

      </div>

      {/* ── Row 2: Heatmap + Top Cryptocurrencies ── */}
      <div className="grid grid-cols-1 gap-3 sm:gap-6 lg:grid-cols-3">

        <div id="crypto-heatmap" className="min-w-0 lg:col-span-2">
          <CryptoHeatmap />
        </div>

        <div id="crypto-coins" className="min-w-0">
          <Panel className="rounded-none border-x-0 sm:rounded-2xl sm:border border-hairline shadow-none sm:shadow-elev-1">
            <PanelHeader title="Top Cryptocurrencies" subtitle="Popular crypto assets by market cap" />
            <PanelBody height="lg" className="overflow-hidden">
              <TopCryptoOverview />
            </PanelBody>
          </Panel>
        </div>

      </div>

      {/* ── Row 3: Screener (Full Width) ── */}
      <div id="crypto-screener" className="mt-3 sm:mt-6">
        <CryptoScreener />
      </div>

      {/* Mobile Floating Quick Navigator (Right Edge Thumb Control) */}
      <MobileSectionNav sections={CRYPTO_SECTIONS} />

    </div>
  );
};

export default CryptoDashboard;
