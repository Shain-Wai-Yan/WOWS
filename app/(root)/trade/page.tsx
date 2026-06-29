import { getPortfolio, getLeaderboard } from "@/lib/actions/paperTrading.actions";
import TradeDashboard from "@/components/trade/TradeDashboard";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Paper Trading",
  description:
    "Practice trading stocks and crypto with a virtual $100,000 account using real-time prices. Track P&L, orders and climb the leaderboard — risk-free.",
  alternates: { canonical: "/trade" },
};

const TradePage = async () => {
  const [snapshot, leaderboard] = await Promise.all([getPortfolio(), getLeaderboard()]);

  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-6 sm:px-6 lg:px-8 pb-20">
      <div className="max-w-[1400px] mx-auto">
        <TradeDashboard initialSnapshot={snapshot} initialLeaderboard={leaderboard} />
      </div>
    </div>
  );
};

export default TradePage;
