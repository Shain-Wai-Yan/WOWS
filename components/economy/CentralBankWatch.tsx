"use client";

import React, { useState } from "react";
import { CentralBank, RateDifferential } from "@/lib/macro/types";
import { Landmark, Calendar, ArrowRightLeft, Clock, TrendingUp, TrendingDown, Minus } from "lucide-react";

interface CentralBankWatchProps {
  centralBanks: CentralBank[];
  differentials: RateDifferential[];
}

export default function CentralBankWatch({
  centralBanks,
  differentials,
}: CentralBankWatchProps) {
  const [activeTab, setActiveTab] = useState<"banks" | "differentials">("banks");

  const getStanceBadge = (stance: string) => {
    switch (stance) {
      case "hawkish":
        return "bg-rose-500/10 text-rose-500 border-rose-500/30";
      case "dovish":
        return "bg-emerald-500/10 text-emerald-500 border-emerald-500/30";
      default:
        return "bg-zinc-500/10 text-zinc-400 border-zinc-500/30";
    }
  };

  /**
   * Helper to format days until next meeting
   */
  const getDaysUntil = (dateStr: string) => {
    const target = new Date(dateStr).getTime();
    const now = new Date().getTime();
    const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
    if (diff < 0) return "Recently concluded";
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    return `In ${diff} days`;
  };

  return (
    <div className="neu-card rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] p-3 sm:p-6 shadow-sm bg-[var(--neu-surface)]">
      {/* Header and Tab Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
              Central Bank Watch
            </h2>
            <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono text-brand-400 border border-[var(--neu-rim-dark)]">
              Monetary Policy &amp; Spreads
            </span>
          </div>
          <p className="text-xs text-text-muted">
            Benchmark interest rates, upcoming decision calendars, and FX carry differentials
          </p>
        </div>

        {/* View Switcher */}
        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-none sm:rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab("banks")}
            className={`rounded-none sm:rounded-lg px-2.5 py-1.5 sm:py-1 text-xs font-semibold transition-all cursor-pointer text-center ${
              activeTab === "banks"
                ? "bg-brand-500 text-zinc-950 shadow-sm font-bold"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            Policy Rates
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("differentials")}
            className={`rounded-none sm:rounded-lg px-2.5 py-1.5 sm:py-1 text-xs font-semibold transition-all cursor-pointer text-center ${
              activeTab === "differentials"
                ? "bg-brand-500 text-zinc-950 shadow-sm font-bold"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            Carry Differentials
          </button>
        </div>
      </div>

      {activeTab === "banks" ? (
        /* Central Banks Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {centralBanks.map((bank) => {
            const hasChange = bank.changeBps !== 0;
            const isHike = bank.changeBps > 0;

            return (
              <div
                key={bank.id}
                className="neu-inset-sm rounded-2xl border border-[var(--neu-rim-dark)] p-3.5 transition-all hover:border-brand-400/40 relative flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl leading-none">{bank.flag}</span>
                      <div>
                        <div className="font-bold text-xs text-text-primary">
                          {bank.name}
                        </div>
                        <div className="text-[10px] font-mono text-text-muted">
                          {bank.country} • {bank.currency}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider ${getStanceBadge(
                        bank.stance
                      )}`}
                    >
                      {bank.stance}
                    </span>
                  </div>

                  {/* Rate readout */}
                  <div className="flex items-baseline justify-between mt-3 mb-1">
                    <span className="text-xl font-bold font-mono text-text-primary">
                      {bank.currentRate.value.toFixed(2)}%
                    </span>
                    <div className="flex items-center gap-1 font-mono text-xs">
                      {hasChange ? (
                        <span
                          className={`flex items-center font-semibold ${
                            isHike
                              ? "text-rose-500 dark:text-rose-400"
                              : "text-emerald-500 dark:text-emerald-400"
                          }`}
                        >
                          {isHike ? (
                            <TrendingUp className="h-3 w-3 mr-0.5" />
                          ) : (
                            <TrendingDown className="h-3 w-3 mr-0.5" />
                          )}
                          {isHike ? "+" : ""}
                          {bank.changeBps} bps
                        </span>
                      ) : (
                        <span className="text-text-muted flex items-center">
                          <Minus className="h-3 w-3 mr-0.5" /> Unchanged
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[10px] text-text-muted truncate">
                    {bank.rateName}
                  </div>
                </div>

                {/* Footer with Next Decision countdown */}
                <div className="mt-3.5 pt-2.5 border-t border-[var(--neu-rim-dark)]/50 flex items-center justify-between text-[11px] font-mono">
                  <div className="flex items-center gap-1 text-text-muted">
                    <Calendar className="h-3 w-3 text-brand-400" />
                    <span>Next: {bank.nextMeetingDate}</span>
                  </div>
                  <span
                    className="text-brand-400 font-semibold text-[10px]"
                    suppressHydrationWarning
                  >
                    {getDaysUntil(bank.nextMeetingDate)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Rate Differential Matrix (Carry Trade Matrix) */
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-[var(--neu-rim-dark)] text-[10px] text-text-muted uppercase tracking-wider">
                <th className="py-2.5 px-3 font-semibold">FX Pair</th>
                <th className="py-2.5 px-3 font-semibold text-right">Base Yield</th>
                <th className="py-2.5 px-3 font-semibold text-right">Quote Yield</th>
                <th className="py-2.5 px-3 font-semibold text-right">Net Spread</th>
                <th className="py-2.5 px-3 font-semibold">Macro Implication</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--neu-rim-dark)]/40 font-sans">
              {differentials.map((diff) => {
                const isPositive = diff.spread > 0;
                return (
                  <tr
                    key={diff.pairSymbol}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3 px-3 font-bold font-mono text-text-primary text-xs">
                      {diff.pairSymbol}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-text-muted">
                      {diff.baseRate.toFixed(2)}% ({diff.baseCurrency})
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-text-muted">
                      {diff.quoteRate.toFixed(2)}% ({diff.quoteCurrency})
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-xs">
                      <span
                        className={
                          isPositive
                            ? "text-emerald-500 dark:text-emerald-400"
                            : "text-rose-500 dark:text-rose-400"
                        }
                      >
                        {isPositive ? "+" : ""}
                        {diff.spread.toFixed(2)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-text-muted leading-relaxed max-w-md">
                      {diff.commentary}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
