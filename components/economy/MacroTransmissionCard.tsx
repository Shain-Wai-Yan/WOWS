"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MacroTransmissionChain } from "@/lib/macro/types";
import {
  GitFork,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Zap,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface MacroTransmissionCardProps {
  transmissions: MacroTransmissionChain[];
}

export default function MacroTransmissionCard({
  transmissions,
}: MacroTransmissionCardProps) {
  const [selectedId, setSelectedId] = useState(transmissions[0]?.id ?? "cpi_hot");

  const currentChain =
    transmissions.find((t) => t.id === selectedId) ?? transmissions[0];

  if (!currentChain) return null;

  return (
    <div className="neu-card rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] p-3 sm:p-6 shadow-sm bg-[var(--neu-surface)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
              Macro-to-Market Transmission
            </h2>
            <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono text-brand-400 border border-[var(--neu-rim-dark)]">
              <GitFork className="h-2.5 w-2.5" />
              Causal Matrix
            </span>
          </div>
          <p className="text-xs text-text-muted">
            Trace how global macro catalysts propagate into yields, currencies, and individual stocks
          </p>
        </div>

        {/* Action button: Schema AI link */}
        <Link
          href={`/ai-analyst?prompt=${encodeURIComponent(
            currentChain.aiPromptContext
          )}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-zinc-950 font-semibold text-xs px-3 py-1.5 transition-all shadow-sm shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Analyze on Watchlist with Schema AI
        </Link>
      </div>

      {/* Scenario Rail */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-4 border-b border-[var(--neu-rim-dark)]/60">
        {transmissions.map((chain) => (
          <button
            key={chain.id}
            type="button"
            onClick={() => setSelectedId(chain.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              selectedId === chain.id
                ? "bg-brand-500 text-zinc-950 shadow-sm"
                : "neu-inset-sm text-text-muted hover:text-text-primary border border-[var(--neu-rim-dark)]"
            }`}
          >
            {chain.title}
          </button>
        ))}
      </div>

      {/* Catalyst Trigger Banner */}
      <div className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3 mb-5 bg-black/20">
        <div className="flex items-center gap-2 text-xs">
          <Zap className="h-3.5 w-3.5 text-brand-400 shrink-0" />
          <span className="font-mono text-text-muted">Trigger Catalyst:</span>
          <span className="font-semibold text-text-primary">
            {currentChain.triggerEvent}
          </span>
        </div>
      </div>

      {/* Causal Step-by-Step Chain Flow */}
      <div className="space-y-3 mb-6">
        <div className="text-[11px] font-mono text-text-muted uppercase tracking-wider">
          Transmission Mechanism
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 sm:grid-cols-2 gap-2.5">
          {currentChain.transmissionNodes.map((node, index) => (
            <div
              key={node.step}
              className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3 relative flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-400/20 text-[10px] font-bold font-mono text-brand-400">
                    {node.step}
                  </span>
                  <span
                    className={`text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded ${
                      node.impact === "positive"
                        ? "text-emerald-400 bg-emerald-500/10"
                        : node.impact === "negative"
                        ? "text-rose-400 bg-rose-500/10"
                        : "text-zinc-400 bg-zinc-800"
                    }`}
                  >
                    {node.impact}
                  </span>
                </div>
                <div className="font-bold text-xs text-text-primary mb-1">
                  {node.title}
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  {node.description}
                </p>
              </div>

              {index < currentChain.transmissionNodes.length - 1 && (
                <div className="hidden md:block absolute -right-2 top-1/2 -translate-y-1/2 z-10 text-brand-400/40">
                  <ArrowRight className="h-3 w-3" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Cross-Asset Winners & Losers Split */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Relative Outperformers / Beneficiaries */}
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.02] p-4">
          <div className="flex items-center gap-2 mb-3 text-xs font-bold text-emerald-400">
            <TrendingUp className="h-4 w-4" />
            <span>Relative Beneficiaries</span>
          </div>
          <div className="space-y-2.5">
            {currentChain.winners.map((item) => (
              <div
                key={item.symbol}
                className="rounded-lg bg-black/20 p-2.5 border border-emerald-500/10 text-xs"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold font-mono text-text-primary">
                    {item.symbol}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    {item.sector}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  {item.rationale}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Headwind / Pressured Assets */}
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.02] p-4">
          <div className="flex items-center gap-2 mb-3 text-xs font-bold text-rose-400">
            <TrendingDown className="h-4 w-4" />
            <span>Headwind / Valuation Pressure</span>
          </div>
          <div className="space-y-2.5">
            {currentChain.losers.map((item) => (
              <div
                key={item.symbol}
                className="rounded-lg bg-black/20 p-2.5 border border-rose-500/10 text-xs"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold font-mono text-text-primary">
                    {item.symbol}
                  </span>
                  <span className="text-[10px] font-mono text-rose-400">
                    {item.sector}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  {item.rationale}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
