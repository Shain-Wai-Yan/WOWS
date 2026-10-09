"use client";

import React, { useMemo } from "react";
import type { CountryMacroProfile, CentralBank } from "@/lib/macro/types";
import {
  buildSovereignPolicyDashboard,
  type PolicyDashboardIndicator,
} from "@/lib/macro/policy-dashboard-engine";
import {
  Landmark,
  Calendar,
  Activity,
  Layers,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  TrendingUp,
  Percent,
} from "lucide-react";

interface SovereignPolicyDashboardProps {
  profile: CountryMacroProfile;
  centralBank?: CentralBank;
}

/**
 * Bloomberg Economics exact reference palette:
 * - Deep Expansion / Loose: #059669 (Dark Emerald)
 * - Mint / Moderately Loose: #34d399 (Mint Green)
 * - Butter / In-Line Target: #fff08a (Warm Yellow)
 * - Salmon / Moderately Tight: #fda5a5 (Light Coral)
 * - Coral / Tight: #f87171 (Vibrant Coral Red)
 * - Crimson / Extreme Outlier: #dc2625 (Intense Red)
 */
function getBloombergConditionStyle(condition: string): {
  bg: string;
  textColor: string;
  label: string;
} {
  switch (condition) {
    case "strong":
      return { bg: "bg-[#059669]", textColor: "text-white font-black", label: "LOOSER" };
    case "mild_pos":
      return { bg: "bg-[#34d399]", textColor: "text-neutral-950 font-black", label: "MILD LOOSE" };
    case "neutral":
      return { bg: "bg-[#fff08a]", textColor: "text-neutral-950 font-black", label: "IN LINE" };
    case "mild_neg":
      return { bg: "bg-[#fda5a5]", textColor: "text-neutral-950 font-black", label: "MILD TIGHT" };
    case "severe":
      return { bg: "bg-[#f87171]", textColor: "text-neutral-950 font-black", label: "TIGHTER" };
    case "extreme":
      return { bg: "bg-[#dc2625]", textColor: "text-white font-black", label: "EXTREME" };
    default:
      return { bg: "bg-[#fff08a]", textColor: "text-neutral-950 font-black", label: "IN LINE" };
  }
}

