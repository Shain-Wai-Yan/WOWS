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

interface TraderPerformanceMetricsProps {
  profile: TraderProfileData;
}

export default function TraderPerformanceMetrics({
  profile,
}: TraderPerformanceMetricsProps) {
  const { equity, startingCash, totalReturnPercent, aggregates } = profile;

  const totalPnl = equity - startingCash;
  const closedCount = aggregates.qualifiedTradeCount;
  const winRate = aggregates.winRate;
  const profitFactor = aggregates.profitFactor;
  const maxDdPct = aggregates.maxDrawdownPercent;

  const pnlTone = pnlColor(totalReturnPercent);

  // Profit factor label with vibrant border and badge styling
  const getPfRating = (pf: number | null) => {
    if (pf === null || pf >= 2.5) {
      return {
        label: "Elite Tier",
        textColor: "text-emerald-500",
        badgeBg: "border border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
      };
    }
    if (pf >= 1.5) {
      return {
        label: "High Edge",
        textColor: "text-cyan-400",
        badgeBg: "border border-cyan-500/30 bg-cyan-500/10 text-cyan-400",
      };
    }
    if (pf >= 1.0) {
      return {
        label: "Profitable",
        textColor: "text-amber-500",
        badgeBg: "border border-amber-500/30 bg-amber-500/10 text-amber-500",
      };
    }
    return {
      label: "Drawdown Risk",
      textColor: "text-rose-500",
      badgeBg: "border border-rose-500/30 bg-rose-500/10 text-rose-500",
    };
  };

  // Drawdown risk badge
  const getDdRating = (dd: number) => {
    if (dd < 5.0) return { label: "Fortress (<5%)", color: "text-emerald-500" };
    if (dd < 10.0) return { label: "Disciplined (<10%)", color: "text-cyan-400" };
    if (dd < 20.0) return { label: "Moderate", color: "text-amber-500" };
    return { label: "High Volatility", color: "text-rose-500" };
  };

  const pfBadge = getPfRating(profitFactor ?? null);
  const ddBadge = getDdRating(maxDdPct ?? 0);

  return (
    <div className="w-full mb-6 sm:mb-8">
      {/* ── Single Long Cohesive Telemetry Card ── */}
      <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 sm:p-5 shadow-sm overflow-hidden">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--neu-rim-dark)]/25">
          
          {/* 1. Account Equity */}
          <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col justify-between first:pt-0 sm:first:pt-3.5 lg:first:pt-4">
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-bold truncate">
                Account Equity
              </span>
              <div className="h-6 w-6 rounded-lg border border-amber-500/30 bg-amber-500/10 flex items-center justify-center shrink-0">
                <DollarSign className="h-3.5 w-3.5 text-amber-500" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-black font-mono tracking-tight text-text-primary truncate">
                {fmtUSD(equity)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] font-mono">
                <span className={`${pnlTone} font-bold`}>
                  {totalPnl >= 0 ? `+${fmtUSD(totalPnl)}` : fmtUSD(totalPnl)}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Total Return */}
          <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-bold truncate">
                Total Return
              </span>
              <div className={`h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 ${
                totalReturnPercent >= 0
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-500"
              }`}>
                {totalReturnPercent >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
              </div>
            </div>
            <div>
              <div className={`text-base sm:text-xl font-black font-mono tracking-tight truncate ${pnlTone}`}>
                {fmtPct(totalReturnPercent)}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono text-text-muted truncate">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    totalReturnPercent >= 0
                      ? "bg-emerald-500 shadow-[0_0_6px_#10b981]"
                      : "bg-rose-500 shadow-[0_0_6px_#f43f5e]"
                  }`}
                />
                <span className="font-semibold">{totalReturnPercent >= 0 ? "Profitable" : "Drawdown"}</span>
              </div>
            </div>
          </div>

          {/* 3. Win Rate */}
          <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-bold truncate">
                Win Rate
              </span>
              <div className="h-6 w-6 rounded-lg border border-cyan-500/30 bg-cyan-500/10 flex items-center justify-center shrink-0">
                <Target className="h-3.5 w-3.5 text-cyan-400" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-black font-mono tracking-tight text-text-primary truncate">
                {winRate == null ? "—" : `${winRate.toFixed(1)}%`}
              </div>
              <div className="mt-1 text-[11px] font-mono text-text-muted truncate">
                {closedCount < 5 ? "Initial phase" : `${closedCount} trades`}
              </div>
            </div>
          </div>

          {/* 4. Profit Factor */}
          <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-bold truncate">
                Profit Factor
              </span>
              <div className="h-6 w-6 rounded-lg border border-purple-500/30 bg-purple-500/10 flex items-center justify-center shrink-0">
                <Scale className="h-3.5 w-3.5 text-purple-400" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-black font-mono tracking-tight text-text-primary truncate">
                {profitFactor != null ? profitFactor.toFixed(2) : "—"}
              </div>
              <div className="mt-1 flex items-center">
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${pfBadge.badgeBg}`}>
                  {pfBadge.label}
                </span>
              </div>
            </div>
          </div>

          {/* 5. Max Drawdown */}
          <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-bold truncate">
                Max Drawdown
              </span>
              <div className="h-6 w-6 rounded-lg border border-rose-500/30 bg-rose-500/10 flex items-center justify-center shrink-0">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-black font-mono tracking-tight text-text-primary truncate">
                {maxDdPct == null ? "—" : maxDdPct > 0 ? `-${maxDdPct.toFixed(2)}%` : "0.00%"}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono truncate">
                <span className={`font-bold ${ddBadge.color}`}>{ddBadge.label}</span>
              </div>
            </div>
          </div>

          {/* 6. Portfolio Diversity */}
          <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-bold truncate">
                Diversity
              </span>
              <div className="h-6 w-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-center shrink-0">
                <Award className="h-3.5 w-3.5 text-emerald-400" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-black font-mono tracking-tight text-text-primary truncate">
                {aggregates.allocationDiversity == null ? "—" : `${aggregates.allocationDiversity}/100`}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1.5 w-full rounded-full bg-[var(--neu-surface-raised)] border border-[var(--neu-rim)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, aggregates.allocationDiversity ?? 0))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
