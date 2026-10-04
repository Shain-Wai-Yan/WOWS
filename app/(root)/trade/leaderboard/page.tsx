import type { Metadata } from "next";
import { getPublicLeaderboard } from "@/lib/trader-profile/data";
import { getSessionUserId } from "@/lib/better-auth/session";
import TraderLeaderboardView from "@/components/trade/leaderboard/TraderLeaderboardView";

import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Leaderboard & Trader Arena | WOWS Market Terminal",
  description: "Compare aggregate simulated trading performance and lifetime milestones on WOWS Market Terminal.",
  path: "/trade/leaderboard",
});

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const viewerUserId = await getSessionUserId().catch(() => null);
  const leaderboard = await getPublicLeaderboard(viewerUserId);

  return (
    <div className="container max-w-7xl mx-auto px-2 sm:px-6 pb-16">
      <TraderLeaderboardView
        initialLeaderboard={leaderboard}
        isAuthenticated={!!viewerUserId}
      />
    </div>
  );
}