export function SovereignPolicyDashboard({
  profile,
  centralBank,
}: SovereignPolicyDashboardProps) {
  const dashboard = useMemo(
    () => buildSovereignPolicyDashboard(profile, centralBank),
    [profile, centralBank]
  );

  const pillars = [
    { title: "WAGES & PRICES", category: "WAGES & PRICES" },
    { title: "SUPPLY & DEMAND", category: "SUPPLY & DEMAND" },
    { title: "FINANCIAL CONDITIONS", category: "FINANCIAL CONDITIONS" },
    { title: "EXTERNAL & FISCAL", category: "EXTERNAL & FISCAL" },
  ] as const;

  return (
    <div className="w-full bg-[#0a0f18] text-white border border-neutral-800 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl my-6">
      {/* ── Top Terminal Banner ── */}
      <div className="p-4 sm:p-6 bg-gradient-to-r from-neutral-900 via-neutral-950 to-neutral-900 border-b border-neutral-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-emerald-400 font-bold uppercase mb-1">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              BLOOMBERG ECONOMICS MONETARY POLICY TRANSMISSION
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-100 flex items-center gap-2">
              <span>{dashboard.flag}</span>
              <span>{dashboard.centralBankName.toUpperCase()} POLICY DASHBOARD</span>
            </h2>
            <p className="text-xs text-neutral-400 font-mono mt-0.5">
              Target Instrument: <span className="text-neutral-200 font-bold">{dashboard.rateName}</span> • Sovereign: {dashboard.countryName} ({dashboard.countryIso3})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Stance Badge */}
            <div
              className={`px-3 py-1.5 rounded-lg text-xs uppercase tracking-wider font-mono font-black border flex items-center gap-1.5 shadow-sm ${
                dashboard.stance === "hawkish"
                  ? "bg-[#f87171] text-neutral-950 border-[#dc2625]"
                  : dashboard.stance === "dovish"
                  ? "bg-[#34d399] text-neutral-950 border-[#059669]"
                  : "bg-[#fff08a] text-neutral-950 border-amber-400"
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              STANCE: {dashboard.stance}
            </div>

            {/* Next Meeting Pill */}
            <div className="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-neutral-900 border border-neutral-700 text-neutral-300 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-neutral-400" />
              <span>Next Meeting: {dashboard.nextMeetingDate}</span>
            </div>
          </div>
        </div>

        {/* Bloomberg Looser -> Tighter Gradient Bar */}
        <div className="mt-4 pt-3 border-t border-neutral-800/80">
          <div className="flex items-center justify-between text-[10px] font-mono font-black tracking-wider text-neutral-400 mb-1.5">
            <span className="flex items-center gap-1 text-emerald-400">
              <ChevronRight className="h-3 w-3 rotate-180" /> LOOSER CONDITIONS
            </span>
            <span className="text-amber-300">IN LINE WITH TARGET</span>
            <span className="flex items-center gap-1 text-rose-400">
              TIGHTER CONDITIONS <ChevronRight className="h-3 w-3" />
            </span>
          </div>
          <div className="h-3 w-full rounded-sm overflow-hidden flex border border-neutral-800 shadow-inner">
            <div className="h-full flex-1 bg-[#059669]" title="Looser / Outlier Easing" />
            <div className="h-full flex-1 bg-[#34d399]" title="Looser / Easing" />
            <div className="h-full flex-1 bg-[#fff08a]" title="In-Line / Neutral Anchor" />
            <div className="h-full flex-1 bg-[#fda5a5]" title="Tighter / Mild Restriction" />
            <div className="h-full flex-1 bg-[#f87171]" title="Tighter / Restriction" />
            <div className="h-full flex-1 bg-[#dc2625]" title="Tighter / Outlier Tightening" />
          </div>
        </div>
      </div>

      {/* ── Key Statutory Policy Transmission Telemetry Row ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-neutral-800 border-b border-neutral-800 text-xs font-mono">
        {/* Metric 1: Statutory Benchmark Rate */}
        <div className="bg-[#0e1422] p-3 sm:p-4">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 block mb-1">
            STATUTORY BENCHMARK
          </span>
          <div className="text-xl sm:text-2xl font-black text-neutral-100 flex items-baseline gap-2">
            <span>{dashboard.currentRate.toFixed(2)}%</span>
            <span
              className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                dashboard.changeBps > 0
                  ? "bg-rose-950 text-rose-300 border border-rose-800"
                  : dashboard.changeBps < 0
                  ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                  : "bg-neutral-800 text-neutral-300 border border-neutral-700"
              }`}
            >
              {dashboard.changeBps > 0
                ? `+${dashboard.changeBps} bps`
                : dashboard.changeBps < 0
                ? `${dashboard.changeBps} bps`
                : "Unchanged (0 bps)"}
            </span>
          </div>
          <span className="text-[10px] text-neutral-400 block mt-1 truncate">
            {dashboard.rateName}
          </span>
        </div>

        {/* Metric 2: Real Carry Spread (Policy Rate - CPI) */}
        <div className="bg-[#0e1422] p-3 sm:p-4">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 block mb-1">
            REAL CARRY SPREAD (r - π)
          </span>
          <div className="text-xl sm:text-2xl font-black text-neutral-100 flex items-baseline gap-1.5">
            <span className={dashboard.realCarrySpread >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {dashboard.realCarrySpread >= 0 ? `+${dashboard.realCarrySpread.toFixed(2)}%` : `${dashboard.realCarrySpread.toFixed(2)}%`}
            </span>
          </div>
          <span className="text-[10px] text-neutral-400 block mt-1">
            {dashboard.realCarrySpread > 1.5 ? "Restrictive Drag" : dashboard.realCarrySpread < 0 ? "Accommodative Stimulus" : "Neutral Equilibrium"}
          </span>
        </div>

        {/* Metric 3: Overnight Benchmark Index */}
        <div className="bg-[#0e1422] p-3 sm:p-4">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 block mb-1">
            OVERNIGHT BENCHMARK ({dashboard.overnightBenchmark?.code ?? "O/N"})
          </span>
          <div className="text-xl sm:text-2xl font-black text-neutral-100 flex items-baseline gap-2">
            <span>{dashboard.overnightBenchmark?.rate ? `${dashboard.overnightBenchmark.rate.toFixed(2)}%` : "N/A"}</span>
            {dashboard.overnightBenchmark && (
              <span className="text-[10px] text-neutral-400">
                {dashboard.overnightBenchmark.spreadVsTargetBps >= 0 ? `+${dashboard.overnightBenchmark.spreadVsTargetBps}` : dashboard.overnightBenchmark.spreadVsTargetBps} bps
              </span>
            )}
          </div>
          <span className="text-[10px] text-neutral-400 block mt-1 truncate">
            {dashboard.overnightBenchmark?.name ?? "Statutory money market fixing"}
          </span>
        </div>

        {/* Metric 4: Yield Curve Slope (10Y - Policy Rate) */}
        <div className="bg-[#0e1422] p-3 sm:p-4">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 block mb-1">
            YIELD CURVE SLOPE (10Y - r)
          </span>
          <div className="text-xl sm:text-2xl font-black text-neutral-100 flex items-baseline gap-1.5">
            <span className={dashboard.yieldCurveSlope >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {dashboard.yieldCurveSlope >= 0 ? `+${dashboard.yieldCurveSlope.toFixed(2)}%` : `${dashboard.yieldCurveSlope.toFixed(2)}%`}
            </span>
          </div>
          <span className="text-[10px] text-neutral-400 block mt-1">
            {dashboard.yieldCurveSlope < 0 ? "Inverted Term Structure" : "Normal Upward Slope"}
          </span>
        </div>
      </div>

      {/* ── Bloomberg Contiguous Pillar Matrix ── */}
      <div className="p-4 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {pillars.map((pillar) => {
            const pillarIndicators = dashboard.indicators.filter(
              (ind) => ind.category === pillar.category
            );

            return (
              <div
                key={pillar.category}
                className="bg-[#0b111c] border border-neutral-800 rounded-xl overflow-hidden shadow-sm"
              >
                {/* Pillar Header Bar */}
                <div className="px-3.5 py-2.5 bg-neutral-900/90 border-b border-neutral-800 flex items-center justify-between">
                  <span className="text-xs font-mono font-black tracking-wider text-neutral-200 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-brand-400" />
                    {pillar.title}
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400">
                    {pillarIndicators.length} METRICS
                  </span>
                </div>

                {/* Stacked Indicator Rows */}
                <div className="divide-y divide-neutral-800/80">
                  {pillarIndicators.map((ind) => {
                    const style = getBloombergConditionStyle(ind.condition);

                    return (
                      <div
                        key={ind.id}
                        className="p-3 hover:bg-neutral-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-neutral-200 truncate">
                              {ind.name}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 bg-neutral-900 border border-neutral-800 text-neutral-400 rounded">
                              {ind.period}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                            {ind.commentary}
                          </p>
                          <div className="text-[10px] text-neutral-500 font-mono flex items-center gap-1.5 mt-0.5">
                            <ShieldCheck className="h-3 w-3 text-neutral-400" />
                            <span>{ind.source}</span>
                            {ind.sourceUrl && (
                              <a
                                href={ind.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-brand-400 hover:underline flex items-center gap-0.5"
                              >
                                Ref <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Right: Value & Bloomberg Evaluated Badge */}
                        <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                          <div className="text-right">
                            <div className="font-mono font-bold text-sm text-neutral-100">
                              {ind.display}
                            </div>
                          </div>
                          <div
                            className={`px-2.5 py-1 rounded text-[10px] font-mono tracking-wider shadow-sm uppercase ${style.bg} ${style.textColor}`}
                          >
                            {style.label}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Historical Central Bank Rate Decision Trajectory ── */}
        <div className="bg-[#0b111c] border border-neutral-800 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-mono font-black uppercase text-neutral-200">
                HISTORICAL RATE DECISION TRAJECTORY ({dashboard.rateName.toUpperCase()})
              </h3>
            </div>
            <span className="text-[10px] font-mono text-neutral-400">
              Verified Chronological Decisions
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
            {dashboard.rateHistory.slice(-8).map((step, idx) => (
              <div
                key={`${step.date}-${idx}`}
                className="bg-neutral-900 border border-neutral-800 rounded-lg p-2 text-center font-mono"
              >
                <div className="text-[10px] text-neutral-400">{step.date}</div>
                <div className="text-sm font-black text-neutral-100 mt-0.5">
                  {step.rate.toFixed(2)}%
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs text-neutral-400 font-mono mt-3 pt-3 border-t border-neutral-800/80">
            <span className="text-neutral-200 font-bold">Policy Assessment Summary: </span>
            {dashboard.lastDecisionSummary}
          </p>
        </div>
      </div>
    </div>
  );
}
