"use client";

import React from "react";
import {
  TrendingUp,
  TrendingDown,
  Target,
  ShieldAlert,
  DollarSign,
  Scale,
  Award,
} from "lucide-react";
import type { TraderProfileData } from "@/lib/paper-trading/types";
import { fmtUSD, fmtPct, pnlColor } from "@/components/trade/format";

interface TraderTacticalTelemetryGridProps {
  profile: TraderProfileData;
}

export default function TraderTacticalTelemetryGrid({
  profile,
}: TraderTacticalTelemetryGridProps) {
  const { equity, startingCash, totalReturnPercent, aggregates } = profile;

  const totalPnl = equity - startingCash;
  const closedCount = aggregates.qualifiedTradeCount;
  const winRate = aggregates.winRate;
  const profitFactor = aggregates.profitFactor;
  const maxDdPct = aggregates.maxDrawdownPercent;

  const pnlTone = pnlColor(totalReturnPercent);

  // Profit factor label
  const getPfRating = (pf: number | null) => {
    if (pf === null) return { label: "Elite Tier", color: "text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" };
    if (pf >= 2.5) return { label: "Elite Tier", color: "text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" };
    if (pf >= 1.5) return { label: "High Edge", color: "text-cyan-500 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20" };
    if (pf >= 1.0) return { label: "Profitable", color: "text-amber-500 dark:text-amber-400 bg-amber-500/10 border-amber-500/20" };
    return { label: "Drawdown Risk", color: "text-rose-500 dark:text-rose-400 bg-rose-500/10 border-rose-500/20" };
  };

  // Drawdown risk badge
  const getDdRating = (dd: number) => {
    if (dd < 5.0) return { label: "Fortress (<5%)", color: "text-emerald-500 dark:text-emerald-400" };
    if (dd < 10.0) return { label: "Disciplined (<10%)", color: "text-cyan-500 dark:text-cyan-400" };
    if (dd < 20.0) return { label: "Moderate", color: "text-amber-500 dark:text-amber-400" };
    return { label: "High Volatility", color: "text-rose-500 dark:text-rose-400" };
  };

  const pfBadge = getPfRating(profitFactor ?? null);
  const ddBadge = getDdRating(maxDdPct ?? 0);

  return (
    <div className="w-full mb-6 sm:mb-8">
      {/* Hyper-Polished Segmented Telemetry Ribbon */}
      <div className="rounded-none bg-gradient-to-b from-surface-1/50 to-surface-1/20 backdrop-blur-3xl border border-hairline/80 shadow-xl overflow-hidden p-2 sm:p-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {/* 1. Account Equity */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-center px-4 py-2.5 sm:py-3 rounded-[1rem] bg-surface-2/20 hover:bg-surface-2/60 transition-colors border border-transparent hover:border-hairline/50">
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-mono uppercase tracking-wider mb-0 sm:mb-1.5 shrink-0">
              <DollarSign className="h-3.5 w-3.5 text-amber-500" />
              <span>Account Equity</span>
            </div>
            <div className="flex flex-col items-end sm:items-start min-w-0">
              <div className="text-sm sm:text-2xl font-bold tracking-tight text-foreground font-sans truncate">
                {fmtUSD(equity)}
              </div>
              <div className="mt-0 sm:mt-1 flex items-center gap-1.5 text-[9px] sm:text-[11px] font-mono">
                <span className={`${pnlTone} font-medium`}>
                  {totalPnl >= 0 ? `+${fmtUSD(totalPnl)}` : fmtUSD(totalPnl)}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Total Return */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-center px-4 py-2.5 sm:py-3 rounded-[1rem] bg-surface-2/20 hover:bg-surface-2/60 transition-colors border border-transparent hover:border-hairline/50">
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-mono uppercase tracking-wider mb-0 sm:mb-1.5 shrink-0">
              {totalReturnPercent >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
              )}
              <span>Total Return</span>
            </div>
            <div className="flex flex-col items-end sm:items-start min-w-0">
              <div className={`text-sm sm:text-2xl font-bold tracking-tight font-sans truncate ${pnlTone}`}>
                {fmtPct(totalReturnPercent)}
              </div>
              <div className="mt-0 sm:mt-1 text-[9px] sm:text-[11px] font-mono text-zinc-500 flex items-center gap-1 truncate">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${totalReturnPercent >= 0 ? "bg-emerald-500 shadow-[0_0_8px_#10b981]" : "bg-rose-500 shadow-[0_0_8px_#f43f5e]"}`} />
                <span>{totalReturnPercent >= 0 ? "Profitable" : "Under Water"}</span>
              </div>
            </div>
          </div>

          {/* 3. Win Rate */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-center px-4 py-2.5 sm:py-3 rounded-[1rem] bg-surface-2/20 hover:bg-surface-2/60 transition-colors border border-transparent hover:border-hairline/50">
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-mono uppercase tracking-wider mb-0 sm:mb-1.5 shrink-0">
              <Target className="h-3.5 w-3.5 text-cyan-500" />
              <span>Win Rate</span>
            </div>
            <div className="flex flex-col items-end sm:items-start min-w-0">
              <div className="text-sm sm:text-2xl font-bold tracking-tight text-foreground font-sans truncate">
                {winRate == null ? "—" : `${winRate.toFixed(1)}%`}
              </div>
              <div className="mt-0 sm:mt-1 text-[9px] sm:text-[11px] font-mono text-zinc-500 truncate">
                {closedCount < 5 ? "Initial phase" : `${closedCount} trades`}
              </div>
            </div>
          </div>

          {/* 4. Profit Factor */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-center px-4 py-2.5 sm:py-3 rounded-[1rem] bg-surface-2/20 hover:bg-surface-2/60 transition-colors border border-transparent hover:border-hairline/50">
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-mono uppercase tracking-wider mb-0 sm:mb-1.5 shrink-0">
              <Scale className="h-3.5 w-3.5 text-indigo-500" />
              <span>Profit Factor</span>
            </div>
            <div className="flex flex-col items-end sm:items-start min-w-0">
              <div className="text-sm sm:text-2xl font-bold tracking-tight text-foreground font-sans truncate">
                {profitFactor != null ? profitFactor.toFixed(2) : "—"}
              </div>
              <div className="mt-0.5 sm:mt-1 flex items-center">
                <span className={`text-[8px] sm:text-[10px] font-mono font-medium px-1.5 sm:px-2 py-0.5 rounded-full bg-surface-3/50 ${pfBadge.color.split(" ")[0]}`}>
                  {pfBadge.label}
                </span>
              </div>
            </div>
          </div>

          {/* 5. Max Drawdown */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-center px-4 py-2.5 sm:py-3 rounded-[1rem] bg-surface-2/20 hover:bg-surface-2/60 transition-colors border border-transparent hover:border-hairline/50">
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-mono uppercase tracking-wider mb-0 sm:mb-1.5 shrink-0">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
              <span>Max DD</span>
            </div>
            <div className="flex flex-col items-end sm:items-start min-w-0">
              <div className="text-sm sm:text-2xl font-bold tracking-tight text-foreground font-sans truncate">
                {maxDdPct == null ? "—" : maxDdPct > 0 ? `-${maxDdPct.toFixed(2)}%` : "0.00%"}
              </div>
              <div className="mt-0 sm:mt-1 flex items-center gap-1.5 text-[9px] sm:text-[11px] font-mono truncate">
                <span className={`font-medium ${ddBadge.color}`}>{ddBadge.label}</span>
              </div>
            </div>
          </div>

          {/* 6. Diversity */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-center px-4 py-2.5 sm:py-3 rounded-[1rem] bg-surface-2/20 hover:bg-surface-2/60 transition-colors border border-transparent hover:border-hairline/50">
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-mono uppercase tracking-wider mb-0 sm:mb-1.5 shrink-0">
              <Award className="h-3.5 w-3.5 text-emerald-500" />
              <span>Diversity</span>
            </div>
            <div className="flex flex-col items-end sm:items-start min-w-0">
              <div className="text-sm sm:text-2xl font-bold tracking-tight text-foreground font-sans truncate">
                {aggregates.allocationDiversity == null ? "—" : `${aggregates.allocationDiversity}/100`}
              </div>
              <div className="mt-0 sm:mt-1 text-[9px] sm:text-[11px] font-mono text-zinc-500 truncate">
                Allocation breadth
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
