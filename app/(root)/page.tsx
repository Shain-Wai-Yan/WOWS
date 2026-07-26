import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistTable from "@/components/WatchlistTable";
import NewsSection from "@/components/NewsSection";
import AdvancedChart from "@/components/AdvancedChart";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import {
  HEATMAP_WIDGET_CONFIG,
  MARKET_DATA_WIDGET_CONFIG,
  MARKET_OVERVIEW_WIDGET_CONFIG,
  TOP_STORIES_WIDGET_CONFIG,
  STATIC_TICKER_CONFIG
} from "@/lib/constants";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";
import { StaggerContainer, MotionSection } from "@/components/MotionWrappers";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";

const Home = async () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  const isAuthenticated = !!session?.user;

  const watchlistItems = await getWatchlistItems();
  const newsArticles = await getNews();

  return (
    <div className="flex w-full flex-col gap-5 pb-16 sm:gap-7 lg:gap-8">

      {/* Ticker tape. Scrolls away with the page — deliberately NOT sticky, so it
          doesn't sit pinned under the nav bar.
          Inset in `container` rather than full-bleed: its corners are rounded, and
          at full width they'd sit right on the viewport edge where the rounding
          reads as a clipping artefact instead of a card. */}
      <section className="container">
        <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
          <TradingViewWidget
            scriptUrl={`${scriptUrl}tickers.js`}
            config={STATIC_TICKER_CONFIG}
            height={76}
          />
        </div>
      </section>

      {/* Advanced chart — full-bleed on mobile (negative margin cancels the
          container's gutter), inset from sm up. */}
      <MotionSection className="container">
        <div className="-mx-4 sm:mx-0">
          <AdvancedChart />
        </div>
      </MotionSection>

      <StaggerContainer className="container flex flex-col gap-5 sm:gap-7 lg:gap-8">

        {/* Watchlist — renders its own empty state for signed-in users. */}
        {isAuthenticated && (
          <MotionSection className="w-full">
            <WatchlistTable watchlist={watchlistItems} />
          </MotionSection>
        )}

        {/* Market overview + heatmap */}
        <MotionSection className="grid w-full grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          <Panel className="widget-frame md:col-span-1">
            <PanelHeader title="Market Overview" subtitle="Commodities & sectors" />
            <PanelBody height="lg">
              <TradingViewWidget
                scriptUrl={`${scriptUrl}market-overview.js`}
                config={MARKET_OVERVIEW_WIDGET_CONFIG}
                className="h-full w-full"
                hideAttribution
              />
            </PanelBody>
          </Panel>

          <Panel className="widget-frame md:col-span-2">
            <PanelHeader title="Stock Heatmap" subtitle="S&P 500 by sector & market cap" />
            <PanelBody height="lg">
              <TradingViewWidget
                scriptUrl={`${scriptUrl}stock-heatmap.js`}
                config={HEATMAP_WIDGET_CONFIG}
                className="h-full w-full"
                hideAttribution
              />
            </PanelBody>
          </Panel>
        </MotionSection>

        {/* Top stories + market quotes */}
        <MotionSection className="grid w-full grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          <Panel className="widget-frame md:col-span-1">
            <PanelHeader title="Top Stories" subtitle="Latest market headlines" />
            <PanelBody height="lg">
              <TradingViewWidget
                scriptUrl={`${scriptUrl}timeline.js`}
                config={TOP_STORIES_WIDGET_CONFIG}
                className="h-full w-full"
                hideAttribution
              />
            </PanelBody>
          </Panel>

          <Panel className="widget-frame md:col-span-2">
            <PanelHeader title="Market Quotes" subtitle="Stocks, commodities & financials" />
            <PanelBody height="lg">
              <TradingViewWidget
                scriptUrl={`${scriptUrl}market-quotes.js`}
                config={MARKET_DATA_WIDGET_CONFIG}
                className="h-full w-full"
                hideAttribution
              />
            </PanelBody>
          </Panel>
        </MotionSection>

        {/* Finnhub news — full width, last */}
        <MotionSection className="w-full">
          <NewsSection articles={newsArticles} />
        </MotionSection>

      </StaggerContainer>
    </div>
  );
};

export default Home;
