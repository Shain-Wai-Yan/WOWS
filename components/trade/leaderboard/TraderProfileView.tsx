"use client";

import React, { useState } from "react";
import type { TraderProfileData, PublicTraderAggregates } from "@/lib/paper-trading/types";
import TraderProfileHeader from "./TraderProfileHeader";
import TraderPerformanceMetrics from "./TraderPerformanceMetrics";
import TraderPerformanceChart from "./TraderPerformanceChart";
import TraderStrategyRadar from "./TraderStrategyRadar";
import TraderAchievements from "./TraderAchievements";
import TraderPortfolioActivity from "./TraderPortfolioActivity";
import TraderComparisonModal from "./TraderComparisonModal";
import ShareableTraderCardModal from "./ShareableTraderCardModal";

interface TraderProfileViewProps {
  profile: TraderProfileData;
  viewerComparison: { equity: number; totalReturnPercent: number; aggregates: PublicTraderAggregates } | null;
  viewerAuthenticated: boolean;
}

export default function TraderProfileView({
  profile,
  viewerComparison,
  viewerAuthenticated,
}: TraderProfileViewProps) {
  const [comparisonModalOpen, setComparisonModalOpen] = useState(false);
  const [shareCardModalOpen, setShareCardModalOpen] = useState(false);

  return (
    <div className="w-full max-w-7xl mx-auto">
      {/* Profile identity and actions */}
      <TraderProfileHeader
        profile={profile}
        onOpenComparison={() => setComparisonModalOpen(true)}
        onOpenShareCard={() => setShareCardModalOpen(true)}
      />

      {/* Performance summary */}
      <TraderPerformanceMetrics profile={profile} />

      {/* 3. Main Operational Layout (Charts + Trade Journal + Strategy Matrix + Achievements) */}
      <div className="flex flex-col gap-4 sm:gap-6">
        {/* Top Row: Chart & Strategy Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="lg:col-span-8 flex flex-col">
            <TraderPerformanceChart
              points={profile.snapshot.equityCurve ?? []}
              startingCash={profile.startingCash}
            />
          </div>
          <div className="lg:col-span-4 flex flex-col">
            <TraderStrategyRadar
              attributes={profile.gamified.playstyle.attributes}
              title={profile.gamified.playstyle.title}
              description={profile.gamified.playstyle.description}
            />
          </div>
        </div>

        {/* Bottom Row: Logs & Trophies */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="order-2 lg:order-1 lg:col-span-8 flex flex-col">
            <TraderPortfolioActivity
              snapshot={profile.snapshot}
              traderName={profile.name}
              traderId={profile.publicId}
            />
          </div>
          <div className="order-1 lg:order-2 lg:col-span-4 flex flex-col">
            <TraderAchievements badges={profile.gamified.badges} />
          </div>
        </div>
      </div>

      {/* Modals */}
      <TraderComparisonModal
        open={comparisonModalOpen}
        onOpenChange={setComparisonModalOpen}
        targetProfile={profile}
        viewerComparison={viewerComparison}
        viewerAuthenticated={viewerAuthenticated}
      />

      <ShareableTraderCardModal
        open={shareCardModalOpen}
        onOpenChange={setShareCardModalOpen}
        profile={profile}
      />
    </div>
  );
}
