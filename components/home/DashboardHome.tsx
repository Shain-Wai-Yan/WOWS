import { Suspense } from "react";
import TradingViewWidget from "@/components/TradingViewWidget";
import NewsSection from "@/components/NewsSection";
import ChartingLibraryPreload from "@/components/ChartingLibraryPreload";
import InflationMap, { InflationMapSkeleton } from "@/components/markets/InflationMap";
import MarketTicker from "@/components/markets/MarketTicker";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import {
  HEATMAP_WIDGET_CONFIG,
  MARKET_DATA_WIDGET_CONFIG,
  MARKET_OVERVIEW_WIDGET_CONFIG,
} from "@/lib/constants";
import DashboardTopStories from "@/components/home/DashboardTopStories";
import { StaggerContainer, MotionSection } from "@/components/MotionWrappers";
import WOWSDashboardStation from "@/components/home/WOWSDashboardStation";
import MobileSectionNav, { type MobileNavSection } from "@/components/MobileSectionNav";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";

/**
 * The dashboard view, served to signed-in users at `/` and to everyone at
 * `/dashboard`.
 *
 * Every widget here is public market data, so the signed-out version is the
 * same page rather than a cut-down teaser. Only the watchlist differs — see
 * `previewMovers`.
 */

type DashboardHomeProps = {
  watchlistItems: StockWithData[];
  /** Derived from the consumer so the article shape stays defined in one place. */
  newsArticles: React.ComponentProps<typeof NewsSection>["articles"];
  /**
   * Present only for signed-out visitors. Swaps the watchlist for live movers,
   * because a watchlist with no account behind it has nothing to show and its
   * empty state ("tap the star to add your first one") is advice a logged-out
   * visitor cannot act on.
   */
  previewMovers?: Mover[];
  /**
   * Symbols for the multi-pane chart grid, in pane order — the visitor's
   * watchlist when they have one, the day's most-active symbols otherwise.
   * Resolved server-side in `DashboardScreen` because auth in this app is
   * server-only, and the list also caps how many panes open.
   */
  chartSymbols?: string[];
};

const DASHBOARD_SECTIONS: MobileNavSection[] = [
  {
    id: "market-ticker",
    label: "Market Ticker",
    shortLabel: "Ticker",
    iconName: "activity",
    description: "S&P 500, Nasdaq, Bitcoin & Gold",
  },
  {
    id: "market-workstation",
    label: "Trading Workstation",
    shortLabel: "Charts",
    iconName: "trending-up",
    badge: "Live",
    description: "Multi-pane chart & docked order desk",
  },
  {
    id: "market-heatmap",
    label: "Stock Heatmap",
    shortLabel: "Heatmap",
    iconName: "layout-grid",
    description: "S&P 500 sectors & commodities overview",
  },
  {
    id: "market-quotes",
    label: "Top Stories & Quotes",
    shortLabel: "Quotes",
    iconName: "newspaper",
    description: "Headlines & financial market quotes",
  },
  {
    id: "market-inflation",
    label: "Global Inflation Map",
    shortLabel: "Inflation",
    iconName: "globe",
    badge: "IMF",
    description: "World consumer price choropleth",
  },
  {
    id: "market-wire",
    label: "Market Wire Feed",
    shortLabel: "Wire",
    iconName: "zap",
    badge: "Terminal",
    description: "Real-time institutional newswire stream",
  },
];

const DashboardHome = ({ watchlistItems, newsArticles, previewMovers, chartSymbols }: DashboardHomeProps) => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="flex w-full flex-col gap-4 pb-16 sm:gap-7 lg:gap-8 pt-2">

      {/* Sits here, next to the AdvancedChart that needs it */}
      <ChartingLibraryPreload />

      {/* The page's only h1, and deliberately invisible for screen readers. */}
      <h1 className="sr-only">Market dashboard</h1>

      {/* Ticker tape in Neumorphic frame */}
      <section id="market-ticker" className="w-full max-w-[1600px] mx-auto px-2 sm:px-6 lg:px-8">
        <MarketTicker />
      </section>

      {/* TradingView Workstation: Advanced Chart + Docked Watchlist Side Panel */}
      <div id="market-workstation">
        <MotionSection className="w-full max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8">
          <WOWSDashboardStation
            watchlistItems={watchlistItems}
            chartSymbols={chartSymbols}
            previewMovers={previewMovers}
          />
        </MotionSection>
      </div>

      <StaggerContainer className="w-full max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8 flex flex-col gap-5 sm:gap-7 lg:gap-8">

        {/* Market overview + heatmap */}
        <div id="market-heatmap">
          <MotionSection className="grid w-full grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
            <Panel className="neu-card md:col-span-1 p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden">
              <PanelHeader title="Market Overview" subtitle="Commodities & sectors" />
              <PanelBody height="lg" className="pt-1.5 sm:pt-2">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl={`${scriptUrl}market-overview.js`}
                    config={MARKET_OVERVIEW_WIDGET_CONFIG}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                  />
                </div>
              </PanelBody>
            </Panel>

            <Panel className="neu-card md:col-span-2 p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden">
              <PanelHeader title="Stock Heatmap" subtitle="S&P 500 by sector & market cap" />
              <PanelBody height="lg" className="pt-1.5 sm:pt-2">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl={`${scriptUrl}stock-heatmap.js`}
                    config={HEATMAP_WIDGET_CONFIG}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                  />
                </div>
              </PanelBody>
            </Panel>
          </MotionSection>
        </div>

        {/* Top stories + market quotes */}
        <div id="market-quotes">
          <MotionSection className="grid w-full grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
            <Panel className="neu-card md:col-span-1 p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden">
              <PanelHeader title="Top Stories" subtitle="Latest market headlines" />
              <PanelBody height="lg" className="overflow-hidden p-1 sm:p-1.5 pt-1.5 sm:pt-2">
                <DashboardTopStories articles={newsArticles} />
              </PanelBody>
            </Panel>

            <Panel className="neu-card md:col-span-2 p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden">
              <PanelHeader title="Market Quotes" subtitle="Stocks, commodities & financials" />
              <PanelBody height="lg" className="pt-1.5 sm:pt-2">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl={`${scriptUrl}market-quotes.js`}
                    config={MARKET_DATA_WIDGET_CONFIG}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                  />
                </div>
              </PanelBody>
            </Panel>
          </MotionSection>
        </div>

        {/* Global inflation — full width, under the quotes. */}
        <div id="market-inflation">
          <MotionSection className="w-full">
            <Suspense fallback={<InflationMapSkeleton className="neu-card p-1 sm:p-2 rounded-none sm:rounded-3xl border-x-0 sm:border" />}>
              <InflationMap as="h2" className="p-1 sm:p-2 rounded-none sm:rounded-3xl border-x-0 sm:border" />
            </Suspense>
          </MotionSection>
        </div>

        {/* Finnhub news — full width, last */}
        <div id="market-wire">
          <MotionSection className="w-full">
            <NewsSection articles={newsArticles} className="p-1 sm:p-2 rounded-none sm:rounded-3xl border-x-0 sm:border" />
          </MotionSection>
        </div>

      </StaggerContainer>

      {/* Mobile Floating Quick Navigator (Right Edge Thumb Control) */}
      <MobileSectionNav sections={DASHBOARD_SECTIONS} />
    </div>
  );
};

export default DashboardHome;
