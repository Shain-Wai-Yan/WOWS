import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getSessionUserId } from "@/lib/better-auth/session";
import WatchlistTable from "@/components/WatchlistTable";
import { MotionSection } from "@/components/MotionWrappers";
import WatchlistMarketing, { watchlistMetadata } from "@/components/marketing/WatchlistMarketing";

/**
 * Branches on session — the same pattern `/` uses for `LandingHome` vs
 * `DashboardScreen`. A crawler is always signed out, so `watchlistMetadata`
 * describes the marketing branch, which is what actually gets indexed here.
 *
 * This used to `redirect("/sign-in")` for anyone without a valid session,
 * including the "revoked-but-still-present cookie" case `proxy.ts`'s gate
 * can't catch on its own (a stale cookie passes the gate; the real session
 * lookup here is what actually knows). That redirect is now implicit: no
 * session simply renders the marketing branch instead of the table, which
 * covers both "never signed in" and "signed out since" the same way.
 */
export const metadata = watchlistMetadata;

const WatchlistPage = async () => {
  if (!(await getSessionUserId())) return <WatchlistMarketing />;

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
