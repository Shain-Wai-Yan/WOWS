import type { Metadata } from "next";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import LandingHome from "@/components/home/LandingHome";
import DashboardHome from "@/components/home/DashboardHome";

/**
 * Describes the product, not the dashboard. Crawlers are always signed out, so
 * the landing branch is what actually gets indexed for the canonical URL.
 */
export const metadata: Metadata = {
  title: "WOWS — Learn the market without losing money to it",
  description:
    "A market terminal and trading simulator in one: professional charts, live data, an AI analyst that reads your watchlist, and a $100,000 virtual account to practise on.",
  alternates: { canonical: "/" },
};

const Home = async () => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) return <LandingHome />;

  // Only fetched on the signed-in branch — a logged-out visitor has no
  // watchlist to enrich, and the landing page has no news section, so both
  // upstream round trips are pure waste there.
  const [watchlistItems, newsArticles] = await Promise.all([
    getWatchlistItems(),
    getNews(),
  ]);

  return <DashboardHome watchlistItems={watchlistItems} newsArticles={newsArticles} />;
};

export default Home;
