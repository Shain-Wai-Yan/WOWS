import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";
import { getMovers } from "@/lib/markets/screener";
import DashboardHome from "@/components/home/DashboardHome";
import type { Mover } from "@/lib/markets/screener";

/**
 * Loads the dashboard for whoever is asking.
 *
 * Both `/` (signed in) and `/dashboard` (everyone) render through here, so
 * there is one definition of what the dashboard is and no chance of the two
 * drifting apart.
 *
 * A signed-out visitor gets the whole thing — chart, heatmap, market overview,
 * quotes, news — because none of it is personal and gating it only hides the
 * product from the people deciding whether to sign up. The one panel that
 * genuinely cannot work is the watchlist, so that slot is filled with the day's
 * movers and labelled as the thing a watchlist would replace.
 */

const DashboardScreen = async ({ isAuthenticated }: { isAuthenticated: boolean }) => {
    if (!isAuthenticated) {
        // Movers are cached per category for two minutes and shared by every
        // visitor, so the public dashboard costs one upstream call per two
        // minutes across all of them rather than one per page view.
        const [movers, newsArticles] = await Promise.all([
            getMovers("gainers", 6).catch((error): Mover[] => {
                console.error("[dashboard] movers failed", error);
                return [];
            }),
            getNews(),
        ]);

        return <DashboardHome watchlistItems={[]} newsArticles={newsArticles} previewMovers={movers} />;
    }

    const [watchlistItems, newsArticles] = await Promise.all([getWatchlistItems(), getNews()]);

    return <DashboardHome watchlistItems={watchlistItems} newsArticles={newsArticles} />;
};

export default DashboardScreen;
