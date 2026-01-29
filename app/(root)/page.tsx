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

const Home = async () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  const watchlistItems = await getWatchlistItems();
  const newsArticles = await getNews();

  return (
    <div className="flex min-h-screen home-wrapper flex-col gap-8">

      {/* Static Bar - Top of Dashboard */}
<section className="w-full border-b border-white/10 pb-4">
  <TradingViewWidget
    scriptUrl={`${scriptUrl}tickers.js`}
    config={STATIC_TICKER_CONFIG}
    height={76} // Set a specific height for the ticker
  />
</section>

<section className="w-full">
    <AdvancedChart />
</section>

      {/* Watchlist */}
      {watchlistItems.length > 0 && (
        <section className="w-full">
          <WatchlistTable watchlist={watchlistItems} />
        </section>
      )}

      {/* Market Overview + Heatmap */}
      <section className="grid w-full gap-8 home-section">
        <div className="md:col-span-1 xl:col-span-1">
          <TradingViewWidget
            title="Market Overview"
            scriptUrl={`${scriptUrl}market-overview.js`}
            config={MARKET_OVERVIEW_WIDGET_CONFIG}
            height={600}
          />
        </div>

        <div className="md:col-span-1 xl:col-span-2">
          <TradingViewWidget
            title="Stock Heatmap"
            scriptUrl={`${scriptUrl}stock-heatmap.js`}
            config={HEATMAP_WIDGET_CONFIG}
            height={600}
          />
        </div>
      </section>

      {/* TradingView Top Stories */}
      <section className="grid w-full gap-8 home-section">
        <div className="h-full md:col-span-1 xl:col-span-1">
          <TradingViewWidget
            scriptUrl={`${scriptUrl}timeline.js`}
            config={TOP_STORIES_WIDGET_CONFIG}
            height={600}
          />
        </div>

        <div className="h-full md:col-span-1 xl:col-span-2">
          <TradingViewWidget
            scriptUrl={`${scriptUrl}market-quotes.js`}
            config={MARKET_DATA_WIDGET_CONFIG}
            height={600}
          />
        </div>
      </section>

      {/* ✅ Finnhub News — LAST, full width */}
      <section className="w-full">
        <NewsSection articles={newsArticles} />
      </section>

    </div>
  );
};

export default Home;