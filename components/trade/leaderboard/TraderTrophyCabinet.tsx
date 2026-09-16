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

interface TraderTrophyCabinetProps {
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
    border: "border-amber-500/30 hover:border-amber-500/50",
    bg: "bg-amber-500/5 hover:bg-amber-500/10",
    text: "text-amber-500 dark:text-amber-400",
    iconBg: "bg-amber-500/15 text-amber-500 dark:text-amber-400",
    tagBg: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/25",
  },
  epic: {
    border: "border-purple-500/30 hover:border-purple-500/50",
    bg: "bg-purple-500/5 hover:bg-purple-500/10",
    text: "text-purple-500 dark:text-purple-400",
    iconBg: "bg-purple-500/15 text-purple-500 dark:text-purple-400",
    tagBg: "bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/25",
  },
  rare: {
    border: "border-cyan-500/30 hover:border-cyan-500/50",
    bg: "bg-cyan-500/5 hover:bg-cyan-500/10",
    text: "text-cyan-500 dark:text-cyan-400",
    iconBg: "bg-cyan-500/15 text-cyan-500 dark:text-cyan-400",
    tagBg: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25",
  },
  common: {
    border: "border-hairline hover:border-hairline-strong",
    bg: "bg-surface-2/40 hover:bg-surface-2/70",
    text: "text-zinc-600 dark:text-zinc-300",
    iconBg: "bg-surface-3 text-zinc-500",
    tagBg: "bg-surface-3 text-zinc-500 border border-hairline",
  },
};

export default function TraderTrophyCabinet({ badges }: TraderTrophyCabinetProps) {
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <div className="rounded-3xl border border-hairline/80 bg-surface-1/75 backdrop-blur-xl p-4 sm:p-5 shadow-xs h-full flex flex-col justify-between">
      {/* Header */}
      <div className="border-b border-hairline/70 pb-3 mb-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-medium">
            Desk Milestones
          </span>
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-2 border border-hairline text-[10px] sm:text-[11px] font-mono shrink-0">
            <span className="text-amber-500 dark:text-amber-400 font-bold">{unlockedCount}</span>
            <span className="text-zinc-400">/</span>
            <span className="text-zinc-500">{badges.length} Unlocked</span>
          </div>
        </div>
        <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-1.5 mt-1 min-w-0">
          <Trophy className="h-4 w-4 text-amber-500 shrink-0" />
          <span>Achievements & Medals</span>
        </h3>
      </div>

      {/* Badges List (Full width stacked layout prevents title clipping) */}
      <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1 custom-scrollbar">
        {badges.map((b) => {
          const Icon = ICON_MAP[b.icon] || Trophy;
          const theme = RARITY_THEMES[b.rarity] || RARITY_THEMES.common;

          return (
            <div
              key={b.id}
              className={`p-2.5 rounded-xl border transition-all duration-200 flex items-center gap-3 ${
                b.unlocked
                  ? `${theme.border} ${theme.bg}`
                  : "border-hairline/50 bg-surface-2/25 opacity-60 hover:opacity-80"
              }`}
            >
              {/* Badge Icon Squircle */}
              <div
                className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center transition-colors ${
                  b.unlocked ? theme.iconBg : "bg-surface-3 text-zinc-500"
                }`}
              >
                {b.unlocked ? (
                  <Icon className="h-4.5 w-4.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-zinc-400" />
                )}
              </div>

              {/* Badge Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`text-xs font-semibold truncate ${b.unlocked ? "text-foreground" : "text-zinc-500"}`}>
                    {b.name}
                  </span>
                  <span className={`text-[9px] uppercase font-mono font-medium px-1.5 py-0.2 rounded-full shrink-0 ${theme.tagBg}`}>
                    {b.rarity}
                  </span>
                </div>

                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 line-clamp-1 leading-snug">
                  {b.description}
                </p>

                {/* Progress / Status */}
                {b.progress && (
                  <div className="mt-1 flex items-center gap-1 text-[10px] font-mono">
                    {b.unlocked ? (
                      <span className="text-emerald-500 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {b.progress}
                      </span>
                    ) : (
                      <span className="text-zinc-400 dark:text-zinc-500">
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

      {/* Footer / Rarity Legend */}
      <div className="mt-3.5 pt-2.5 border-t border-hairline/70 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-400 dark:text-zinc-500">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Legendary
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-purple-500" /> Epic
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" /> Rare
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" /> Common
        </span>
      </div>
    </div>
  );
}
