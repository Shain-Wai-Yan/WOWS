import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/better-auth/session";
import LandingHome from "@/components/home/LandingHome";
import DashboardScreen from "@/components/home/DashboardScreen";
import { buildMetadata } from "@/lib/seo";

/**
 * Describes the product, not the dashboard. Crawlers are always signed out, so
 * the landing branch is what actually gets indexed for the canonical URL.
 */
export const metadata: Metadata = buildMetadata({
  title: "WOWS — A trading desk that fits in a browser tab",
  description:
    "Licensed TradingView charts, live prices across global stocks and crypto, price alerts and Schema AI market intelligence that reads your watchlist — plus a $100,000 paper account to trade on.",
  path: "/",
});
export const dynamic = "force-dynamic";

const Home = async () => {
  // The marketing page must remain available during an auth/database outage.
  // Authenticated users can retry once the backend recovers; public visitors
  // should not receive a 500 merely because session lookup is unavailable.
  const session = await getCurrentSession().catch(() => null);

  // A signed-out visitor gets the marketing page here. The dashboard is not
  // withheld from them — it is open at `/dashboard`, which is where the nav
  // points — but `/` is the page a crawler indexes, so it argues for the
  // product rather than dropping a stranger into a terminal.
  if (!session?.user) return <LandingHome />;

  return <DashboardScreen isAuthenticated />;
};

export default Home;
