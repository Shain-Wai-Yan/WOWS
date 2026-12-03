import type { Metadata } from "next";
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
 * Nothing on the SSR shell is personal: the chart, heatmap, market overview,
 * quotes and news are all public market data cached via ISR. Watchlist and
 * paper-trading state hydrate client-side inside `WOWSDashboardStation`.
 */
export const metadata: Metadata = buildMetadata({
    title: "Market Dashboard",
    description:
        "Live charts, a market heatmap, sector overview, quotes and market news on one screen. Open to everyone — sign in to add your own watchlist.",
        path: "/dashboard",
});
export const revalidate = 300;

const DashboardPage = () => {
    return <DashboardScreen isAuthenticated={false} />;
};

export default DashboardPage;
