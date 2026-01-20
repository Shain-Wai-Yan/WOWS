import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistTable from "@/components/WatchlistTable";
import NewsSection from "@/components/NewsSection";
import {
    HEATMAP_WIDGET_CONFIG,
    MARKET_DATA_WIDGET_CONFIG,
    MARKET_OVERVIEW_WIDGET_CONFIG,
} from "@/lib/constants";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";

const Home = async () => {
    const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;
    
    // Fetch watchlist items and news for the authenticated user
    const [watchlistItems, newsArticles] = await Promise.all([
      getWatchlistItems(),
      getNews().catch(err => {
        console.error('[v0] Failed to fetch news:', err);
        return [];
      })
    ]);
    
    console.log('[v0] Dashboard: Fetched', watchlistItems.length, 'watchlist items');
    console.log('[v0] Dashboard: Fetched', newsArticles.length, 'news articles');

    return (
        <div className="flex min-h-screen home-wrapper flex-col gap-8">
          {/* Watchlist Section - Only show if user has items */}
          {watchlistItems.length > 0 && (
            <section className="w-full">
              <WatchlistTable watchlist={watchlistItems} />
            </section>
          )}
          
          <section className="grid w-full gap-8 home-section">
              <div className="md:col-span-1 xl:col-span-1">
                  <TradingViewWidget
                    title="Market Overview"
                    scriptUrl={`${scriptUrl}market-overview.js`}
                    config={MARKET_OVERVIEW_WIDGET_CONFIG}
                    className="custom-chart"
                    height={600}
                  />
              </div>
              <div className="md-col-span xl:col-span-2">
                  <TradingViewWidget
                      title="Stock Heatmap"
                      scriptUrl={`${scriptUrl}stock-heatmap.js`}
                      config={HEATMAP_WIDGET_CONFIG}
                      height={600}
                  />
              </div>
          </section>
          
          {/* News Section - Real data from Finnhub API */}
          <section className="w-full">
            <NewsSection articles={newsArticles} />
          </section>
          
          <section className="grid w-full gap-8 home-section">
              <div className="h-full w-full">
                  <TradingViewWidget
                      scriptUrl={`${scriptUrl}market-quotes.js`}
                      config={MARKET_DATA_WIDGET_CONFIG}
                      height={600}
                  />
              </div>
          </section>
        </div>
    )
}

export default Home;
