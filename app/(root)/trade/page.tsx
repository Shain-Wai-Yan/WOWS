import { redirect } from "next/navigation";
import { getPortfolio, getLeaderboard } from "@/lib/actions/paperTrading.actions";
import { getSessionUserId } from "@/lib/better-auth/session";
import TradeDashboard from "@/components/trade/TradeDashboard";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Paper Trading",
  description:
    "Practice trading stocks and crypto with a virtual $100,000 account using real-time prices. Track P&L, orders and climb the leaderboard — risk-free.",
  alternates: { canonical: "/trade" },
};

const TradePage = async () => {
  // Same reason as /watchlist and /alerts: the gate in `proxy.ts` only proves a
  // session cookie exists, and a revoked session leaves the cookie in place.
  // Here that would render a $0 portfolio, which is a worse lie than an empty
  // watchlist. See `getSessionUserId`.
  if (!(await getSessionUserId())) redirect("/sign-in");

  const [snapshot, leaderboard] = await Promise.all([getPortfolio(), getLeaderboard()]);

  return (
    <div className="page-shell pb-16">
      <TradeDashboard initialSnapshot={snapshot} initialLeaderboard={leaderboard} />
    </div>
  );
};

export default TradePage;
