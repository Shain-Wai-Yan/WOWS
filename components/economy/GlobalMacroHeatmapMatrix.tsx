"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { CountryMacroProfile } from "@/lib/macro/types";
import {
  buildGlobalMacroMatrix,
  getRealCentralBanksMatrixData,
  getSeasonalityHeatmapData,
  MATRIX_COLUMNS,
  MatrixIndicatorKey,
  MatrixViewMode,
  MatrixTimeHorizon,
  MatrixFilterType,
  MatrixRowData,
  MatrixCellData,
  MatrixCondition,
  TrendDirection,
  MacroSignalType,
  RealCentralBankMatrixRow,
} from "@/lib/macro/matrix-engine";
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  ShieldCheck,
  Zap,
  Info,
  ExternalLink,
  X,
  Compass,
  Landmark,
  Layers,
  Sparkles,
  Maximize2,
  Minimize2,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Table2,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface GlobalMacroHeatmapMatrixProps {
  profiles: CountryMacroProfile[];
  initialSelectedIso?: string;
  onSelectCountry?: (iso3: string) => void;
  className?: string;
}

const STACK_TABS = [
  { id: "sovereign" as const, label: "Heatmap Matrix (177)", mobileLabel: "Matrix (177)", icon: Layers },
  { id: "policy" as const, label: "Central Banks (13)", mobileLabel: "Banks (13)", icon: Landmark },
  { id: "seasonality" as const, label: "S&P 500 Seasonality", mobileLabel: "S&P Season", icon: BarChart3 },
];

// ─────────────────────────────────────────────────────────────
// BLOOMBERG HEATMAP COLOR MAPPING (CONTIGUOUS TILES)
// ─────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────
// EXACT BLOOMBERG ECONOMICS POLICY DASHBOARD COLOR PALETTE
// Extracted directly from official Bloomberg Terminal reference:
// - Deep Looser / Strong:  #059669 (Deep Emerald)
// - Mild Looser / Mint:    #34d399 (Vibrant Seafoam)
// - Baseline / Neutral:    #fff08a (Soft Butter Yellow)
// - Mild Tighter / Salmon: #fda5a5 (Pastel Coral Rose)
// - Severe / Restrictive:  #f87171 (Vivid Coral Red)
// - Extreme Outlier:       #dc2625 / #991b1b (Crimson)
// ─────────────────────────────────────────────────────────────
const BLOOMBERG_CONDITION_CELLS: Record<
  MatrixCondition,
  { bg: string; text: string; label: string; hex: string }
> = {
  strong: {
    bg: "bg-[#059669] hover:brightness-105 active:brightness-95",
    text: "text-neutral-950 font-black",
    label: "Strong Positive / Accommodative",
    hex: "#059669",
  },
  mild_pos: {
    bg: "bg-[#34d399] hover:brightness-105 active:brightness-95",
    text: "text-neutral-950 font-black",
    label: "Mild Positive / Looser",
    hex: "#34d399",
  },
  neutral: {
    bg: "bg-[#fff08a] hover:brightness-105 active:brightness-95",
    text: "text-neutral-950 font-black",
    label: "Neutral / Balanced",
    hex: "#fff08a",
  },
  mild_neg: {
    bg: "bg-[#fda5a5] hover:brightness-105 active:brightness-95",
    text: "text-neutral-950 font-black",
    label: "Mild Stress / Tightening",
    hex: "#fda5a5",
  },
  severe: {
    bg: "bg-[#f87171] hover:brightness-105 active:brightness-95",
    text: "text-neutral-950 font-black",
    label: "Severe Stress / Restrictive",
    hex: "#f87171",
  },
};

const SIGNAL_BADGES: Record<MacroSignalType, { bg: string; text: string; border: string }> = {
  STRONG: {
    bg: "bg-[#059669]",
    text: "text-neutral-950 font-black",
    border: "border-black/50",
  },
  HEALTHY: {
    bg: "bg-[#34d399]",
    text: "text-neutral-950 font-black",
    border: "border-black/50",
  },
  MIXED: {
    bg: "bg-[#fff08a]",
    text: "text-neutral-950 font-black",
    border: "border-black/50",
  },
  WEAKENING: {
    bg: "bg-[#fda5a5]",
    text: "text-neutral-950 font-black",
    border: "border-black/50",
  },
  STRESSED: {
    bg: "bg-[#f87171]",
    text: "text-neutral-950 font-black",
    border: "border-black/50",
  },
};

