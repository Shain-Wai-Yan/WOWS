import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistTable from "@/components/WatchlistTable";
import ComprehensiveNews from "@/components/ComprehensiveNews";
import {
    HEATMAP_WIDGET_CONFIG,
    MARKET_DATA_WIDGET_CONFIG,
    MARKET_OVERVIEW_WIDGET_CONFIG,
    TOP_STORIES_WIDGET_CONFIG
} from "@/lib/constants";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";
import { getWatchlistSymbolsByEmail } from "@/lib/actions/watchlist.actions";

const Home = async () => {
    const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;
    
    // Fetch watchlist items for the authenticated user
    const watchlistItems = await getWatchlistItems();
    console.log('[v0] Dashboard: Fetched', watchlistItems.length, 'watchlist items');

    // Fetch initial news articles
    let initialNews = [];
    try {
        const symbols = await getWatchlistSymbolsByEmail();
        initialNews = await getNews(symbols.length > 0 ? symbols : undefined);
    } catch (error) {
        console.error('[v0] Failed to fetch initial news:', error);
    }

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

          {/* Comprehensive News Section */}
          <section className="w-full">
            <ComprehensiveNews 
              initialArticles={initialNews}
              enableSearch={true}
              enableFilters={true}
              articlesPerPage={12}
            />
          </section>

          <section className="grid w-full gap-8 home-section">
              <div className="h-full md:col-span-1 xl:col-span-2">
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
