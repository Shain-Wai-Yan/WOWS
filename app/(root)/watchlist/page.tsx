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
export const dynamic = "force-dynamic";

const WatchlistPage = async () => {
  if (!(await getSessionUserId())) return <WatchlistMarketing />;

  const watchlistItems = await getWatchlistItems();

  const upCount = watchlistItems.filter((s) => (s.changePercent ?? 0) > 0).length;
  const downCount = watchlistItems.filter((s) => (s.changePercent ?? 0) < 0).length;

  return (
    <div className="page-shell pb-16">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-gray-100 sm:text-2xl">
            Watchlist
          </h1>
          <p className="mt-0.5 text-xs text-gray-400">
            {watchlistItems.length > 0
              ? `${watchlistItems.length} ${watchlistItems.length === 1 ? "asset" : "assets"} tracked · Live quotes active`
              : "Track your favorite assets in real time"}
          </p>
        </div>

        {watchlistItems.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <div className="flex items-center gap-2 rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 shadow-xs">
              <div className="flex items-center gap-1.5 text-emerald-400 font-mono font-semibold text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>{upCount}</span>
                <span className="text-[10px] text-zinc-400 font-sans font-normal">gainers</span>
              </div>
              <span className="h-3 w-px bg-hairline" />
              <div className="flex items-center gap-1.5 text-rose-400 font-mono font-semibold text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                <span>{downCount}</span>
                <span className="text-[10px] text-zinc-400 font-sans font-normal">decliners</span>
              </div>
            </div>
          </div>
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
