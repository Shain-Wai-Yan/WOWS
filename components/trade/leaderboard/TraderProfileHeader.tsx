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

interface TraderProfileHeaderProps {
  profile: TraderProfileData;
  onOpenComparison: () => void;
  onOpenShareCard: () => void;
}

export default function TraderProfileHeader({
  profile,
  onOpenComparison,
  onOpenShareCard,
}: TraderProfileHeaderProps) {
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

  const activeThemeMeta = THEME_COLOR_MAP[activeTheme] || THEME_COLOR_MAP.amber;

  const renderRankEmblem = () => {
    return (
      <TraderInsigniaIcon
        id={activeInsignia}
        size={rank <= 3 ? 36 : 30}
        aura={activeTheme}
      />
    );
  };

  return (
    <div className="relative mb-6">
      {/* ── Polished Neumorphic Hero Card with Dynamic Theme Aura ── */}
      <div className="neu-card relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-7 shadow-sm transition-all">
        
        {/* Dynamic Theme Color Top Accent Bar */}
        <div
          className="absolute top-0 left-0 right-0 h-1 opacity-80"
          style={{
            background: `linear-gradient(90deg, transparent 5%, ${activeThemeMeta.color} 50%, transparent 95%)`,
          }}
        />

        {/* Ambient Color Glow Orbs */}
        <div
          className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full opacity-15 blur-3xl transition-all duration-700"
          style={{ backgroundColor: activeThemeMeta.color }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 -left-20 h-64 w-64 rounded-full opacity-10 blur-3xl transition-all duration-700"
          style={{ backgroundColor: activeThemeMeta.color }}
          aria-hidden="true"
        />

        {/* ── Top Navigation & Actions Bar ── */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center gap-2">
            <Link
              href="/trade/leaderboard"
              onClick={() => {
                try {
                  telemetryAudio.playBlip(700);
                } catch {}
              }}
              className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/80 hover:border-amber-500/40 text-[11px] font-mono uppercase tracking-wider text-text-muted hover:text-amber-500 transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
              <span>Leaderboard</span>
            </Link>
            <span className="text-text-muted/40 font-mono">/</span>
            <Link
              href="/trade"
              className="text-[11px] font-mono uppercase tracking-wider text-text-muted hover:text-text-primary px-1 transition-colors"
            >
              Trading Desk
            </Link>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            {/* Audio Toggle */}
            <button
              type="button"
              onClick={handleToggleAudio}
              className="h-8 w-8 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 hover:border-amber-500/40 text-text-muted hover:text-amber-500 flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-xs"
              title={isAudioMuted ? "Enable telemetry audio" : "Mute telemetry audio"}
            >
              {isAudioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>

            {/* Clone Tickers */}
            {(profile.snapshot.valuation?.positions.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={handleCloneHoldings}
                className="h-8 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 hover:border-amber-500/40 text-[11px] font-mono text-text-secondary hover:text-text-primary flex items-center gap-1.5 px-3 transition-all whitespace-nowrap cursor-pointer shadow-xs"
              >
                {copiedHoldings ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 text-text-muted" />}
                <span>{copiedHoldings ? "Copied" : "Clone Tickers"}</span>
              </button>
            )}

            {/* Duel / Comparison (for other traders) */}
            {!isCurrentUser && (
              <button
                type="button"
                onClick={() => {
                  try {
                    telemetryAudio.playChime();
                  } catch {}
                  onOpenComparison();
                }}
                className="h-8 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 text-[11px] font-mono font-bold text-amber-500 flex items-center gap-1.5 px-3 transition-all whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Swords className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>Duel Desk</span>
              </button>
            )}

            {/* Customize (for current user) */}
            {isCurrentUser && (
              <button
                type="button"
                onClick={() => {
                  try {
                    telemetryAudio.playChime();
                  } catch {}
                  setCustomizationModalOpen(true);
                }}
                className="h-8 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/15 text-[11px] font-mono font-bold text-purple-400 flex items-center gap-1.5 px-3 transition-all whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Palette className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                <span>Customize Desk</span>
              </button>
            )}

            {/* Shareable Trader Card */}
            <button
              type="button"
              onClick={() => {
                try {
                  telemetryAudio.playBlip(1100);
                } catch {}
                onOpenShareCard();
              }}
              className="h-8 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 font-bold text-[11px] font-mono shadow-sm flex items-center gap-1.5 px-3.5 transition-all whitespace-nowrap cursor-pointer active:scale-[0.98]"
            >
              <IdCard className="h-3.5 w-3.5 shrink-0" />
              <span>Trader Card</span>
            </button>
          </div>
        </div>

        {/* ── Main Profile Identity Area ── */}
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
          {/* Left: Avatar & Identity Details */}
          <div className="flex items-start sm:items-center gap-4 sm:gap-6 min-w-0">
            {/* Neumorphic Insignia Avatar Frame */}
            <div className="relative shrink-0">
              <div
                className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl sm:rounded-3xl p-[2px] transition-transform hover:scale-[1.02] duration-300"
                style={{
                  background: `linear-gradient(135deg, ${activeThemeMeta.color}, ${activeThemeMeta.color}25)`,
                  boxShadow: `0 8px 28px -4px ${activeThemeMeta.glow}`,
                }}
              >
                <div className="h-full w-full rounded-[14px] sm:rounded-[22px] bg-[var(--neu-surface)] border border-[var(--neu-rim)] flex flex-col items-center justify-center relative overflow-hidden">
                  <div className="relative z-10 flex flex-col items-center">
                    {renderRankEmblem()}
                    <span className="font-mono text-[10px] sm:text-xs font-bold tracking-widest text-text-primary mt-1">
                      #{rank}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Identity Details */}
            <div className="min-w-0 flex-1">
              {/* Name & YOU badge */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-1">
                <h1 className="text-xl sm:text-3xl lg:text-4xl font-black tracking-tight text-text-primary truncate">
                  {name}
                </h1>
                {isCurrentUser && (
                  <span className="rounded px-2 py-0.5 text-[9px] font-black bg-amber-500 text-stone-950 tracking-wider shrink-0 shadow-xs">
                    YOU
                  </span>
                )}
              </div>

              {/* Bio / Desk Motto */}
              {activeBio ? (
                <p className="text-xs sm:text-sm text-text-muted italic mb-2.5 line-clamp-2">
                  &ldquo;{activeBio}&rdquo;
                </p>
              ) : null}

              {/* Trust Badges */}
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-[10px] font-mono font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  Verified Desk
                </span>
                <span className="px-2.5 py-0.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-500 text-[10px] font-mono font-semibold uppercase tracking-wider whitespace-nowrap">
                  {tier.name}
                </span>
              </div>

              {/* TRD-ID & Tactical Indicators */}
              <div className="flex flex-wrap items-center gap-2">
                <CopyTraderIdButton
                  traderId={profile.publicId}
                  variant="minimal"
                  className="border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 hover:border-amber-500/40 text-xs px-2 py-1 rounded-lg"
                />

                {winStreak >= 2 ? (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-orange-500/30 bg-orange-500/10 text-orange-500 text-[11px] font-mono font-bold whitespace-nowrap shrink-0">
                    <Flame className="h-3 w-3 shrink-0" />
                    <span>{winStreak}W Streak</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/60 text-text-muted text-[11px] font-mono whitespace-nowrap shrink-0">
                    <Activity className="h-3 w-3 shrink-0" />
                    <span>Active Desk</span>
                  </div>
                )}

                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-[11px] font-mono font-bold whitespace-nowrap shrink-0">
                  <Zap className="h-3 w-3 shrink-0" />
                  <span>IDX {rating}</span>
                </div>

                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-400 text-[11px] font-mono font-bold whitespace-nowrap shrink-0 max-w-[180px]">
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">{gamified.playstyle.title}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Gamification Progression Widget */}
          <div className="flex flex-col shrink-0 lg:min-w-[240px] rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/50 p-4 shadow-xs">
            <div className="flex items-end justify-between mb-2">
              <div className="flex flex-col">
                <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted mb-0.5">
                  Trader Rank Level
                </span>
                <span className="text-2xl font-black font-mono tracking-tight text-text-primary leading-none">
                  Lvl {level}
                </span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-xs font-mono font-bold text-amber-500">
                  {xpCurrentLevel.toLocaleString()}{" "}
                  <span className="text-text-muted font-normal">/ {xpNextLevel.toLocaleString()} XP</span>
                </span>
              </div>
            </div>

            {/* Glowing Golden XP Bar */}
            <div className="h-2 w-full rounded-full bg-[var(--neu-surface)] border border-[var(--neu-rim)] overflow-hidden relative">
              <div
                className="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-1000 ease-out shadow-[0_0_12px_rgba(245,158,11,0.6)]"
                style={{ width: `${Math.min(100, Math.max(0, xpProgressPercent))}%` }}
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono text-text-muted">
              {profile.joinedDate ? (
                <span>
                  Desk est. {new Date(profile.joinedDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                </span>
              ) : (
                <span />
              )}
              <span className="font-semibold text-amber-500/90">{xpProgressPercent}% completed</span>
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
