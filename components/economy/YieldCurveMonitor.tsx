"use client";

import React, { useState } from "react";
import { YieldCurveSpread } from "@/lib/macro/types";
import { SovereignBondYield } from "@/lib/macro/yield-curves";
import { TrendingUp, TrendingDown, Minus, AlertTriangle, ShieldCheck, Info } from "lucide-react";

interface YieldCurveMonitorProps {
  yieldSpreads: YieldCurveSpread[];
  sovereignBonds: SovereignBondYield[];
}

export default function YieldCurveMonitor({
  yieldSpreads,
  sovereignBonds,
}: YieldCurveMonitorProps) {
  const [selectedSpreadId, setSelectedSpreadId] = useState<string>(
    yieldSpreads[0]?.id || "us_10y_2y"
  );

  const activeSpread =
    yieldSpreads.find((s) => s.id === selectedSpreadId) || yieldSpreads[0];

  if (!activeSpread) return null;

  return (
    <section className="neu-card p-3 sm:p-5 rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] bg-[var(--neu-surface)] shadow-sm space-y-4">
      {/* ─────────────────────────────────────────────────────────────
          HEADER
          ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--neu-rim-dark)] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl neu-inset-sm text-brand-400">
            <TrendingUp className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
                Yield Curve & Sovereign Debt Monitor
              </h2>
              <span className="rounded-md neu-pill-inset px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-500">
                FRED Direct
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              Term premium dynamics, recession probability curve inversion, and G10 sovereign spreads vs. US Treasuries
            </p>
          </div>
        </div>

        {/* Tab switcher between Spreads */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl neu-pill-inset">
          {yieldSpreads.map((spread) => {
            const isSelected = spread.id === activeSpread.id;
            return (
              <button
                key={spread.id}
                onClick={() => setSelectedSpreadId(spread.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  isSelected
                    ? "neu-pressed text-brand-400 font-bold"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {spread.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          US YIELD CURVE HERO CARD
          ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Active Spread Highlight */}
        <div className="lg:col-span-5 neu-inset-sm p-4 rounded-xl border border-[var(--neu-rim-dark)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-muted uppercase tracking-wider">
                {activeSpread.name}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  activeSpread.status === "inverted"
                    ? "bg-rose-500/10 text-rose-500 border border-rose-500/30"
                    : activeSpread.status === "flat"
                    ? "bg-amber-500/10 text-amber-500 border border-amber-500/30"
                    : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/30"
                }`}
              >
                {activeSpread.status === "inverted" ? (
                  <>
                    <AlertTriangle className="h-3 w-3" /> Inverted (Recession Signal)
                  </>
                ) : activeSpread.status === "flat" ? (
                  <>
                    <Minus className="h-3 w-3" /> Flat
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3 w-3" /> Steepening / Normal
                  </>
                )}
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-3">
              <span
                className={`text-3xl sm:text-4xl font-extrabold font-mono tracking-tight ${
                  activeSpread.spreadPercent < 0
                    ? "text-rose-500"
                    : activeSpread.spreadPercent === 0
                    ? "text-text-muted"
                    : "text-emerald-500"
                }`}
              >
                {activeSpread.spreadPercent > 0 ? "+" : ""}
                {activeSpread.spreadPercent.toFixed(2)}%
              </span>
              <span className="text-sm font-mono text-text-muted">
                ({activeSpread.spreadBps > 0 ? "+" : ""}
                {activeSpread.spreadBps} bps)
              </span>
            </div>

            <div className="mt-3 p-3 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-xs text-text-muted leading-relaxed">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 text-brand-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-text-primary text-[11px] mb-0.5">
                    Historical Mechanism:
                  </p>
                  <p className="text-[11px]">{activeSpread.historicalInterpretation}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--neu-rim-dark)] flex items-center justify-between text-[10px] text-text-muted font-mono">
            <span>Series: {activeSpread.seriesId}</span>
            <span>As of: {activeSpread.period}</span>
          </div>
        </div>

        {/* Sovereign 10Y Bond Comparison Table */}
        <div className="lg:col-span-7 flex flex-col justify-between">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--neu-rim-dark)] text-[11px] uppercase tracking-wider text-text-muted">
                  <th className="py-2 px-2 font-semibold">Sovereign Benchmark</th>
                  <th className="py-2 px-2 font-semibold">Instrument</th>
                  <th className="py-2 px-2 font-semibold text-right">10Y Yield</th>
                  <th className="py-2 px-2 font-semibold text-right">Spread vs US</th>
                  <th className="py-2 px-2 font-semibold text-center">1M Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--neu-rim-dark)]">
                {sovereignBonds.map((bond) => {
                  const isUS = bond.country === "United States";
                  return (
                    <tr
                      key={bond.country}
                      className={`hover:bg-[var(--neu-rim-dark)]/20 transition-colors ${
                        isUS ? "font-semibold bg-brand-500/5" : ""
                      }`}
                    >
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{bond.flag}</span>
                          <span className="text-text-primary font-medium">
                            {bond.country}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-text-muted text-[11px]">
                        {bond.bondName}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-text-primary">
                        {bond.yieldPercent.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono">
                        {isUS ? (
                          <span className="text-text-muted text-[11px]">Benchmark</span>
                        ) : (
                          <span
                            className={
                              bond.spreadVsUS < 0
                                ? "text-emerald-500"
                                : "text-rose-500"
                            }
                          >
                            {bond.spreadVsUS > 0 ? "+" : ""}
                            {bond.spreadVsUS} bps
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        {bond.trend1M === "rising" ? (
                          <span className="inline-flex items-center text-rose-500 text-[10px] font-semibold gap-0.5">
                            <TrendingUp className="h-3 w-3" /> Rising
                          </span>
                        ) : bond.trend1M === "falling" ? (
                          <span className="inline-flex items-center text-emerald-500 text-[10px] font-semibold gap-0.5">
                            <TrendingDown className="h-3 w-3" /> Falling
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-text-muted text-[10px] font-semibold gap-0.5">
                            <Minus className="h-3 w-3" /> Flat
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-right text-[10px] text-text-muted font-mono">
            Direct telemetry via FRED sovereign series & national treasuries
          </div>
        </div>
      </div>
    </section>
  );
}
