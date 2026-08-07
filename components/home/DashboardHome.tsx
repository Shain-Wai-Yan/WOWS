import { Suspense } from "react";
import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistTable from "@/components/WatchlistTable";
import NewsSection from "@/components/NewsSection";
import AdvancedChart from "@/components/AdvancedChart";
import ChartingLibraryPreload from "@/components/ChartingLibraryPreload";
import InflationMap, { InflationMapSkeleton } from "@/components/markets/InflationMap";
import MarketTicker from "@/components/markets/MarketTicker";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import {
  HEATMAP_WIDGET_CONFIG,
  MARKET_DATA_WIDGET_CONFIG,
  MARKET_OVERVIEW_WIDGET_CONFIG,
  TOP_STORIES_WIDGET_CONFIG,
} from "@/lib/constants";
import { StaggerContainer, MotionSection } from "@/components/MotionWrappers";
import WatchlistPreview from "@/components/home/WatchlistPreview";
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

const DashboardHome = ({ watchlistItems, newsArticles, previewMovers, chartSymbols }: DashboardHomeProps) => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="flex w-full flex-col gap-5 pb-16 sm:gap-7 lg:gap-8">

      {/* Sits here, next to the AdvancedChart that needs it, rather than in the
          `(root)` layout where it used to live. From the layout it warmed 2.1MB
          of charting library on every route in the app — /terms, /privacy,
          /blogs, /settings, the signed-out landing page — none of which render
          a chart at all. Only this view and /stocks/[symbol] load the library. */}
      <ChartingLibraryPreload />

      {/* The page's only h1, and deliberately invisible.
          Every panel below carries an h2, so without this the document starts
          at heading level two — a screen reader gets a list of sections with
          nothing naming the page, and `/dashboard` is public and indexed. A
          visible title was the other option and was rejected: this screen opens
          on a ticker and a chart, and a heading bar above them is a row of
          furniture that tells a returning user nothing they don't know. */}
      <h1 className="sr-only">Market dashboard</h1>

      {/* Ticker tape. Scrolls away with the page — deliberately NOT sticky, so it
          doesn't sit pinned under the nav bar.
          Inset in `container` rather than full-bleed: its corners are rounded, and
          at full width they'd sit right on the viewport edge where the rounding
          reads as a clipping artefact instead of a card.
          Shared with the landing page, which is the point — this used to be the
          raw TradingView strip, which on a phone showed S&P 500 and dropped the
          other three. `MarketTicker` breaks it into a 2×2 there. */}
      <section className="container">
        <MarketTicker />
      </section>

      {/* Advanced chart — full-bleed on mobile (negative margin cancels the
          container's gutter), inset from sm up. */}
      <MotionSection className="container">
        <div className="-mx-4 sm:mx-0">
          <AdvancedChart symbols={chartSymbols} />
        </div>
      </MotionSection>

      <StaggerContainer className="container flex flex-col gap-5 sm:gap-7 lg:gap-8">

        {/* Watchlist — renders its own empty state. */}
        <MotionSection className="w-full">
          {previewMovers ? (
            <WatchlistPreview movers={previewMovers} />
          ) : (
            <WatchlistTable watchlist={watchlistItems} />
          )}
        </MotionSection>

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

        {/* Global inflation — full width, under the quotes.
            Placed here on purpose: the two panels above are prices, and this is
            the number those prices are measured against. It is also the only
            panel on the dashboard that is not a TradingView embed, so it gets
            its own row rather than sharing one.

            Its own Suspense boundary because it is the one section fed by a
            free third-party API (the IMF) rather than by our own datafeed. The
            boundary means a slow or dead upstream delays this panel alone —
            everything above it has already streamed — and `InflationMap`
            returns null rather than throwing if the fetch fails, so the
            dashboard degrades to its previous layout instead of erroring. */}
        <MotionSection className="w-full">
          <Suspense fallback={<InflationMapSkeleton />}>
            <InflationMap as="h2" />
          </Suspense>
        </MotionSection>

        {/* Finnhub news — full width, last */}
        <MotionSection className="w-full">
          <NewsSection articles={newsArticles} />
        </MotionSection>

      </StaggerContainer>
    </div>
  );
};

export default DashboardHome;
