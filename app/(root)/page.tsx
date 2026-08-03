import type { Metadata } from "next";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import LandingHome from "@/components/home/LandingHome";
import DashboardScreen from "@/components/home/DashboardScreen";

/**
 * Describes the product, not the dashboard. Crawlers are always signed out, so
 * the landing branch is what actually gets indexed for the canonical URL.
 */
export const metadata: Metadata = {
  title: "WOWS — A trading desk that fits in a browser tab",
  description:
    "Licensed TradingView charts, live prices across global stocks and crypto, price alerts and an AI analyst that reads your watchlist — plus a $100,000 paper account to trade on.",
  alternates: { canonical: "/" },
};

const Home = async () => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });

  // A signed-out visitor gets the marketing page here. The dashboard is not
  // withheld from them — it is open at `/dashboard`, which is where the nav
  // points — but `/` is the page a crawler indexes, so it argues for the
  // product rather than dropping a stranger into a terminal.
  if (!session?.user) return <LandingHome />;

  return <DashboardScreen isAuthenticated />;
};

export default Home;
