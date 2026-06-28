import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistTable from "@/components/WatchlistTable";
import NewsSection from "@/components/NewsSection";
import AdvancedChart from "@/components/AdvancedChart";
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
    <div className="flex min-h-screen w-full flex-col gap-6 md:gap-8 bg-zinc-950 pb-20">

      {/* Static Bar - Top of Dashboard */}
      <section className="w-full border-b border-white/5 pb-2 md:pb-4 shadow-[0_4px_30px_rgba(0,0,0,0.5)] bg-black/40 backdrop-blur-md sticky top-0 z-50">
        <TradingViewWidget
          scriptUrl={`${scriptUrl}tickers.js`}
          config={STATIC_TICKER_CONFIG}
          height={76}
        />
      </section>

      {/* Advanced Chart — full-bleed on mobile, padded on md+ */}
      <MotionSection className="w-full px-0 md:px-6 lg:px-8 md:max-w-[1600px] md:mx-auto animate-in fade-in zoom-in duration-700">
        <AdvancedChart />
      </MotionSection>

      <StaggerContainer 
        className="flex flex-col gap-6 md:gap-8 px-4 md:px-6 lg:px-8 max-w-[1600px] w-full mx-auto"
      >

        {/* Watchlist — shown to signed-in users (renders its own empty state) */}
        {isAuthenticated && (
          <MotionSection className="w-full rounded-2xl md:border md:border-white/5 md:bg-zinc-900/20 md:p-4 glass-panel">
            <WatchlistTable watchlist={watchlistItems} />
          </MotionSection>
        )}

        {/* Market Overview + Heatmap — stacked on mobile, side-by-side on md+ */}
        <MotionSection className="w-full">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">

            {/* Market Overview (Commodities) */}
            <div className="md:col-span-1 flex flex-col rounded-2xl overflow-hidden glass-panel shadow-2xl border border-white/5">
              <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02] shrink-0">
                <h2 className="text-sm font-semibold text-gray-200">Market Overview</h2>
                <p className="text-xs text-gray-500 mt-0.5">Commodities &amp; sectors</p>
              </div>
              <div className="flex-1 min-h-[420px] sm:min-h-[500px] md:min-h-[580px]">
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}market-overview.js`}
                  config={MARKET_OVERVIEW_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

            {/* Stock Heatmap */}
            <div className="md:col-span-2 flex flex-col rounded-2xl overflow-hidden glass-panel shadow-2xl border border-white/5">
              <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02] shrink-0">
                <h2 className="text-sm font-semibold text-gray-200">Stock Heatmap</h2>
                <p className="text-xs text-gray-500 mt-0.5">S&amp;P 500 by sector &amp; market cap</p>
              </div>
              <div className="flex-1 min-h-[420px] sm:min-h-[500px] md:min-h-[580px]">
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}stock-heatmap.js`}
                  config={HEATMAP_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

          </div>
        </MotionSection>

        {/* TradingView Top Stories & Market Quotes — stacked on mobile, side-by-side on md+ */}
        <MotionSection className="w-full">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">

            {/* Top Stories */}
            <div className="md:col-span-1 flex flex-col rounded-2xl overflow-hidden glass-panel shadow-2xl border border-white/5">
              <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02] shrink-0">
                <h2 className="text-sm font-semibold text-gray-200">Top Stories</h2>
                <p className="text-xs text-gray-500 mt-0.5">Latest market headlines</p>
              </div>
              <div className="flex-1 min-h-[420px] sm:min-h-[500px] md:min-h-[580px]">
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}timeline.js`}
                  config={TOP_STORIES_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

            {/* Market Quotes / Commodities */}
            <div className="md:col-span-2 flex flex-col rounded-2xl overflow-hidden glass-panel shadow-2xl border border-white/5">
              <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02] shrink-0">
                <h2 className="text-sm font-semibold text-gray-200">Market Quotes</h2>
                <p className="text-xs text-gray-500 mt-0.5">Stocks, commodities &amp; financials</p>
              </div>
              <div className="flex-1 min-h-[420px] sm:min-h-[500px] md:min-h-[580px]">
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}market-quotes.js`}
                  config={MARKET_DATA_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

          </div>
        </MotionSection>

        {/* Finnhub News — LAST, full width */}
        <MotionSection className="w-full">
          <NewsSection articles={newsArticles} />
        </MotionSection>

      </StaggerContainer>
    </div>
  );
};

export default Home;