export default function GlobalMacroHeatmapMatrix({
  profiles,
  initialSelectedIso = "USA",
  onSelectCountry,
  className = "",
}: GlobalMacroHeatmapMatrixProps) {
  // Analytical Controls State
  const [viewMode, setViewMode] = useState<MatrixViewMode>("health");
  const [timeHorizon, setTimeHorizon] = useState<MatrixTimeHorizon>("current");
  const [filter, setFilter] = useState<MatrixFilterType>("all");
  const [scope, setScope] = useState<"anchors" | "all">("anchors");
  const [searchQuery, setSearchQuery] = useState("");

  // Stack Display Mode: Defaults to the REAL 177-Sovereign Macro Matrix
  const [stackView, setStackView] = useState<"sovereign" | "policy" | "seasonality">("sovereign");

  // Tab Index and Arrow Navigation Handlers
  const currentTabIndex = useMemo(() => {
    const idx = STACK_TABS.findIndex((t) => t.id === stackView);
    return idx >= 0 ? idx : 0;
  }, [stackView]);

  const handlePrevTab = useCallback(() => {
    const prevIdx = (currentTabIndex - 1 + STACK_TABS.length) % STACK_TABS.length;
    setStackView(STACK_TABS[prevIdx].id);
  }, [currentTabIndex]);

  const handleNextTab = useCallback(() => {
    const nextIdx = (currentTabIndex + 1) % STACK_TABS.length;
    setStackView(STACK_TABS[nextIdx].id);
  }, [currentTabIndex]);

  // Keyboard Left / Right Arrow Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea") return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrevTab();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNextTab();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePrevTab, handleNextTab]);

  // Selection & Collapse State
  const [selectedIso, setSelectedIso] = useState<string>(initialSelectedIso);
  const [collapsedRegions, setCollapsedRegions] = useState<Record<string, boolean>>({});
  const [activeCellDetail, setActiveCellDetail] = useState<MatrixCellData | null>(null);

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  // Build Real Normalized Sovereign Matrix Data (177 Economies from FRED/World Bank/IMF)
  const matrixData = useMemo(() => {
    return buildGlobalMacroMatrix(
      profiles,
      viewMode,
      timeHorizon,
      filter,
      searchQuery,
      scope
    );
  }, [profiles, viewMode, timeHorizon, filter, searchQuery, scope]);

  // Real Central Bank Matrix (13 Major Statutory Banks from CENTRAL_BANKS_REGISTRY & Live Profiles)
  const realCentralBanksData = useMemo(() => {
    return getRealCentralBanksMatrixData(profiles);
  }, [profiles]);

  const [spxPrice, setSpxPrice] = useState<number | undefined>(undefined);

  useEffect(() => {
    let isMounted = true;
    fetch("/api/tradingview/quote?asset=market&symbol=^GSPC")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data?.price && typeof data.price === "number") {
          setSpxPrice(data.price);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Bloomberg Seasonality Heatmap Data (Screenshot 2 Reference)
  const seasonalityData = useMemo(() => {
    return getSeasonalityHeatmapData(spxPrice);
  }, [spxPrice]);

  // Collapse / Expand Toggles
  const toggleRegion = useCallback((regionId: string) => {
    setCollapsedRegions((prev) => ({
      ...prev,
      [regionId]: !prev[regionId],
    }));
  }, []);

  const expandAllRegions = useCallback(() => {
    setCollapsedRegions({});
  }, []);

  const collapseAllRegions = useCallback(() => {
    const allCollapsed: Record<string, boolean> = {};
    for (const r of matrixData.regions) {
      allCollapsed[r.regionId] = true;
    }
    setCollapsedRegions(allCollapsed);
  }, [matrixData.regions]);

  const handleCountryClick = useCallback(
    (iso3: string) => {
      setSelectedIso(iso3);
      if (onSelectCountry) {
        onSelectCountry(iso3);
      }
    },
    [onSelectCountry]
  );

  const renderTrendIcon = (direction: TrendDirection) => {
    if (direction === "up") {
      return <TrendingUp className="h-2.5 w-2.5 shrink-0 opacity-80 inline ml-0.5" />;
    }
    if (direction === "down") {
      return <TrendingDown className="h-2.5 w-2.5 shrink-0 opacity-80 inline ml-0.5" />;
    }
    return <Minus className="h-2 w-2 shrink-0 opacity-50 inline ml-0.5" />;
  };

  return (
    <div className={`w-full flex flex-col font-sans select-text ${className}`}>
      {/* ─────────────────────────────────────────────────────────────
          UNIFIED MATRIX CONTAINER & COMPACT CONTROLS CONSOLE
          ───────────────────────────────────────────────────────────── */}
      <div className="wows-card rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden shadow-xs">
        {/* 1. COMPACT 3-TAB SWITCHER */}
        <div className="px-2 sm:px-2.5 py-1.5 border-b border-[var(--line)] bg-[var(--surface-2)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 text-[10px] font-mono w-full">
          {/* Sub-Views Switcher (3-column responsive grid on mobile, inline flex on desktop) */}
          <nav className="grid grid-cols-3 sm:flex items-center gap-1 w-full sm:w-auto p-1 sm:p-0.5 bg-[var(--surface-2)]/60 border border-[var(--line)] rounded-none sm:rounded-lg shrink-0">
            {STACK_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = stackView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStackView(tab.id)}
                  className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-2 sm:py-1 text-[9px] sm:text-[9.5px] font-mono rounded-none sm:rounded-md transition-all whitespace-nowrap cursor-pointer shrink-0 font-bold ${
                    isActive
                      ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-black shadow-xs border border-amber-500/40 ring-1 ring-amber-500/20"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.mobileLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Actions and Status per Tab */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-between sm:justify-end pt-1 sm:pt-0 border-t border-[var(--line)]/50 sm:border-t-0">
            {stackView === "sovereign" && (
              <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search country..."
                    className="pl-6 pr-5 py-1.5 sm:py-0.5 text-[9px] sm:text-[9.5px] font-mono bg-[var(--surface-2)] border border-[var(--line)] rounded-none sm:rounded focus:outline-none focus:border-amber-500 text-[var(--text-primary)] placeholder-[var(--text-muted)] w-full sm:w-36"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-1 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 text-[8.5px] font-mono shrink-0">
                  <button
                    type="button"
                    onClick={expandAllRegions}
                    className="px-2 py-1.5 sm:py-0.5 rounded-none sm:rounded border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap font-bold"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={collapseAllRegions}
                    className="px-2 py-1.5 sm:py-0.5 rounded-none sm:rounded border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap font-bold"
                  >
                    Collapse All
                  </button>
                </div>
              </div>
            )}

            {stackView === "policy" && (
              <span className="text-[9px] font-mono text-[var(--text-muted)] border border-[var(--line)] px-2.5 py-1.5 sm:py-0.5 rounded-none sm:rounded bg-[var(--surface-2)]/60 w-full sm:w-auto text-center sm:text-left">
                13 Statutory Central Banks
              </span>
            )}

            {stackView === "seasonality" && (
              <span className="text-[9px] font-mono text-[var(--text-muted)] border border-[var(--line)] px-2.5 py-1.5 sm:py-0.5 rounded-none sm:rounded bg-[var(--surface-2)]/60 w-full sm:w-auto text-center sm:text-left">
                20-Year Baseline • 2006–2026
              </span>
            )}
          </div>
        </div>

        {/* 2. COMPACT ANALYTICAL CONTROLS RIBBON (HEIGHT ~30px) */}
        {stackView === "sovereign" && (
          <div className="px-2.5 py-1 border-b border-[var(--line)] bg-[var(--surface-1)] flex flex-wrap items-center justify-between gap-1.5 text-[9px] font-mono">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* MODE */}
              <div className="flex items-center gap-1">
                <span className="text-[8px] text-[var(--text-muted)] uppercase font-bold tracking-wider">MODE:</span>
                <nav className="flex items-center gap-0.5 neu-inset-sm p-0.5 rounded">
                  {([
                    { id: "health", label: "Health" },
                    { id: "momentum", label: "Momentum" },
                    { id: "yoy", label: "YoY" },
                    { id: "forecast", label: "Forecast" },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      className={`px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                        viewMode === m.id
                          ? "bg-white dark:bg-[var(--surface-2)] text-amber-600 dark:text-amber-400 font-bold shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </nav>
              </div>

              {/* PERIOD */}
              <div className="flex items-center gap-1">
                <span className="text-[8px] text-[var(--text-muted)] uppercase font-bold tracking-wider">PERIOD:</span>
                <nav className="flex items-center gap-0.5 neu-inset-sm p-0.5 rounded">
                  {(["current", "1m", "3m", "6m", "1y", "5y"] as MatrixTimeHorizon[]).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setTimeHorizon(h)}
                      className={`px-1.5 py-0.5 uppercase rounded transition-all cursor-pointer ${
                        timeHorizon === h
                          ? "bg-white dark:bg-[var(--surface-2)] text-sky-600 dark:text-sky-400 font-bold shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </nav>
              </div>

              {/* SCOPE */}
              <div className="flex items-center gap-1">
                <span className="text-[8px] text-[var(--text-muted)] uppercase font-bold tracking-wider">SCOPE:</span>
                <nav className="flex items-center gap-0.5 neu-inset-sm p-0.5 rounded">
                  <button
                    type="button"
                    onClick={() => setScope("anchors")}
                    className={`px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                      scope === "anchors"
                        ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Anchors (30)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("all")}
                    className={`px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                      scope === "all"
                        ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    All (177)
                  </button>
                </nav>
              </div>

              {/* FILTER */}
              <div className="flex items-center gap-1">
                <span className="text-[8px] text-[var(--text-muted)] uppercase font-bold tracking-wider">FILTER:</span>
                <nav className="flex items-center gap-0.5 neu-inset-sm p-0.5 rounded">
                  {([
                    { id: "all", label: "All" },
                    { id: "strong", label: "Strong" },
                    { id: "weak", label: "Weak" },
                    { id: "improving", label: "Improving" },
                    { id: "outliers", label: "Outliers" },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                        filter === f.id
                          ? "bg-white dark:bg-[var(--surface-2)] text-amber-600 dark:text-amber-400 font-bold shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </nav>
              </div>
            </div>
          </div>
        )}

        {/* 3. ULTRA-COMPACT TELEMETRY & INLINE MICRO LEGEND (HEIGHT ~24px) */}
        {stackView === "sovereign" && (
          <div className="px-2.5 py-1 bg-[var(--surface-2)]/50 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono">
            {/* Status counts */}
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <TrendingUp className="h-2.5 w-2.5" /> Improving: {matrixData.summary.improvingCount}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                <TrendingDown className="h-2.5 w-2.5" /> Weakening: {matrixData.summary.weakeningCount}
              </span>
              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                <AlertTriangle className="h-2.5 w-2.5" /> Stress: {matrixData.summary.stressCount}
              </span>
              <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold">
                <ShieldCheck className="h-2.5 w-2.5" /> Strong: {matrixData.summary.strongCount}
              </span>
            </div>

            {/* Micro Legend & Tracking Count */}
            <div className="flex items-center gap-2 sm:gap-3 ml-auto">
              <div className="flex items-center gap-1.5">
                <span className="text-emerald-600 dark:text-[#34d399] font-bold text-[8.5px]">← Looser</span>
                <div className="w-16 sm:w-24 h-1.5 rounded-full bg-gradient-to-r from-[#059669] via-[#34d399] via-[#fff08a] via-[#fda5a5] to-[#f87171] border border-black/20 dark:border-black/60 shadow-inner" />
                <span className="text-rose-600 dark:text-[#f87171] font-bold text-[8.5px]">Tighter →</span>
              </div>
              <span className="text-[var(--text-muted)] text-[8.5px]">
                Tracking <strong className="text-[var(--text-primary)]">{matrixData.totalFiltered}</strong>
              </span>
            </div>
          </div>
        )}

        {/* 4. MAIN CONTIGUOUS HEATMAP MATRIX */}
        {stackView === "sovereign" && (
          <>
            <div className="w-full overflow-x-auto overflow-y-auto max-h-[680px] relative">
            <table className="w-full border-collapse text-left font-mono text-[10.5px]">
              {/* Sticky Stacked Table Super-Headers */}
              <thead className="sticky top-0 z-30 bg-[var(--surface-1)] border-b-2 border-[var(--line)] shadow-xs">
                {/* Top Row: Super-Pillars */}
                <tr className="bg-[var(--surface-2)]/70 text-[8.5px] uppercase font-bold text-[var(--text-muted)] tracking-wider border-b border-[var(--line)]">
                  <th className="py-1 px-3 sticky left-0 z-40 bg-[var(--surface-1)] border-r border-[var(--line)]">
                    SOVEREIGN ENTITY
                  </th>
                  <th className="py-1 px-2 text-center border-r border-[var(--line)]">REAL ECONOMY</th>
                  <th className="py-1 px-2 text-center border-r border-[var(--line)]">PRICES & CPI</th>
                  <th className="py-1 px-2 text-center border-r border-[var(--line)]">LABOR SLACK</th>
                  <th className="py-1 px-2 text-center border-r border-[var(--line)]">MONETARY</th>
                  <th className="py-1 px-2 text-center border-r border-[var(--line)]">FISCAL DEBT</th>
                  <th className="py-1 px-2 text-center border-r border-[var(--line)]">EXTERNAL</th>
                  <th className="py-1 px-3 text-center">COMPOSITE</th>
                </tr>

                {/* Second Row: Specific Indicator Labels */}
                <tr className="bg-[var(--surface-1)] text-[9.5px] uppercase font-black text-[var(--text-primary)] tracking-wider">
                  <th className="py-2 px-3 sticky left-0 z-40 bg-[var(--surface-1)] border-r border-[var(--line)] min-w-[170px] sm:min-w-[200px]">
                    ECONOMY
                  </th>
                  {MATRIX_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className="py-2 px-2 text-center min-w-[84px] sm:min-w-[94px] border-r border-[var(--line)]"
                    >
                      {col.shortLabel} <span className="text-[8px] font-normal opacity-60">({col.unit})</span>
                    </th>
                  ))}
                  <th className="py-2 px-3 text-center min-w-[105px]">MACRO SIGNAL</th>
                </tr>
              </thead>

              {/* Table Body: Stacked Regional Blocs */}
              <tbody>
                {matrixData.regions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                      No economies match the current filter or search criteria.
                    </td>
                  </tr>
                ) : (
                  matrixData.regions.map((region, rIdx) => {
                    const isCollapsed = collapsedRegions[region.regionId];

                    return (
                      <React.Fragment key={region.regionId}>
                        {/* Regional Stack Banner (Distinct Dark Gutter Header) */}
                        <tr className="bg-[var(--surface-2)] border-y-2 border-[var(--line)]">
                          <td colSpan={8} className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => toggleRegion(region.regionId)}
                              className="flex items-center gap-2 w-full text-left cursor-pointer group focus:outline-none"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="h-3.5 w-3.5 text-amber-500 transition-transform" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-amber-500 transition-transform" />
                              )}
                              <span className="text-[10.5px] font-black uppercase tracking-wider text-[var(--text-primary)] group-hover:text-amber-500 transition-colors">
                                [STACK {String(rIdx + 1).padStart(2, "0")}] {region.regionName}
                              </span>
                              <span className="text-[8.5px] px-1.5 py-0.2 bg-white/40 dark:bg-black/40 border border-[var(--line)] rounded-full text-[var(--text-muted)] font-bold">
                                {region.totalCount} Sovereigns
                              </span>
                              <div className="ml-auto flex items-center gap-2 text-[8.5px] text-[var(--text-muted)]">
                                {region.improvingCount > 0 && (
                                  <span className="text-emerald-500 dark:text-emerald-400 font-bold">
                                    ↑ {region.improvingCount} improving
                                  </span>
                                )}
                                {region.stressedCount > 0 && (
                                  <span className="text-rose-500 dark:text-rose-400 font-bold">
                                    ● {region.stressedCount} stressed
                                  </span>
                                )}
                              </div>
                            </button>
                          </td>
                        </tr>

                        {/* Sovereign Rows with Contiguous Heatmap Tiles */}
                        {!isCollapsed &&
                          region.rows.map((row) => {
                            const isSelected = selectedIso === row.profile.iso3;

                            return (
                              <tr
                                key={row.profile.iso3}
                                className={`border-b border-black/30 dark:border-black/60 transition-colors ${
                                  isSelected
                                    ? "bg-amber-500/10 ring-2 ring-inset ring-amber-500"
                                    : "hover:bg-[var(--surface-2)]/40"
                                }`}
                              >
                                {/* Sticky Sovereign Label Cell */}
                                <td
                                  className={`py-1.5 px-3 sticky left-0 z-20 border-r border-[var(--line)] whitespace-nowrap cursor-pointer ${
                                    isSelected ? "bg-[var(--surface-2)]" : "bg-[var(--surface-1)]"
                                  }`}
                                  onClick={() => handleCountryClick(row.profile.iso3)}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="text-sm shrink-0">{row.profile.flag}</span>
                                      <span
                                        className={`font-semibold truncate text-[11px] ${
                                          isSelected
                                            ? "text-amber-500 dark:text-amber-400 font-black"
                                            : "text-[var(--text-primary)]"
                                        }`}
                                      >
                                        {row.profile.name}
                                      </span>
                                      <span className="text-[9px] text-[var(--text-muted)] opacity-60">
                                        {row.profile.iso3}
                                      </span>
                                    </div>

                                    <Link
                                      href={`/economy/${row.profile.iso3.toLowerCase()}`}
                                      prefetch={false}
                                      className="p-0.5 text-[var(--text-muted)] hover:text-amber-500"
                                      title="Open dossier"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <ArrowUpRight className="h-2.5 w-2.5" />
                                    </Link>
                                  </div>
                                </td>

                                {/* 6 Stacked Contiguous Indicator Tiles */}
                                {MATRIX_COLUMNS.map((col) => {
                                  const cell = row.cells[col.key];
                                  if (!cell) return <td key={col.key} />;

                                  const baseStyle = BLOOMBERG_CONDITION_CELLS[cell.condition];
                                  const isSevereOutlier = cell.isOutlier && cell.condition === "severe";
                                  const isStrongOutlier = cell.isOutlier && cell.condition === "strong";

                                  const cellBg = isSevereOutlier
                                    ? "bg-[#dc2625] hover:bg-[#b91c1c]"
                                    : isStrongOutlier
                                    ? "bg-[#047857] hover:bg-[#065f46]"
                                    : baseStyle.bg;

                                  const cellText = isSevereOutlier || isStrongOutlier
                                    ? "text-white font-black"
                                    : baseStyle.text;

                                  return (
                                    <td
                                      key={col.key}
                                      className="p-0 text-center border-r border-black/50 dark:border-black/80"
                                    >
                                      <TooltipProvider delayDuration={100}>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <button
                                              type="button"
                                              onClick={() => setActiveCellDetail(cell)}
                                              className={`w-full h-8 px-1 flex items-center justify-center gap-0.5 cursor-pointer transition-all border-none ${cellBg} ${cellText}`}
                                            >
                                              <span className="font-mono tracking-tight font-extrabold text-[10.5px]">
                                                {cell.displayValue}
                                              </span>
                                              {renderTrendIcon(cell.direction)}
                                            </button>
                                          </TooltipTrigger>
                                          <TooltipContent
                                            side="top"
                                            className="p-2 bg-slate-950 text-slate-100 border border-slate-800 text-[10px] font-mono rounded-lg shadow-xl z-50 max-w-xs"
                                          >
                                            <div className="font-bold text-amber-400">
                                              {row.profile.flag} {row.profile.name} • {cell.indicatorLabel}
                                            </div>
                                            <div className="text-slate-300 mt-1 space-y-0.5">
                                              <div>
                                                Reading: <span className="font-bold">{cell.displayValue}</span> (
                                                {baseStyle.label})
                                              </div>
                                              <div>Delta: {cell.deltaDisplay}</div>
                                              <div>Global Rank: {cell.globalPercentile}th percentile</div>
                                            </div>
                                          </TooltipContent>
                                        </Tooltip>
                                      </TooltipProvider>
                                    </td>
                                  );
                                })}

                                {/* Macro Signal Cell (Full Contiguous Mosaic Tile) */}
                                <td className="p-0 text-center border-r border-black/50 dark:border-black/80">
                                  <TooltipProvider delayDuration={100}>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <div
                                          className={`w-full h-8 flex items-center justify-center text-[9px] font-mono font-black tracking-wider cursor-pointer border-none ${
                                            SIGNAL_BADGES[row.signal].bg
                                          } ${SIGNAL_BADGES[row.signal].text}`}
                                        >
                                          {row.signal}
                                        </div>
                                      </TooltipTrigger>
                                      <TooltipContent
                                        side="left"
                                        className="p-2.5 bg-slate-950 text-slate-100 border border-slate-800 text-[10px] font-mono rounded-lg shadow-xl z-50 max-w-xs"
                                      >
                                        <div className="font-bold text-amber-400 uppercase tracking-wider mb-1">
                                          {row.profile.flag} {row.profile.name} • Signal: {row.signal}
                                        </div>
                                        <div className="text-[9.5px] text-slate-300 space-y-1">
                                          <div>Composite Index: {row.compositeScore}</div>
                                          <div className="font-bold text-slate-200">Key Drivers:</div>
                                          {row.signalDrivers.map((driver, idx) => (
                                            <div key={idx} className="flex items-start gap-1">
                                              <span>●</span>
                                              <span>
                                                <strong>{driver.indicator}:</strong> {driver.explanation}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer: Condition Spectrum & Trend Legend */}
          <div className="px-3 py-1.5 bg-[var(--surface-2)]/60 text-[var(--text-secondary)] border-t border-[var(--line)] flex flex-col sm:flex-row items-center justify-between gap-2 text-[9px] font-mono">
            <div className="flex items-center gap-2">
              <span className="font-bold uppercase text-[8.5px] text-[var(--text-muted)]">Condition Spectrum:</span>
              <span className="text-[#34d399] font-bold">&larr; LOOSER</span>
              <div className="flex items-center border border-[var(--line)] shadow-xs">
                <span className="w-4 h-3.5 bg-[#059669] flex items-center justify-center text-[7px] text-white font-bold" title="Strong Positive">++</span>
                <span className="w-4 h-3.5 bg-[#34d399] flex items-center justify-center text-[7px] text-black font-bold" title="Mild Positive">+</span>
                <span className="w-4 h-3.5 bg-[#fff08a] flex items-center justify-center text-[7px] text-black font-bold" title="Neutral / Baseline">&bull;</span>
                <span className="w-4 h-3.5 bg-[#fda5a5] flex items-center justify-center text-[7px] text-black font-bold" title="Mild Stress / Tighter">-</span>
                <span className="w-4 h-3.5 bg-[#f87171] flex items-center justify-center text-[7px] text-black font-bold" title="Severe Stress / Restrictive">--</span>
                <span className="w-4 h-3.5 bg-[#dc2625] flex items-center justify-center text-[7px] text-white font-bold" title="Extreme Outlier">!</span>
              </div>
              <span className="text-[#f87171] font-bold">TIGHTER &rarr;</span>
            </div>

            <div className="flex items-center gap-3 text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1 font-bold text-emerald-500">
                <TrendingUp className="h-2.5 w-2.5" /> Improving
              </span>
              <span className="inline-flex items-center gap-1">
                <Minus className="h-2.5 w-2.5 opacity-60" /> Stable
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-rose-500">
                <TrendingDown className="h-2.5 w-2.5" /> Deteriorating
              </span>
            </div>
          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          REAL CENTRAL BANKS MONETARY POLICY MATRIX (13 STATUTORY BANKS)
          ───────────────────────────────────────────────────────────── */}
      {stackView === "policy" && (
        <div className="p-2.5 sm:p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold tracking-wide text-[var(--text-primary)] uppercase">
                {realCentralBanksData.title}
              </span>
              <span className="text-[8.5px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)] font-bold">
                13 Statutory Central Banks
              </span>
            </div>

            {/* Micro Accommodative <---> Restrictive Banner */}
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--line)] text-[8.5px] font-mono">
              <span className="text-emerald-600 dark:text-[#34d399] font-bold">← Accommodative</span>
              <div className="flex items-center border border-black/30 dark:border-black/70">
                <span className="w-3 h-3 bg-[#059669]" />
                <span className="w-3 h-3 bg-[#34d399]" />
                <span className="w-3 h-3 bg-[#fff08a]" />
                <span className="w-3 h-3 bg-[#fda5a5]" />
                <span className="w-3 h-3 bg-[#f87171]" />
              </div>
              <span className="text-rose-600 dark:text-[#f87171] font-bold">Restrictive →</span>
            </div>
          </div>

          {/* Real Central Bank Table */}
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[10.5px] border border-[var(--line)]">
              <thead>
                <tr className="bg-[var(--surface-2)] text-[9px] uppercase font-bold text-[var(--text-secondary)] border-b border-[var(--line)]">
                  <th className="py-2 px-3 text-left border-r border-[var(--line)]">Central Bank</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">Benchmark Rate</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">Current Rate</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">CPI YoY</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">Real Carry Spread</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">10Y Sovereign</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">M2 YoY</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">Overnight Ref</th>
                  <th className="py-2 px-2 text-center border-r border-[var(--line)]">Stance</th>
                  <th className="py-2 px-2 text-center">Next Meeting</th>
                </tr>
              </thead>
              <tbody>
                {realCentralBanksData.rows.map((bank) => {
                  const style = BLOOMBERG_CONDITION_CELLS[bank.condition];

                  return (
                    <tr key={bank.id} className="border-b border-[var(--line)] hover:bg-[var(--surface-2)]/40 transition-colors">
                      <td className="py-2 px-3 border-r border-[var(--line)] whitespace-nowrap bg-[var(--surface-1)]">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{bank.flag}</span>
                          <div>
                            <span className="font-bold text-[var(--text-primary)] text-[11px] block">{bank.name}</span>
                            <span className="text-[8.5px] text-[var(--text-muted)]">{bank.country} • {bank.currency}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-1 px-2 border-r border-[var(--line)] text-[var(--text-secondary)] text-[10px] whitespace-nowrap">
                        {bank.rateName}
                      </td>

                      <td className={`p-0 text-center border-r border-black/40 dark:border-black/80 font-bold ${style.bg} ${style.text}`}>
                        <div className="w-full h-8 flex items-center justify-center font-extrabold text-[11px]">
                          {bank.policyRate.toFixed(2)}%
                        </div>
                      </td>

                      <td className="py-1 px-2 text-center border-r border-[var(--line)] text-amber-600 dark:text-amber-300 font-bold">
                        {bank.inflationCPI.toFixed(1)}%
                      </td>

                      <td className="py-1 px-2 text-center border-r border-[var(--line)] font-black">
                        <span className={bank.realRateSpread > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
                          {bank.realRateSpread > 0 ? "+" : ""}{bank.realRateSpread.toFixed(2)}%
                        </span>
                      </td>

                      <td className="py-1 px-2 text-center border-r border-[var(--line)] text-[var(--text-primary)]">
                        {bank.sovereign10Y.toFixed(2)}%
                      </td>

                      <td className="py-1 px-2 text-center border-r border-[var(--line)] text-[var(--text-secondary)]">
                        {bank.m2Growth > 0 ? "+" : ""}{bank.m2Growth.toFixed(1)}%
                      </td>

                      <td className="py-1 px-2 text-center border-r border-[var(--line)] text-[9px] text-sky-600 dark:text-sky-400 whitespace-nowrap">
                        {bank.overnightBenchmark}
                      </td>

                      <td className="py-1 px-2 text-center border-r border-[var(--line)]">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider ${
                            bank.stance === "hawkish"
                              ? "bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30"
                              : bank.stance === "dovish"
                              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                              : "bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                          }`}
                        >
                          {bank.stance}
                        </span>
                      </td>

                      <td className="py-1 px-2 text-center text-[9px] text-[var(--text-muted)] whitespace-nowrap">
                        {bank.nextMeetingDate}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          BLOOMBERG SEAG MULTI-YEAR SEASONALITY HEATMAP
          ───────────────────────────────────────────────────────────── */}
      {stackView === "seasonality" && (
        <div className="p-2.5 sm:p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold uppercase text-[var(--text-primary)]">
                {seasonalityData.ticker} Monthly Seasonality (2006 – 2026)
              </span>
              <span className="text-[8.5px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)] font-bold">
                20-Year Historical Matrix
              </span>
            </div>

            <div className="flex items-center gap-2 text-[8.5px] font-mono">
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-[#34d399] font-bold">
                + Positive Return
              </span>
              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-[#f87171] font-bold">
                - Negative Return
              </span>
            </div>
          </div>

          {/* Seamless Heatmap Grid (Screenshot 2 Architecture) */}
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[10px] border border-[var(--line)]">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-2)] text-[9px] uppercase font-bold text-[var(--text-muted)]">
                  <th className="py-1.5 px-2 text-left w-24 border-r border-[var(--line)]">Period</th>
                  {seasonalityData.months.map((m) => (
                    <th key={m} className="py-1.5 px-1 text-center min-w-[48px] border-r border-[var(--line)]">
                      {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* 20 Yr Avg Row (Gold highlight matching Screenshot 2) */}
                <tr className="border-b-2 border-amber-500/50 bg-[var(--surface-2)] font-black text-amber-600 dark:text-amber-300">
                  <td className="py-1.5 px-2 text-[9.5px] border-r border-[var(--line)] whitespace-nowrap">
                    {seasonalityData.avgRow.label}
                  </td>
                  {seasonalityData.avgRow.values.map((v, i) => (
                    <td
                      key={i}
                      className={`p-1 text-center text-[9.5px] border border-black/30 dark:border-black ${
                        v > 0 ? "bg-[#34d399] text-neutral-950 font-extrabold" : "bg-[#f87171] text-neutral-950 font-extrabold"
                      }`}
                    >
                      {v > 0 ? `.${v.toFixed(2).replace("0.", "")}` : `-.${Math.abs(v).toFixed(2).replace("0.", "")}`}
                    </td>
                  ))}
                </tr>

                {/* 20 Years Stacked Rows */}
                {seasonalityData.rows.map((r) => (
                  <tr key={r.year} className="border-b border-[var(--line)]">
                    <td className="py-1 px-2 text-[9.5px] font-bold text-[var(--text-primary)] border-r border-[var(--line)] bg-[var(--surface-2)]/60">
                      {r.year}
                    </td>
                    {r.values.map((val, mi) => {
                      if (val === null) {
                        return (
                          <td key={mi} className="p-1 text-center bg-[var(--surface-2)]/30 border border-[var(--line)] text-[var(--text-muted)] text-[8px]">
                            —
                          </td>
                        );
                      }

                      const bg =
                        val > 3.0
                          ? "bg-[#059669] text-neutral-950 font-extrabold"
                          : val > 0
                          ? "bg-[#34d399] text-neutral-950 font-extrabold"
                          : val > -0.5
                          ? "bg-[#fff08a] text-neutral-950 font-extrabold"
                          : val > -3.0
                          ? "bg-[#fda5a5] text-neutral-950 font-extrabold"
                          : "bg-[#f87171] text-neutral-950 font-extrabold";

                      return (
                        <td key={mi} className={`p-1 text-center text-[9.5px] border border-black/30 dark:border-black ${bg}`}>
                          {val > 0 ? val.toFixed(2) : val.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Continuous Gradient Bar Legend */}
          <div className="flex items-center justify-between pt-1 border-t border-[var(--line)] text-[9px] font-mono text-[var(--text-muted)]">
            <span className="text-rose-600 dark:text-[#f87171] font-black">-16.94%</span>
            <div className="flex-1 max-w-sm mx-4 h-2 rounded bg-gradient-to-r from-[#f87171] via-[#fda5a5] via-[#fff08a] via-[#34d399] to-[#059669] border border-black/30 dark:border-neutral-800 shadow-inner" />
            <span className="text-emerald-600 dark:text-[#059669] font-black">+12.68%</span>
          </div>
        </div>
      )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          INTERACTIVE CELL DETAIL HUD (MODAL POPOVER)
          ───────────────────────────────────────────────────────────── */}
      {activeCellDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-150">
          <div className="bg-[var(--surface-1)] border border-[var(--line)] rounded-xl shadow-2xl p-4 max-w-sm w-full font-mono text-[10.5px] space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <span className="text-xl">{activeCellDetail.flag}</span>
                <div>
                  <div className="font-bold text-[12px] text-[var(--text-primary)]">
                    {activeCellDetail.countryName}
                  </div>
                  <div className="text-[9px] text-[var(--text-muted)] uppercase tracking-wider">
                    {activeCellDetail.indicatorLabel} • {activeCellDetail.countryIso3}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveCellDetail(null)}
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Value & Movement */}
            <div className="flex items-baseline justify-between p-2.5 rounded-lg bg-[var(--surface-2)]/60 border border-[var(--line)]">
              <div>
                <span className="text-[8.5px] text-[var(--text-muted)] uppercase tracking-wider block">
                  Current Reading
                </span>
                <span className="text-xl font-black text-amber-500 dark:text-amber-400">
                  {activeCellDetail.displayValue}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[8.5px] text-[var(--text-muted)] uppercase tracking-wider block">
                  Movement ({timeHorizon})
                </span>
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {activeCellDetail.deltaDisplay} {renderTrendIcon(activeCellDetail.direction)}
                </span>
              </div>
            </div>

            {/* Percentile Ranking */}
            <div className="grid grid-cols-2 gap-2 text-[9.5px]">
              <div className="p-2 rounded-lg bg-[var(--surface-2)]/40 border border-[var(--line)]">
                <span className="text-[8.5px] text-[var(--text-muted)] uppercase block">Global Percentile</span>
                <span className="font-bold text-[var(--text-primary)]">
                  {activeCellDetail.globalPercentile}th percentile
                </span>
              </div>
              <div className="p-2 rounded-lg bg-[var(--surface-2)]/40 border border-[var(--line)]">
                <span className="text-[8.5px] text-[var(--text-muted)] uppercase block">Regional Percentile</span>
                <span className="font-bold text-[var(--text-primary)]">
                  {activeCellDetail.regionalPercentile}th percentile
                </span>
              </div>
            </div>

            {/* 5-Year Historical Sparkline (SVG) */}
            <div className="p-2.5 rounded-lg bg-[var(--surface-2)]/30 border border-[var(--line)] space-y-1">
              <div className="flex items-center justify-between text-[8.5px] text-[var(--text-muted)]">
                <span>HISTORICAL TRAJECTORY (2022–2026)</span>
                <span>UNIT: {activeCellDetail.unit}</span>
              </div>

              <div className="h-12 w-full flex items-end justify-between gap-1 pt-2">
                {activeCellDetail.sparkline.map((pt) => {
                  const min = Math.min(...activeCellDetail.sparkline.map((s) => s.value));
                  const max = Math.max(...activeCellDetail.sparkline.map((s) => s.value));
                  const range = max - min || 1;
                  const heightPct = Math.max(15, Math.min(100, ((pt.value - min) / range) * 85 + 15));

                  return (
                    <div key={pt.year} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className="w-full rounded-t bg-amber-500/40 hover:bg-amber-500 transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${pt.year}: ${pt.value}${activeCellDetail.unit}`}
                      />
                      <span className="text-[7.5px] text-[var(--text-muted)]">&apos;{String(pt.year).slice(2)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Provenance & Action Link */}
            <div className="text-[9px] text-[var(--text-muted)] space-y-1 pt-1 border-t border-[var(--line)]">
              <div>
                <strong>Source:</strong> {activeCellDetail.source}
              </div>
              <div>
                <strong>Period:</strong> {activeCellDetail.period} • <strong>Status:</strong> {activeCellDetail.status}
              </div>
            </div>

            <div className="pt-1">
              <Link
                href={`/economy/${activeCellDetail.countryIso3.toLowerCase()}`}
                prefetch={false}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-amber-500 text-black font-bold text-[10px] hover:bg-amber-400 transition-colors"
              >
                <span>Open Full Sovereign Dossier</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
