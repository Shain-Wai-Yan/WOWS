import { Suspense } from "react";
import TradeLeaderboardPanel from "@/components/trade/TradeLeaderboardPanel";
import { redirect } from "next/navigation";
import { signInHref } from "@/lib/config/auth-return";
import { getPortfolio } from "@/lib/actions/paperTrading.actions";
import { getSessionUserId } from "@/lib/better-auth/session";
import TradeDashboard from "@/components/trade/TradeDashboard";
import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";

// Still auth-gated, so a crawler receives a 307 to /sign-in and never sees this
// at all. Declaring it indexable with a canonical, as it used to, advertised a
// page that does not exist for the only visitor that reads canonicals.
//
// Rather than branching this route on session the way `/` and `/dashboard`
// do — where the signed-in and signed-out views are the same content — the
// marketing pitch for paper trading and the actual order-entry tool are
// different enough in shape that they live at two URLs: /paper-trading
// (indexable, describes the feature) and /trade (this page, the tool
// itself, gated and noindex). /paper-trading links here for "open the
// simulator".
export const metadata: Metadata = buildMetadata({
  title: "Paper Trading",
  description:
    "Practice trading stocks and crypto with a virtual $100,000 account using real-time prices. Track P&L, orders and climb the leaderboard — risk-free.",
  path: "/trade",
  noindex: true,
});
export const dynamic = "force-dynamic";

const TradePage = async ({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) => {
  const { view } = await searchParams;
  const portfolioView = view === "orders" || view === "holdings" ? view : "overview";
  // Same reason as /watchlist and /alerts: the gate in `proxy.ts` only proves a
  // session cookie exists, and a revoked session leaves the cookie in place.
  // Here that would render a $0 portfolio, which is a worse lie than an empty
  // watchlist. See `getSessionUserId`.
  if (!(await getSessionUserId())) redirect(signInHref(portfolioView === "overview" ? "/trade" : `/trade?view=${portfolioView}`));

  const snapshot = await getPortfolio();

  return (
    <div className="page-shell px-1.5 sm:px-6 py-2.5 sm:py-8 lg:px-8 lg:py-10 pb-16">
      <TradeDashboard
        initialSnapshot={snapshot}
        portfolioView={portfolioView}
        leaderboard={(
          <Suspense fallback={<div role="status" className="neu-card rounded-2xl p-5 text-sm text-text-secondary">Loading leaderboard…</div>}>
            <TradeLeaderboardPanel />
          </Suspense>
        )}
      />
    </div>
  );
};

export default TradePage;
