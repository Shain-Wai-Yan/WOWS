"use client";

import React, { useState } from "react";
import type { TraderProfileData, PublicTraderAggregates } from "@/lib/paper-trading/types";
import TraderBattlestationHeader from "./TraderBattlestationHeader";
import TraderTacticalTelemetryGrid from "./TraderTacticalTelemetryGrid";
import TraderInteractiveTerminalChart from "./TraderInteractiveTerminalChart";
import TraderPlaystyleRadar from "./TraderPlaystyleRadar";
import TraderTrophyCabinet from "./TraderTrophyCabinet";
import TraderDeploymentsAndCombatLog from "./TraderDeploymentsAndCombatLog";
import HeadToHeadDuelModal from "./HeadToHeadDuelModal";
import ShareableCombatCardModal from "./ShareableCombatCardModal";

interface TraderProfileTerminalViewProps {
  profile: TraderProfileData;
  viewerComparison: { equity: number; totalReturnPercent: number; aggregates: PublicTraderAggregates } | null;
  viewerAuthenticated: boolean;
}

export default function TraderProfileTerminalView({
  profile,
  viewerComparison,
  viewerAuthenticated,
}: TraderProfileTerminalViewProps) {
  const [duelModalOpen, setDuelModalOpen] = useState(false);
  const [shareCardModalOpen, setShareCardModalOpen] = useState(false);

  return (
    <div className="w-full max-w-7xl mx-auto">
      {/* 1. Cyber Identity Battlestation Header */}
      <TraderBattlestationHeader
        profile={profile}
        onOpenDuel={() => setDuelModalOpen(true)}
        onOpenShareCard={() => setShareCardModalOpen(true)}
      />

      {/* 2. Tactical Telemetry Metrics Grid */}
      <TraderTacticalTelemetryGrid profile={profile} />

      {/* 3. Main Operational Layout (Charts + Trade Journal + Strategy Matrix + Achievements) */}
      <div className="flex flex-col gap-4 sm:gap-6">
        {/* Top Row: Chart & Strategy Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="lg:col-span-8 flex flex-col">
            <TraderInteractiveTerminalChart
              points={profile.snapshot.equityCurve ?? []}
              startingCash={profile.startingCash}
            />
          </div>
          <div className="lg:col-span-4 flex flex-col">
            <TraderPlaystyleRadar
              attributes={profile.gamified.playstyle.attributes}
              title={profile.gamified.playstyle.title}
              description={profile.gamified.playstyle.description}
            />
          </div>
        </div>

        {/* Bottom Row: Logs & Trophies */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="order-2 lg:order-1 lg:col-span-8 flex flex-col">
            <TraderDeploymentsAndCombatLog
              snapshot={profile.snapshot}
              traderName={profile.name}
              traderId={profile.publicId}
            />
          </div>
          <div className="order-1 lg:order-2 lg:col-span-4 flex flex-col">
            <TraderTrophyCabinet badges={profile.gamified.badges} />
          </div>
        </div>
      </div>

      {/* Modals */}
      <HeadToHeadDuelModal
        open={duelModalOpen}
        onOpenChange={setDuelModalOpen}
        targetProfile={profile}
        viewerComparison={viewerComparison}
        viewerAuthenticated={viewerAuthenticated}
      />

      <ShareableCombatCardModal
        open={shareCardModalOpen}
        onOpenChange={setShareCardModalOpen}
        profile={profile}
      />
    </div>
  );
}
