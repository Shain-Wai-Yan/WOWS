"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Flame,
  Swords,
  Volume2,
  VolumeX,
  Copy,
  Check,
  ChevronLeft,
  ShieldCheck,
  Zap,
  Activity,
  IdCard,
  Palette,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TraderProfileData, TraderInsigniaId, TraderThemeColor } from "@/lib/paper-trading/types";
import { telemetryAudio } from "./telemetryAudio";
import CopyTraderIdButton from "./CopyTraderIdButton";
import { TraderInsigniaIcon, THEME_COLOR_MAP } from "@/components/customization/TraderInsignias";
import TraderCustomizationModal from "@/components/customization/TraderCustomizationModal";

interface TraderBattlestationHeaderProps {
  profile: TraderProfileData;
  onOpenDuel: () => void;
  onOpenShareCard: () => void;
}

export default function TraderBattlestationHeader({
  profile,
  onOpenDuel,
  onOpenShareCard,
}: TraderBattlestationHeaderProps) {
  const { name, rank, gamified, isCurrentUser } = profile;
  const { tier, level, xpCurrentLevel, xpNextLevel, xpProgressPercent, winStreak, performanceRating } = gamified;
  const rating = performanceRating;

  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [customizationModalOpen, setCustomizationModalOpen] = useState(false);
  const [copiedHoldings, setCopiedHoldings] = useState(false);
  const [activeInsignia, setActiveInsignia] = useState<TraderInsigniaId>(
    profile.customInsignia || (rank === 1 ? "golden-crown" : rank === 2 ? "cyber-bull" : "shadow-falcon")
  );
  const [activeTheme, setActiveTheme] = useState<TraderThemeColor>(
    profile.customThemeColor || (rank === 1 ? "amber" : rank === 2 ? "cyan" : "emerald")
  );
  const [activeBio, setActiveBio] = useState<string>(profile.customBio || "");

  useEffect(() => {
    setIsAudioMuted(telemetryAudio.getMuted());
  }, []);

  const handleToggleAudio = () => {
    const muted = telemetryAudio.toggleMute();
    setIsAudioMuted(muted);
  };

  const handleCloneHoldings = async () => {
    const symbols = profile.snapshot.valuation?.positions.map((position) => position.symbol) ?? [];
    if (!symbols.length) return;
    try {
      await navigator.clipboard.writeText(symbols.join(", "));
      setCopiedHoldings(true);
      window.setTimeout(() => setCopiedHoldings(false), 2000);
    } catch {
      setCopiedHoldings(false);
    }
  };

  const activeThemeMeta = THEME_COLOR_MAP[activeTheme];

  const renderRankEmblem = () => {
    return (
      <TraderInsigniaIcon
        id={activeInsignia}
        size={rank <= 3 ? 34 : 28}
        aura={activeTheme}
      />
    );
  };

  return (
    <div className="relative mb-6">
      {/* Hyper-Polished Identity Card - Exact Square Edges */}
      <div className="relative overflow-hidden rounded-none bg-gradient-to-b from-surface-1/60 to-surface-1/30 backdrop-blur-3xl border border-hairline/80 shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
        
        {/* Dynamic Aura Edge Highlights */}
        <div 
          className="absolute top-0 left-0 right-0 h-1 opacity-60"
          style={{ background: `linear-gradient(90deg, transparent, ${activeThemeMeta.color}, transparent)` }}
        />

        {/* Theme Accent Circles (Sharp, No Blur) */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-20 transition-all duration-700"
          style={{ backgroundColor: activeThemeMeta.color }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full opacity-15 transition-all duration-700"
          style={{ backgroundColor: activeThemeMeta.color }}
          aria-hidden="true"
        />

        <div className="p-5 sm:p-7">
          {/* Top Navbar Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2">
              <Link
                href="/trade"
                onClick={() => telemetryAudio.playBlip(700)}
                className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-2/40 hover:bg-surface-2/80 transition-colors text-[11px] font-mono uppercase tracking-wider text-zinc-400 hover:text-amber-500"
              >
                <ChevronLeft className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
                <span>Trading Desk</span>
              </Link>
              <span className="text-zinc-600 dark:text-zinc-500">/</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 font-medium px-1">
                Leaderboard
              </span>
            </div>

            {/* Apple-grade Action Pills */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleToggleAudio}
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-surface-2/50 hover:bg-surface-2/90 border border-hairline/50 text-zinc-400 hover:text-amber-500 transition-all shrink-0"
                title={isAudioMuted ? "Enable telemetry audio" : "Mute telemetry audio"}
              >
                {isAudioMuted ? <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
              </Button>

              {(profile.snapshot.valuation?.positions.length ?? 0) > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCloneHoldings}
                  className="h-7 sm:h-8 rounded-full bg-surface-2/50 hover:bg-surface-2/90 border border-hairline/50 text-[10px] sm:text-[11px] font-mono text-zinc-300 gap-1.5 px-3 sm:px-4 transition-all whitespace-nowrap"
                >
                  {copiedHoldings ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedHoldings ? "Copied" : "Clone Tickers"}</span>
                </Button>
              )}

              {!isCurrentUser && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    telemetryAudio.playChime();
                    onOpenDuel();
                  }}
                  className="h-7 sm:h-8 rounded-full bg-surface-2/50 hover:bg-surface-2/90 border border-hairline/50 text-[10px] sm:text-[11px] font-medium text-zinc-300 gap-1.5 px-3 sm:px-4 transition-all whitespace-nowrap"
                >
                  <Swords className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>Duel</span>
                </Button>
              )}

              {isCurrentUser && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    telemetryAudio.playChime();
                    setCustomizationModalOpen(true);
                  }}
                  className="h-7 sm:h-8 rounded-full bg-surface-2/50 hover:bg-surface-2/90 border border-hairline/50 text-[10px] sm:text-[11px] font-medium text-zinc-300 gap-1.5 px-3 sm:px-4 transition-all whitespace-nowrap"
                >
                  <Palette className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                  <span>Customize</span>
                </Button>
              )}

              <Button
                size="sm"
                onClick={() => {
                  telemetryAudio.playBlip(1100);
                  onOpenShareCard();
                }}
                className="h-7 sm:h-8 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[10px] sm:text-[11px] shadow-[0_0_15px_rgba(245,158,11,0.3)] gap-1.5 px-3 sm:px-4 transition-all whitespace-nowrap"
              >
                <IdCard className="h-3.5 w-3.5 shrink-0" />
                <span>Trader Card</span>
              </Button>
            </div>
          </div>

          {/* Main Identity Area */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            {/* Left: Avatar & Info */}
            <div className="flex items-center gap-5 sm:gap-7 min-w-0">
              {/* Sleek Glowing Squircle Avatar */}
              <div className="relative shrink-0">
                <div
                  className="h-20 w-20 sm:h-24 sm:w-24 rounded-[1.75rem] p-[2px] transition-transform hover:scale-[1.02] duration-500"
                  style={{
                    background: `linear-gradient(135deg, ${activeThemeMeta.color}80, ${activeThemeMeta.color}10)`,
                    boxShadow: `0 8px 32px -4px ${activeThemeMeta.glow}`,
                  }}
                >
                  <div className="h-full w-full rounded-[1.6rem] bg-zinc-950 flex flex-col items-center justify-center relative overflow-hidden">
                    <div className="relative z-10 flex flex-col items-center">
                      {renderRankEmblem()}
                      <span className="font-mono text-[11px] sm:text-xs font-bold tracking-widest text-zinc-200 mt-1.5">
                        #{rank}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Identity Details */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-1">
                  <h1 className="text-xl sm:text-4xl font-bold tracking-tight text-foreground font-sans truncate max-w-[200px] sm:max-w-none">
                    {name}
                  </h1>
                  {isCurrentUser && (
                    <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-500 shrink-0">
                      YOU
                    </span>
                  )}
                </div>

                {activeBio ? (
                  <p className="text-[11px] sm:text-[13px] text-zinc-400 font-sans italic mb-3 line-clamp-2">
                    &ldquo;{activeBio}&rdquo;
                  </p>
                ) : null}

                <div className="flex items-center gap-1.5 sm:gap-2 mb-3">
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 dark:text-emerald-400 text-[9px] sm:text-[10px] font-mono font-medium inline-flex items-center gap-1 whitespace-nowrap">
                    <ShieldCheck className="h-2.5 sm:h-3 w-2.5 sm:w-3 shrink-0" />
                    Verified Desk
                  </span>
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-surface-2/60 border border-hairline/60 text-zinc-400 text-[9px] sm:text-[10px] font-mono uppercase tracking-wider whitespace-nowrap">
                    {tier.name}
                  </span>
                </div>

                {/* Sleek Pill Bar for Stats */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2">
                  <div className="shrink-0 max-w-max">
                    <CopyTraderIdButton traderId={profile.publicId} />
                  </div>
                  
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                    {winStreak >= 2 ? (
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-500 text-[10px] font-mono font-medium whitespace-nowrap shrink-0">
                        <Flame className="h-3 w-3 shrink-0" />
                        <span>{winStreak}W Streak</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-2/40 border border-hairline/50 text-zinc-500 text-[10px] font-mono whitespace-nowrap shrink-0">
                        <Activity className="h-3 w-3 shrink-0" />
                        <span>Active</span>
                      </div>
                    )}

                    <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-500 text-[10px] font-mono font-medium whitespace-nowrap shrink-0">
                      <Zap className="h-3 w-3 shrink-0" />
                      <span>IDX {rating}</span>
                    </div>

                    <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[10px] font-mono font-medium whitespace-nowrap shrink-0 max-w-[160px]">
                      <Sparkles className="h-3 w-3 shrink-0" />
                      <span className="truncate">{gamified.playstyle.title}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Progression Widget */}
            <div className="flex flex-col shrink-0 lg:min-w-[220px] bg-surface-2/30 rounded-2xl p-4 border border-hairline/40">
              <div className="flex items-end justify-between mb-2">
                <div className="flex flex-col">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-0.5">Level</span>
                  <span className="text-2xl font-bold font-sans tracking-tight text-foreground leading-none">{level}</span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-[11px] font-mono font-semibold text-amber-500">
                    {xpCurrentLevel.toLocaleString()} <span className="text-zinc-500 font-normal">/ {xpNextLevel.toLocaleString()} XP</span>
                  </span>
                </div>
              </div>
              
              <div className="h-1.5 w-full rounded-full bg-surface-3 overflow-hidden relative">
                <div
                  className="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-1000 ease-out shadow-[0_0_10px_rgba(245,158,11,0.8)]"
                  style={{ width: `${Math.min(100, Math.max(0, xpProgressPercent))}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between">
                {profile.joinedDate ? (
                  <span className="text-[9px] font-mono text-zinc-500">
                    Joined {new Date(profile.joinedDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                  </span>
                ) : (
                  <span />
                )}
                <span className="text-[10px] font-mono text-zinc-500 text-right">
                  {xpProgressPercent}% completed
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trader Customization Modal */}
      {isCurrentUser && (
        <TraderCustomizationModal
          open={customizationModalOpen}
          onOpenChange={setCustomizationModalOpen}
          currentInsignia={activeInsignia}
          currentBio={activeBio}
          currentTheme={activeTheme}
          traderName={name}
          traderPublicId={profile.publicId}
          rank={rank}
          onCustomizationSaved={({ customInsignia, customBio, customThemeColor }) => {
            setActiveInsignia(customInsignia);
            setActiveBio(customBio);
            setActiveTheme(customThemeColor);
          }}
        />
      )}
    </div>
  );
}
