import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/better-auth/session";
import DashboardScreen from "@/components/home/DashboardScreen";
import { buildMetadata } from "@/lib/seo";

/**
 * The dashboard, open to everyone.
 *
 * Split out from `/` so the "Dashboard" nav item has somewhere to go when
 * nobody is signed in. It previously pointed at `/`, which serves the marketing
 * page to a signed-out visitor — so the one control that says "show me the
 * product" was the one that refused to.
 *
 * Nothing on it is personal: the chart, heatmap, market overview, quotes and
 * news are all public market data. The watchlist panel is the sole exception
 * and `DashboardScreen` substitutes live movers there.
 */
export const metadata: Metadata = buildMetadata({
    title: "Market Dashboard",
    description:
        "Live charts, a market heatmap, sector overview, quotes and market news on one screen. Open to everyone — sign in to add your own watchlist.",
        path: "/dashboard",
});
export const dynamic = "force-dynamic";

const DashboardPage = async () => {
    let authenticated = false;
    let sessionUnavailable = false;
    try {
        authenticated = Boolean((await getCurrentSession())?.user);
    } catch {
        sessionUnavailable = true;
        console.error("[dashboard] Could not verify the session");
    }

    return (
        <>
            {sessionUnavailable && (
                <div className="container pt-4">
                    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-hairline bg-surface-1 px-4 py-2 text-sm text-text-secondary">
                        <p>Account data is temporarily unavailable. Public market data is shown below.</p>
                        <form action="/dashboard" method="get">
                            <button type="submit" className="font-semibold text-accent-ink hover:underline">Retry</button>
                        </form>
                    </div>
                </div>
            )}
            <DashboardScreen isAuthenticated={authenticated} />
        </>
    );
};

export default DashboardPage;
