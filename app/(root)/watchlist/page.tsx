import type { Metadata } from "next";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import WatchlistTable from "@/components/WatchlistTable";
import { MotionSection } from "@/components/MotionWrappers";

export const metadata: Metadata = {
  title: "My Watchlist",
  description: "Every symbol you track, with live prices, daily change and market cap.",
  robots: { index: false, follow: false },
};

/**
 * The watchlist previously only existed as a panel on the dashboard, and the
 * account menu's "My watchlist" link pointed at `/` as a stand-in.
 */
const WatchlistPage = async () => {
  const watchlistItems = await getWatchlistItems();

  return (
    <div className="page-shell pb-16">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          My watchlist
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          {watchlistItems.length > 0
            ? `${watchlistItems.length} ${watchlistItems.length === 1 ? "symbol" : "symbols"} tracked. Prices update when the page loads.`
            : "Nothing here yet — star a symbol from its stock page to start tracking it."}
        </p>
      </header>

      <MotionSection className="w-full">
        {/* Renders its own empty state. */}
        <WatchlistTable watchlist={watchlistItems} />
      </MotionSection>
    </div>
  );
};

export default WatchlistPage;
