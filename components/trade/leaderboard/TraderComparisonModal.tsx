"use client";

import React from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Swords, Trophy, Crown, ArrowRight, Zap } from "lucide-react";
import type { TraderProfileData, PublicTraderAggregates } from "@/lib/paper-trading/types";
import { fmtUSD, fmtPct, pnlColor } from "@/components/trade/format";

interface TraderComparisonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetProfile: TraderProfileData;
  viewerComparison: { equity: number; totalReturnPercent: number; aggregates: PublicTraderAggregates } | null;
  viewerAuthenticated: boolean;
}

export default function TraderComparisonModal({
  open,
  onOpenChange,
  targetProfile,
  viewerComparison,
  viewerAuthenticated,
}: TraderComparisonModalProps) {
  if (!viewerAuthenticated || !viewerComparison) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md w-[calc(100vw-1.5rem)] sm:w-full bg-surface-1/95 backdrop-blur-2xl border-hairline/80 p-5 sm:p-6 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-foreground">
              <Swords className="h-5 w-5 text-amber-500" />
              <span>Head-to-Head Duel</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Sign in to challenge and compare your simulated portfolio performance directly against {targetProfile.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="py-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/25 shadow-xs">
              <Trophy className="h-7 w-7 text-amber-500" />
            </div>
            <h4 className="text-base font-bold text-foreground">Join the Trading Simulator</h4>
            <p className="text-xs text-zinc-400 mt-1.5 max-w-xs mx-auto leading-relaxed">
              Unlock $100,000 in virtual capital, execute strategies against real-time market order flow, and benchmark your rank.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row justify-center gap-2 sm:gap-3">
              <Button asChild className="bg-amber-500 text-zinc-950 font-bold hover:bg-amber-400 rounded-xl shadow-xs">
                <Link href="/sign-in">Sign In to Duel</Link>
              </Button>
              <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl border-hairline">
                Dismiss
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // Calculate viewer metrics
  const viewerEquity = viewerComparison.equity;
  const viewerReturnPct = viewerComparison.totalReturnPercent;
  const viewerWinRate = viewerComparison.aggregates.winRate;
  const viewerPf = viewerComparison.aggregates.profitFactor;
  const viewerDd = viewerComparison.aggregates.maxDrawdownPercent;
  const viewerTrades = viewerComparison.aggregates.qualifiedTradeCount;

  // Target metrics
  const targetEquity = targetProfile.equity;
  const targetReturnPct = targetProfile.totalReturnPercent;
  const targetWinRate = targetProfile.aggregates.winRate;
  const targetPf = targetProfile.aggregates.profitFactor;
  const targetDd = targetProfile.aggregates.maxDrawdownPercent;
  const targetTrades = targetProfile.aggregates.qualifiedTradeCount;

  // Compare categories
  const comparisonMetrics = [
    {
      label: "Total Return",
      viewerVal: fmtPct(viewerReturnPct),
      targetVal: fmtPct(targetReturnPct),
      viewerAdvantage: viewerReturnPct === targetReturnPct ? null : viewerReturnPct > targetReturnPct,
    },
    {
      label: "Account Equity",
      viewerVal: fmtUSD(viewerEquity),
      targetVal: fmtUSD(targetEquity),
      viewerAdvantage: viewerEquity === targetEquity ? null : viewerEquity > targetEquity,
    },
    {
      label: "Execution Win Rate",
      viewerVal: viewerWinRate == null ? "—" : `${viewerWinRate.toFixed(1)}%`,
      targetVal: targetWinRate == null ? "—" : `${targetWinRate.toFixed(1)}%`,
      viewerAdvantage: viewerWinRate == null || targetWinRate == null || viewerWinRate === targetWinRate ? null : viewerWinRate > targetWinRate,
    },
    {
      label: "Profit Factor",
      viewerVal: viewerPf == null ? "—" : viewerPf.toFixed(2),
      targetVal: targetPf == null ? "—" : targetPf.toFixed(2),
      viewerAdvantage: viewerPf == null || targetPf == null || viewerPf === targetPf ? null : viewerPf > targetPf,
    },
    {
      label: "Max Drawdown (Lower is better)",
      viewerVal: viewerDd == null ? "—" : `${viewerDd.toFixed(1)}%`,
      targetVal: targetDd == null ? "—" : `${targetDd.toFixed(1)}%`,
      viewerAdvantage: viewerDd == null || targetDd == null || viewerDd === targetDd ? null : viewerDd < targetDd,
    },
    {
      label: "Executed Orders",
      viewerVal: `${viewerTrades}`,
      targetVal: `${targetTrades}`,
      viewerAdvantage: viewerTrades === targetTrades ? null : viewerTrades > targetTrades,
    },
  ];

  const viewerWinsCount = comparisonMetrics.filter((metric) => metric.viewerAdvantage === true).length;
  const targetWinsCount = comparisonMetrics.filter((metric) => metric.viewerAdvantage === false).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[calc(100vw-1.5rem)] sm:w-full bg-surface-1/95 backdrop-blur-2xl border-hairline/80 p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto rounded-3xl">
        <DialogHeader className="border-b border-hairline/70 pb-3 sm:pb-4">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-bold text-foreground">
              <Swords className="h-5 w-5 text-amber-500" />
              <span>Head-to-Head Duel</span>
            </DialogTitle>
            <div className="text-[10px] sm:text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
              1v1 BENCHMARK
            </div>
          </div>
          <DialogDescription className="text-xs text-zinc-400">
            Comparing your desk&apos;s real simulated telemetry directly against {targetProfile.name}.
          </DialogDescription>
        </DialogHeader>

        {/* Comparison Header Cards */}
        <div className="my-4 grid grid-cols-5 items-center gap-2 sm:gap-3 text-center">
          {/* You */}
          <div className="col-span-2 p-3 sm:p-4 rounded-2xl bg-surface-2/70 border border-hairline/70 min-w-0">
            <div className="text-[10px] uppercase font-mono font-bold text-amber-500 truncate">Your Desk</div>
            <div className="text-xs sm:text-sm font-bold text-foreground truncate mt-0.5">Your Account</div>
            <div className="text-base sm:text-xl font-bold font-mono mt-1 text-foreground truncate">
              {fmtUSD(viewerEquity)}
            </div>
            <div className={`text-xs font-mono font-semibold ${pnlColor(viewerReturnPct)}`}>
              {fmtPct(viewerReturnPct)}
            </div>
          </div>

          {/* VS Badge */}
          <div className="col-span-1 flex flex-col items-center justify-center">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-surface-3 border border-hairline flex items-center justify-center text-foreground font-black font-mono text-xs shadow-xs">
              VS
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-1.5 font-bold">
              {viewerWinsCount} - {targetWinsCount}
            </div>
          </div>

          {/* Target Trader */}
          <div className="col-span-2 p-3 sm:p-4 rounded-2xl bg-surface-2/70 border border-hairline/70 min-w-0">
            <div className="text-[10px] uppercase font-mono font-bold text-amber-500 truncate">
              Rank #{targetProfile.rank} • {targetProfile.gamified.tier.name}
            </div>
            <div className="text-xs sm:text-sm font-bold text-foreground truncate mt-0.5">
              {targetProfile.name}
            </div>
            <div className="text-base sm:text-xl font-bold font-mono mt-1 text-foreground truncate">
              {fmtUSD(targetEquity)}
            </div>
            <div className={`text-xs font-mono font-semibold ${pnlColor(targetReturnPct)}`}>
              {fmtPct(targetReturnPct)}
            </div>
          </div>
        </div>

        {/* Comparison Table Rows */}
        <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1 custom-scrollbar">
          {comparisonMetrics.map((m) => (
            <div
              key={m.label}
              className="flex items-center justify-between p-2.5 rounded-xl bg-surface-2/40 border border-hairline/60 text-xs font-mono"
            >
              {/* Left (You) */}
              <div className="w-1/3 text-left flex items-center gap-1.5 min-w-0">
                <span className={`font-bold truncate text-xs ${m.viewerAdvantage === true ? "text-emerald-500" : "text-zinc-400"}`}>
                  {m.viewerVal}
                </span>
                {m.viewerAdvantage === true && (
                  <span className="shrink-0 text-[8px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/20">
                    EDGE
                  </span>
                )}
              </div>

              {/* Center (Metric Label) */}
              <div className="w-1/3 text-center text-zinc-500 dark:text-zinc-400 font-sans text-[11px] font-medium truncate px-1">
                {m.label}
              </div>

              {/* Right (Target) */}
              <div className="w-1/3 text-right flex items-center justify-end gap-1.5 min-w-0">
                {m.viewerAdvantage === false && (
                  <span className="shrink-0 text-[8px] font-bold px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/20">
                    EDGE
                  </span>
                )}
                <span className={`font-bold truncate text-xs ${m.viewerAdvantage === false ? "text-amber-500" : "text-zinc-400"}`}>
                  {m.targetVal}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Comparison Verdict */}
        <div className="mt-4 p-3.5 rounded-2xl bg-surface-2/60 border border-hairline/70 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase font-mono text-zinc-400 font-semibold">Duel Assessment</div>
            <div className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5 mt-0.5">
              {viewerWinsCount > targetWinsCount ? (
                <>
                  <Crown className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="text-emerald-500">Your Portfolio Holds the Advantage</span>
                </>
              ) : viewerWinsCount === targetWinsCount ? (
                <>
                  <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                  <span className="text-amber-500">Evenly Matched Execution Edge</span>
                </>
              ) : (
                <>
                  <Trophy className="h-4 w-4 text-amber-500 shrink-0" />
                  <span className="text-amber-500">{targetProfile.name} Holds the Advantage</span>
                </>
              )}
            </div>
          </div>

          <Button asChild size="sm" className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs shrink-0 rounded-xl shadow-xs">
            <Link href="/trade">
              Execute Trades <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
