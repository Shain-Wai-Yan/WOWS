"use client";

import React, { useState, useMemo } from "react";
import {
  CountryMacroProfile,
  EconomicRegion,
  MacroDataPoint,
} from "@/lib/macro/types";
import {
  Search,
  ArrowUpDown,
  ExternalLink,
  Info,
  TrendingUp,
  TrendingDown,
  Layers,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface GlobalMacroTableProps {
  profiles: CountryMacroProfile[];
}

type SortField =
  | "name"
  | "gdpGrowth"
  | "inflation"
  | "policyRate"
  | "yield10Y"
  | "unemployment"
  | "debtToGDP";

type SortOrder = "asc" | "desc";

export default function GlobalMacroTable({ profiles }: GlobalMacroTableProps) {
  const [search, setSearch] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string>("All");
  const [sortField, setSortField] = useState<SortField>("gdpGrowth");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  const regions = ["All", "G7", "Americas", "Europe", "Asia-Pacific"];

  const g7Isos = new Set(["USA", "JPN", "DEU", "GBR", "FRA", "CAN", "ITA"]);

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.iso3.toLowerCase().includes(search.toLowerCase()) ||
        p.currency.toLowerCase().includes(search.toLowerCase());

      if (!matchesSearch) return false;

      if (selectedRegion === "All") return true;
      if (selectedRegion === "G7") return g7Isos.has(p.iso3);
      return p.region === selectedRegion;
    });
  }, [profiles, search, selectedRegion]);

  const sortedProfiles = useMemo(() => {
    return [...filteredProfiles].sort((a, b) => {
      let aVal = 0;
      let bVal = 0;

      switch (sortField) {
        case "name":
          return sortOrder === "asc"
            ? a.name.localeCompare(b.name)
            : b.name.localeCompare(a.name);
        case "gdpGrowth":
          aVal = a.gdpGrowthYoY.value;
          bVal = b.gdpGrowthYoY.value;
          break;
        case "inflation":
          aVal = a.inflationCPI.value;
          bVal = b.inflationCPI.value;
          break;
        case "policyRate":
          aVal = a.policyRate.value;
          bVal = b.policyRate.value;
          break;
        case "yield10Y":
          aVal = a.sovereign10YYield.value;
          bVal = b.sovereign10YYield.value;
          break;
        case "unemployment":
          aVal = a.unemploymentRate.value;
          bVal = b.unemploymentRate.value;
          break;
        case "debtToGDP":
          aVal = a.debtToGDP.value;
          bVal = b.debtToGDP.value;
          break;
      }

      return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
    });
  }, [filteredProfiles, sortField, sortOrder]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  /**
   * Provenance Badge component rendering tiny (i) tooltip
   */
  const ProvenanceTooltip = ({ point, label }: { point: MacroDataPoint<number>; label: string }) => {
    return (
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center text-text-muted/50 hover:text-brand-400 transition-colors ml-1 p-0.5 rounded cursor-pointer"
              aria-label={`Source information for ${label}`}
            >
              <Info className="h-2.5 w-2.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent
            side="top"
            className="max-w-xs p-2.5 bg-zinc-950 border border-zinc-800 text-zinc-200 rounded-xl shadow-xl z-50 text-[11px]"
          >
            <div className="font-semibold text-text-primary mb-1">{label} Provenance</div>
            <div className="space-y-1 text-zinc-400 font-mono text-[10px]">
              <div>
                <span className="text-zinc-500">Agency:</span> {point.source}
              </div>
              <div>
                <span className="text-zinc-500">Period:</span> {point.period}
              </div>
              <div>
                <span className="text-zinc-500">Verified:</span>{" "}
                {new Date(point.publishedAt).toLocaleDateString()}
              </div>
              {point.sourceUrl && (
                <a
                  href={point.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand-400 hover:underline pt-1"
                >
                  Official Source <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  };

  return (
    <div className="neu-card rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] p-3 sm:p-6 shadow-sm bg-[var(--neu-surface)]">
      {/* Header & Controls Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
              Global Sovereign Matrix
            </h2>
            <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono text-text-muted border border-[var(--neu-rim-dark)]">
              {filteredProfiles.length} Sovereign Entities
            </span>
          </div>
          <p className="text-xs text-text-muted">
            Cross-country telemetry across growth, price pressure, sovereign debt, and rates
          </p>
        </div>

        {/* Search & Region Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search box */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
            <input
              type="text"
              placeholder="Search economy or currency..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] bg-transparent pl-8 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted/60 focus:outline-none focus:border-brand-400/60 w-44 sm:w-48"
            />
          </div>

          {/* Region Tabs */}
          <div className="inline-flex items-center gap-1 rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1 overflow-x-auto max-w-full">
            {regions.map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => setSelectedRegion(region)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRegion === region
                    ? "bg-brand-500 text-zinc-950 shadow-sm"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {region}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Dense Sovereign Table */}
      <div className="overflow-x-auto no-scrollbar -mx-4 sm:mx-0">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--neu-rim-dark)] text-[10px] font-mono text-text-muted uppercase tracking-wider">
              <th className="py-2.5 px-3 font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort("name")}
                  className="flex items-center gap-1 hover:text-text-primary"
                >
                  Sovereign <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => handleSort("gdpGrowth")}
                  className="flex items-center gap-1 ml-auto hover:text-text-primary"
                >
                  GDP YoY <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => handleSort("inflation")}
                  className="flex items-center gap-1 ml-auto hover:text-text-primary"
                >
                  CPI (YoY) <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => handleSort("policyRate")}
                  className="flex items-center gap-1 ml-auto hover:text-text-primary"
                >
                  Policy Rate <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => handleSort("yield10Y")}
                  className="flex items-center gap-1 ml-auto hover:text-text-primary"
                >
                  10Y Yield <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => handleSort("unemployment")}
                  className="flex items-center gap-1 ml-auto hover:text-text-primary"
                >
                  Jobs <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => handleSort("debtToGDP")}
                  className="flex items-center gap-1 ml-auto hover:text-text-primary"
                >
                  Debt/GDP <ArrowUpDown className="h-2.5 w-2.5" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-semibold text-right">FX / Index</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--neu-rim-dark)]/40 font-mono">
            {sortedProfiles.map((p) => {
              const isGrowthPositive = p.gdpGrowthYoY.value >= 0;

              return (
                <tr
                  key={p.iso3}
                  className="transition-colors hover:bg-white/[0.02] group"
                >
                  {/* Sovereign column */}
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base leading-none">{p.flag}</span>
                      <div>
                        <div className="font-semibold text-text-primary font-sans text-xs flex items-center gap-1">
                          {p.name}
                          <span className="text-[10px] font-mono text-text-muted">
                            ({p.iso3})
                          </span>
                        </div>
                        <div className="text-[10px] text-text-muted/70">
                          ${p.gdpNominal.value}T Nominal
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* GDP Growth */}
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5 font-semibold text-xs">
                      <span
                        className={
                          isGrowthPositive
                            ? "text-emerald-500 dark:text-emerald-400"
                            : "text-rose-500 dark:text-rose-400"
                        }
                      >
                        {isGrowthPositive ? "+" : ""}
                        {p.gdpGrowthYoY.value.toFixed(1)}%
                      </span>
                      <ProvenanceTooltip
                        point={p.gdpGrowthYoY}
                        label={`${p.name} GDP Growth`}
                      />
                    </div>
                  </td>

                  {/* Inflation CPI */}
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5 text-xs">
                      <span
                        className={
                          p.inflationCPI.value > 3.0
                            ? "text-amber-500 font-semibold"
                            : "text-text-primary font-medium"
                        }
                      >
                        {p.inflationCPI.value.toFixed(1)}%
                      </span>
                      <ProvenanceTooltip
                        point={p.inflationCPI}
                        label={`${p.name} CPI`}
                      />
                    </div>
                  </td>

                  {/* Policy Rate */}
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5 text-xs">
                      <span className="text-brand-400 font-semibold">
                        {p.policyRate.value.toFixed(2)}%
                      </span>
                      <ProvenanceTooltip
                        point={p.policyRate}
                        label={`${p.name} Policy Rate`}
                      />
                    </div>
                  </td>

                  {/* 10Y Yield */}
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5 text-xs">
                      <span className="text-text-primary font-medium">
                        {p.sovereign10YYield.value.toFixed(2)}%
                      </span>
                      <ProvenanceTooltip
                        point={p.sovereign10YYield}
                        label={`${p.name} 10Y Yield`}
                      />
                    </div>
                  </td>

                  {/* Unemployment */}
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5 text-xs">
                      <span className="text-text-muted">
                        {p.unemploymentRate.value.toFixed(1)}%
                      </span>
                      <ProvenanceTooltip
                        point={p.unemploymentRate}
                        label={`${p.name} Unemployment`}
                      />
                    </div>
                  </td>

                  {/* Debt to GDP */}
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5 text-xs">
                      <span
                        className={
                          p.debtToGDP.value > 100
                            ? "text-rose-400 font-medium"
                            : "text-text-muted"
                        }
                      >
                        {p.debtToGDP.value.toFixed(1)}%
                      </span>
                      <ProvenanceTooltip
                        point={p.debtToGDP}
                        label={`${p.name} Debt/GDP`}
                      />
                    </div>
                  </td>

                  {/* Currency & Benchmark Index */}
                  <td className="py-3 px-3 text-right">
                    <div className="text-xs font-semibold text-text-primary">
                      {p.currency}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {p.benchmarkIndex.name}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
