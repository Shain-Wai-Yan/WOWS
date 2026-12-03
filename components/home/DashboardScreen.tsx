import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";
import { getMovers } from "@/lib/markets/movers";
import DashboardHome from "@/components/home/DashboardHome";
import { toChartSymbols } from "@/lib/chart-symbols";
import type { Mover } from "@/lib/markets/screener";

/**
 * Asked for more than the eight panes can hold because `toChartSymbols` drops
 * what it cannot chart — unmappable crypto collision ids, mostly — and a list
 * trimmed to exactly eight before filtering would arrive short.
 */
const MOVERS_FOR_CHART = 16;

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
        //
        // `actives` as well as `gainers`: the panel below wants the day's
        // biggest moves, but the chart grid wants the symbols people are
        // actually trading, which is a different screener and a different list.
        const [movers, actives, newsArticles] = await Promise.all([
            getMovers("gainers", 10, { cacheMode: "page" }).catch((error): Mover[] => {
                console.error("[dashboard] movers failed", error);
                return [];
            }),
            getMovers("actives", MOVERS_FOR_CHART, { cacheMode: "page" }).catch((error): Mover[] => {
                console.error("[dashboard] actives failed", error);
                return [];
            }),
            getNews(),
        ]);

        return (
            <DashboardHome
                watchlistItems={[]}
                newsArticles={newsArticles}
                previewMovers={movers}
                chartSymbols={toChartSymbols(actives.map((m) => m.symbol))}
            />
        );
    }

    const [watchlistItems, newsArticles] = await Promise.all([getWatchlistItems(), getNews()]);

    // What the visitor actually tracks, which is the whole point of showing
    // several charts at once. The grid sizes itself to this list, so a
    // three-symbol watchlist opens three panes rather than padding out to eight
    // with symbols they never asked for.
    let chartSymbols = toChartSymbols(watchlistItems.map((item) => item.symbol));

    // A signed-in visitor with an empty watchlist is in the same position as a
    // signed-out one, so they get the same grid. Fetched only in that case —
    // for everyone else it would be an upstream call whose result is discarded.
    if (chartSymbols.length === 0) {
        const actives = await getMovers("actives", MOVERS_FOR_CHART).catch((error): Mover[] => {
            console.error("[dashboard] actives failed", error);
            return [];
        });
        chartSymbols = toChartSymbols(actives.map((m) => m.symbol));
    }

    return (
        <DashboardHome
            watchlistItems={watchlistItems}
            newsArticles={newsArticles}
            chartSymbols={chartSymbols}
        />
    );
};

export default DashboardScreen;
