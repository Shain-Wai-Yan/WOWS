import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/better-auth/session";
import LandingHome from "@/components/home/LandingHome";
import DashboardScreen from "@/components/home/DashboardScreen";
import { buildMetadata } from "@/lib/seo";
import { AlertTriangle } from "lucide-react";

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
  // A failed lookup is not the same as being signed out. Show a neutral,
  // retryable outage state instead of either leaking the error as a generic 500
  // or rendering signed-out marketing around a valid client-side session.
  let session;
  try {
    session = await getCurrentSession();
  } catch (error) {
    console.error("Home session lookup failed:", error);
    return (
      <section className="flex min-h-[60vh] items-center justify-center px-4 py-16">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/20 bg-zinc-900 p-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10">
            <AlertTriangle className="h-7 w-7 text-amber-400" aria-hidden="true" />
          </div>
          <h1 className="mb-2 text-xl font-semibold text-gray-100">WOWS is temporarily unavailable</h1>
          <p className="mb-6 text-sm text-zinc-400">
            We couldn&apos;t verify your session. Your account is safe—please try again in a moment.
          </p>
          <form action="/" method="get">
            <button
              type="submit"
              className="inline-flex rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
            >
              Try again
            </button>
          </form>
        </div>
      </section>
    );
  }

  // A signed-out visitor gets the marketing page here. The dashboard is not
  // withheld from them — it is open at `/dashboard`, which is where the nav
  // points — but `/` is the page a crawler indexes, so it argues for the
  // product rather than dropping a stranger into a terminal.
  if (!session?.user) return <LandingHome />;

  return <DashboardScreen isAuthenticated />;
};

export default Home;
