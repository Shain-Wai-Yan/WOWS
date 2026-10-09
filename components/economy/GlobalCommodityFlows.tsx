"use client";

import React, { useState } from "react";
import { CommodityFlow } from "@/lib/macro/types";
import {
  Flame,
  Layers,
  Sparkles,
  Wheat,
  TrendingUp,
  TrendingDown,
  Anchor,
  Globe2,
  ExternalLink,
} from "lucide-react";

interface GlobalCommodityFlowsProps {
  commodities: CommodityFlow[];
}

export default function GlobalCommodityFlows({
  commodities,
}: GlobalCommodityFlowsProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [expandedId, setExpandedId] = useState<string | null>(
    commodities[0]?.id || null
  );

  const categories = [
    { label: "All Commodities", value: "All", icon: Globe2 },
    { label: "Energy", value: "Energy", icon: Flame },
    { label: "Industrial Metals", value: "Industrial Metals", icon: Layers },
    { label: "Precious Metals", value: "Precious Metals", icon: Sparkles },
    { label: "Agriculture", value: "Agriculture", icon: Wheat },
  ];

  const filtered =
    selectedCategory === "All"
      ? commodities
      : commodities.filter((c) => c.category === selectedCategory);

  return (
    <section className="neu-card p-3 sm:p-5 rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] bg-[var(--neu-surface)] shadow-sm space-y-4">
      {/* ─────────────────────────────────────────────────────────────
          HEADER & CATEGORY FILTER
          ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--neu-rim-dark)] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl neu-inset-sm text-brand-400">
            <Flame className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
                Global Commodity Flows & Strategic Chokepoints
              </h2>
              <span className="rounded-md neu-pill-inset px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-500">
                UN Comtrade & World Bank
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              Strategic trade dependencies, net exporter/importer balances, and maritime chokepoints shaping global inflation
            </p>
          </div>
        </div>

        {/* Category switcher */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl neu-pill-inset">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.value;
            const Icon = cat.icon;
            return (
              <button
                key={cat.value}
                onClick={() => setSelectedCategory(cat.value)}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  isSelected
                    ? "neu-pressed text-brand-400 font-bold"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          COMMODITY CARDS GRID
          ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((item) => {
          const isExpanded = expandedId === item.id;
          const isPositive = (item.change24h ?? 0) >= 0;

          return (
            <div
              key={item.id}
              className={`rounded-xl p-4 transition-all border flex flex-col justify-between ${
                isExpanded
                  ? "neu-pressed border-brand-500/40"
                  : "neu-inset-sm border-[var(--neu-rim-dark)] hover:border-text-muted/40"
              }`}
            >
              <div>
                {/* Top Row: Name, Category, Price */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
                      {item.category}
                    </span>
                    <h3 className="text-sm font-bold text-text-primary">
                      {item.name}
                    </h3>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-extrabold font-mono text-text-primary">
                      {item.priceIndicator}
                      {item.unit && (
                        <span className="text-[10px] text-text-muted font-normal ml-0.5">
                          {item.unit}
                        </span>
                      )}
                    </div>
                    {item.change24h !== undefined && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-bold ${
                          isPositive ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        {isPositive ? (
                          <TrendingUp className="h-2.5 w-2.5" />
                        ) : (
                          <TrendingDown className="h-2.5 w-2.5" />
                        )}
                        {isPositive ? "+" : ""}
                        {item.change24h.toFixed(2)}%
                      </span>
                    )}
                  </div>
                </div>

                {/* Strategic Chokepoint Badge */}
                {item.strategicChokepoint && (
                  <div className="mt-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-500 font-medium">
                    <Anchor className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.strategicChokepoint}</span>
                  </div>
                )}

                {/* Exporters & Importers Pills */}
                <div className="mt-3 space-y-2 text-[11px]">
                  <div>
                    <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">
                      Top Net Exporters
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {item.netExporters.map((exp, idx) => (
                        <span
                          key={idx}
                          className="neu-pill-inset px-2 py-0.5 rounded-md text-[10px] text-text-secondary inline-flex items-center gap-1"
                          title={`${exp.country}: ${exp.share}`}
                        >
                          <span>{exp.flag}</span>
                          <span className="font-medium">{exp.country}</span>
                          <span className="font-mono text-text-muted text-[9px]">
                            {exp.share}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">
                      Top Net Importers
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {item.netImporters.map((imp, idx) => (
                        <span
                          key={idx}
                          className="neu-pill-inset px-2 py-0.5 rounded-md text-[10px] text-text-secondary inline-flex items-center gap-1"
                          title={`${imp.country}: ${imp.share}`}
                        >
                          <span>{imp.flag}</span>
                          <span className="font-medium">{imp.country}</span>
                          <span className="font-mono text-text-muted text-[9px]">
                            {imp.share}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Macro Transmission Impact */}
                <div className="mt-3 p-2.5 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[11px] text-text-muted leading-relaxed">
                  <span className="font-semibold text-text-primary block text-[10px] mb-0.5">
                    Macro & Inflation Transmission:
                  </span>
                  <p>{item.macroImpact}</p>
                </div>
              </div>

              {/* Provenance link */}
              {item.source && (
                <div className="mt-3 pt-2 border-t border-[var(--neu-rim-dark)] flex items-center justify-between text-[10px] text-text-muted">
                  <span className="truncate">Source: {item.source}</span>
                  {item.sourceUrl && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-brand-400 transition-colors shrink-0 ml-1 inline-flex items-center gap-0.5"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
