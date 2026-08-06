import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getSessionUserId } from "@/lib/better-auth/session";
import WatchlistTable from "@/components/WatchlistTable";
import { MotionSection } from "@/components/MotionWrappers";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "My Watchlist",
  description: "Every symbol you track, with live prices, daily change and market cap.",
  path: "/watchlist",
  // Per-user content, and gated — but `follow` stays on. `nofollow` stopped
  // crawlers traversing the symbol links out of this page for no benefit.
  noindex: true,
});

/**
 * The watchlist previously only existed as a panel on the dashboard, and the
 * account menu's "My watchlist" link pointed at `/` as a stand-in.
 */
const WatchlistPage = async () => {
  // Without this, a revoked-but-still-present session cookie gets past the gate
  // in `proxy.ts` and lands here, where an empty list reads as "your watchlist
  // is gone" rather than "you are signed out". See `getSessionUserId`.
  if (!(await getSessionUserId())) redirect("/sign-in");

  const watchlistItems = await getWatchlistItems();

  return (
    <div className="page-shell pb-16">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
            My watchlist
          </h1>
          <p className="mt-1.5 text-sm text-gray-400">
            {watchlistItems.length > 0
              ? `${watchlistItems.length} ${watchlistItems.length === 1 ? "symbol" : "symbols"} tracked. Prices update when the page loads.`
              : "Nothing here yet — star a symbol from its stock page to start tracking it."}
          </p>
        </div>

        {/* Movers summary. Only shown once there is something to summarise —
            "0 up, 0 down" on an empty watchlist is noise. */}
        {watchlistItems.length > 0 && (
          <dl className="flex items-center gap-2 text-xs">
            <div className="rounded-lg border border-hairline bg-surface-1 px-3 py-2">
              <dt className="text-gray-500">Up</dt>
              <dd className="tnum mt-0.5 text-sm font-bold text-green-400">
                {watchlistItems.filter((s) => (s.changePercent ?? 0) > 0).length}
              </dd>
            </div>
            <div className="rounded-lg border border-hairline bg-surface-1 px-3 py-2">
              <dt className="text-gray-500">Down</dt>
              <dd className="tnum mt-0.5 text-sm font-bold text-red-400">
                {watchlistItems.filter((s) => (s.changePercent ?? 0) < 0).length}
              </dd>
            </div>
          </dl>
        )}
      </header>

      <MotionSection className="w-full">
        {/* Renders its own empty state. */}
        <WatchlistTable watchlist={watchlistItems} />
      </MotionSection>
    </div>
  );
};

export default WatchlistPage;
