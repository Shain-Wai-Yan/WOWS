import { redirect } from "next/navigation";
import { getPortfolio, getLeaderboard } from "@/lib/actions/paperTrading.actions";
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

const TradePage = async () => {
  // Same reason as /watchlist and /alerts: the gate in `proxy.ts` only proves a
  // session cookie exists, and a revoked session leaves the cookie in place.
  // Here that would render a $0 portfolio, which is a worse lie than an empty
  // watchlist. See `getSessionUserId`.
  if (!(await getSessionUserId())) redirect("/sign-in");

  const [snapshot, leaderboard] = await Promise.all([getPortfolio(), getLeaderboard()]);

  return (
    <div className="page-shell px-1.5 sm:px-6 py-2.5 sm:py-8 lg:px-8 lg:py-10 pb-16">
      <TradeDashboard initialSnapshot={snapshot} initialLeaderboard={leaderboard} />
    </div>
  );
};

export default TradePage;
