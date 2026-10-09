"use client";

import React from "react";
import { Activity, ShieldAlert, Sparkles, Compass } from "lucide-react";
import { GlobalPulse } from "@/lib/macro/types";

interface GlobalPulseCardProps {
  pulse: GlobalPulse;
}

export default function GlobalPulseCard({ pulse }: GlobalPulseCardProps) {
  const getBadgeColor = (status: string) => {
    switch (status) {
      case "robust":
      case "expanding":
      case "accommodative":
      case "low":
        return "bg-emerald-500/10 text-emerald-500 border-emerald-500/30";
      case "moderate":
      case "target":
      case "neutral":
        return "bg-cyan-500/10 text-cyan-500 border-cyan-500/30";
      case "cooling":
      case "easing":
      case "elevated":
        return "bg-amber-500/10 text-amber-500 border-amber-500/30";
      case "contracting":
      case "sticky":
      case "restrictive":
      case "tightening":
      case "high":
        return "bg-rose-500/10 text-rose-500 border-rose-500/30";
      default:
        return "bg-zinc-500/10 text-zinc-400 border-zinc-500/30";
    }
  };

  const formattedDate = new Date(pulse.asOf).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="neu-card rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] p-3 sm:p-6 shadow-sm bg-[var(--neu-surface)] relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-brand-400/5 rounded-full blur-3xl pointer-events-none" />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-400/10 text-brand-400 border border-brand-400/20">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
                GLOBAL PULSE
              </h2>
              <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold text-brand-400 border border-[var(--neu-rim-dark)]">
                <Sparkles className="h-2.5 w-2.5" />
                Macro Synthesis
              </span>
            </div>
            <p className="text-xs text-text-muted">
              Aggregate state-of-the-world climate across G10 and major emerging economies
            </p>
          </div>
        </div>

        <div className="text-[11px] font-mono text-text-muted/80">
          As of <span className="font-semibold text-text-primary">{formattedDate}</span>
        </div>
      </div>

      {/* 5-Gauge Telemetry Rail */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3 my-4">
        {/* Growth */}
        <div className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-mono text-text-muted uppercase">Growth</span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${getBadgeColor(
                pulse.growth.status
              )}`}
            >
              {pulse.growth.status}
            </span>
          </div>
          <div className="w-full bg-zinc-800/50 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-brand-400 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${pulse.growth.score}%` }}
            />
          </div>
        </div>

        {/* Inflation */}
        <div className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-mono text-text-muted uppercase">Inflation</span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${getBadgeColor(
                pulse.inflation.status
              )}`}
            >
              {pulse.inflation.status}
            </span>
          </div>
          <div className="w-full bg-zinc-800/50 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-amber-400 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${pulse.inflation.score}%` }}
            />
          </div>
        </div>

        {/* Policy Rates */}
        <div className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-mono text-text-muted uppercase">Rates</span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${getBadgeColor(
                pulse.policy.status
              )}`}
            >
              {pulse.policy.status}
            </span>
          </div>
          <div className="w-full bg-zinc-800/50 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-rose-400 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${pulse.policy.score}%` }}
            />
          </div>
        </div>

        {/* Liquidity */}
        <div className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-mono text-text-muted uppercase">Liquidity</span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${getBadgeColor(
                pulse.liquidity.status
              )}`}
            >
              {pulse.liquidity.status}
            </span>
          </div>
          <div className="w-full bg-zinc-800/50 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-cyan-400 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${pulse.liquidity.score}%` }}
            />
          </div>
        </div>

        {/* Risk Environment */}
        <div className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-mono text-text-muted uppercase">Risk</span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${getBadgeColor(
                pulse.risk.status
              )}`}
            >
              {pulse.risk.status}
            </span>
          </div>
          <div className="w-full bg-zinc-800/50 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-purple-400 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${pulse.risk.score}%` }}
            />
          </div>
        </div>
      </div>

      {/* Synthesis Analytical Readout */}
      <div className="mt-4 rounded-xl border border-[var(--neu-rim-dark)] bg-black/20 p-3.5 sm:p-4">
        <div className="flex items-start gap-2.5">
          <Activity className="h-4 w-4 text-brand-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-text-primary mb-1">
              {pulse.headline}
            </div>
            <p className="text-xs leading-relaxed text-text-muted">
              {pulse.narrative}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
