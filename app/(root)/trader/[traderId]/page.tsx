import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getPortfolio } from "@/lib/actions/paperTrading.actions";
import { getSessionUserId } from "@/lib/better-auth/session";
import { buildMetadata } from "@/lib/seo";
import TraderProfileTerminalView from "@/components/trade/leaderboard/TraderProfileTerminalView";
import { fmtPct } from "@/components/trade/format";
import { comparisonFromSnapshot, getPublicTraderProfile } from "@/lib/trader-profile/data";

export const dynamic = "force-dynamic";

interface LeaderboardTraderPageProps {
  params: Promise<{ traderId: string }>;
}

export async function generateMetadata({
  params,
}: LeaderboardTraderPageProps): Promise<Metadata> {
  const { traderId } = await params;
  const profile = await getPublicTraderProfile(traderId, null);

  if (!profile) {
    return buildMetadata({
      title: "Competitor Not Found",
      description: "This trader profile does not exist or has been removed.",
      path: `/trader/${traderId}`,
      noindex: true,
    });
  }

  const returnStr = fmtPct(profile.totalReturnPercent);

  return buildMetadata({
    title: `${profile.name} (Rank #${profile.rank}) • ${profile.gamified.tier.name} | WOWS Arena`,
    description: `Inspect ${profile.name}'s aggregate simulated record: ${returnStr} all-time return and Level ${profile.gamified.level} in the WOWS Trading Arena.`,
    path: `/trader/${profile.publicId}`,
    noindex: false,
  });
}

export default async function LeaderboardTraderPage({
  params,
}: LeaderboardTraderPageProps) {
  const { traderId } = await params;

  const viewerUserId = await getSessionUserId();
  const profile = await getPublicTraderProfile(traderId, viewerUserId);

  if (!profile) {
    notFound();
  }
  if (traderId !== profile.publicId) permanentRedirect(`/trader/${profile.publicId}`);

  let viewerComparison = null;
  if (viewerUserId) {
    try {
      viewerComparison = comparisonFromSnapshot(await getPortfolio());
    } catch {
      viewerComparison = null;
    }
  }

  return (
    <div className="page-shell pb-16">
      <TraderProfileTerminalView
        profile={profile}
        viewerComparison={viewerComparison}
        viewerAuthenticated={!!viewerUserId}
      />
    </div>
  );
}
