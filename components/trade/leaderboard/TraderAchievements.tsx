"use client";

import React from "react";
import {
  Crown,
  Target,
  Shield,
  Rocket,
  Swords,
  Flame,
  Gem,
  Zap,
  Lock,
  CheckCircle2,
  Trophy,
} from "lucide-react";
import type { TraderBadge } from "@/lib/paper-trading/types";

interface TraderAchievementsProps {
  badges: TraderBadge[];
}

const ICON_MAP: Record<string, React.ElementType> = {
  Crown,
  Target,
  Shield,
  Rocket,
  Swords,
  Flame,
  Gem,
  Zap,
};

const RARITY_THEMES = {
  legendary: {
    border: "border-amber-500/40 hover:border-amber-500/60",
    bg: "bg-amber-500/8 hover:bg-amber-500/12",
    text: "text-amber-500",
    iconBg: "bg-amber-500/15 text-amber-500 border border-amber-500/30",
    tagBg: "bg-amber-500/15 text-amber-500 border border-amber-500/30",
  },
  epic: {
    border: "border-purple-500/40 hover:border-purple-500/60",
    bg: "bg-purple-500/8 hover:bg-purple-500/12",
    text: "text-purple-400",
    iconBg: "bg-purple-500/15 text-purple-400 border border-purple-500/30",
    tagBg: "bg-purple-500/15 text-purple-400 border border-purple-500/30",
  },
  rare: {
    border: "border-cyan-500/40 hover:border-cyan-500/60",
    bg: "bg-cyan-500/8 hover:bg-cyan-500/12",
    text: "text-cyan-400",
    iconBg: "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30",
    tagBg: "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30",
  },
  common: {
    border: "border-[var(--neu-rim)] hover:border-[var(--neu-rim-dark)]",
    bg: "bg-[var(--neu-surface-raised)]/40 hover:bg-[var(--neu-surface-raised)]/70",
    text: "text-text-secondary",
    iconBg: "bg-[var(--neu-surface)] text-text-muted border border-[var(--neu-rim)]",
    tagBg: "bg-[var(--neu-surface)] text-text-muted border border-[var(--neu-rim)]",
  },
};

export default function TraderAchievements({ badges }: TraderAchievementsProps) {
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-6 shadow-sm h-full flex flex-col justify-between">
      {/* ── Header ── */}
      <div className="border-b border-[var(--neu-rim-dark)]/25 pb-3.5 mb-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-text-muted font-bold">
            Desk Milestones
          </span>
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs font-mono shrink-0">
            <span className="text-amber-500 font-bold">{unlockedCount}</span>
            <span className="text-text-muted">/</span>
            <span className="text-text-muted font-semibold">{badges.length} Unlocked</span>
          </div>
        </div>
        <h3 className="text-sm sm:text-base font-bold text-text-primary flex items-center gap-1.5 mt-1.5 min-w-0">
          <Trophy className="h-4 w-4 text-amber-500 shrink-0" />
          <span>Achievements & Medals</span>
        </h3>
      </div>

      {/* ── Badges List ── */}
      <div className="space-y-2.5 overflow-y-auto max-h-[380px] pr-1 custom-scrollbar">
        {badges.map((b) => {
          const Icon = ICON_MAP[b.icon] || Trophy;
          const theme = RARITY_THEMES[b.rarity] || RARITY_THEMES.common;

          return (
            <div
              key={b.id}
              className={`p-3 rounded-xl border transition-all duration-200 flex items-center gap-3 ${
                b.unlocked
                  ? `${theme.border} ${theme.bg}`
                  : "border-[var(--neu-rim)]/60 bg-[var(--neu-surface-raised)]/20 opacity-60 hover:opacity-80"
              }`}
            >
              {/* Badge Icon Frame */}
              <div
                className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center transition-colors ${
                  b.unlocked ? theme.iconBg : "bg-[var(--neu-surface-raised)] text-text-muted border border-[var(--neu-rim)]"
                }`}
              >
                {b.unlocked ? (
                  <Icon className="h-5 w-5" />
                ) : (
                  <Lock className="h-4 w-4 text-text-muted" />
                )}
              </div>

              {/* Badge Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`text-xs font-bold truncate ${b.unlocked ? "text-text-primary" : "text-text-muted"}`}>
                    {b.name}
                  </span>
                  <span className={`text-[9px] uppercase font-mono font-bold px-2 py-0.2 rounded-md shrink-0 ${theme.tagBg}`}>
                    {b.rarity}
                  </span>
                </div>

                <p className="text-[11px] text-text-muted mt-0.5 line-clamp-1 leading-snug">
                  {b.description}
                </p>

                {/* Progress / Status */}
                {b.progress && (
                  <div className="mt-1 flex items-center gap-1 text-[10px] font-mono">
                    {b.unlocked ? (
                      <span className="text-emerald-500 font-bold flex items-center gap-1">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {b.progress}
                      </span>
                    ) : (
                      <span className="text-text-muted font-medium">
                        {b.progress}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Footer / Rarity Legend ── */}
      <div className="mt-3.5 pt-3 border-t border-[var(--neu-rim-dark)]/25 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-text-muted">
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="h-2 w-2 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.6)]" /> Legendary
        </span>
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="h-2 w-2 rounded-full bg-purple-500 shadow-[0_0_6px_rgba(168,85,247,0.6)]" /> Epic
        </span>
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.6)]" /> Rare
        </span>
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="h-2 w-2 rounded-full bg-stone-400" /> Common
        </span>
      </div>
    </div>
  );
}
