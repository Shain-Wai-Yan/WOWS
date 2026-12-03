"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { CountryMacroProfile } from "@/lib/macro/types";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ReferenceLine,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
} from "recharts";
import PhillipsCycleBubbleChart from "./PhillipsCycleBubbleChart";
import {
  BarChart3,
  Compass,
  TrendingUp,
  Search,
  ExternalLink,
  Sparkles,
  ShieldAlert,
  Flame,
  Zap,
  Info,
  X,
  SlidersHorizontal,
  Globe2,
} from "lucide-react";

export type ComparisonMetricKey =
  | "gdpGrowth"
  | "inflation"
  | "policyRate"
  | "realRate"
  | "yield10Y"
  | "gdpNominal"
  | "debtToGDP";

export type PeerGroupFilter =
  | "all"
  | "g10"
  | "em"
  | "americas"
  | "europe"
  | "apac";

export type PeerLimitOption = "top15" | "top25" | "top50" | "all";

export type VisualizerMode = "barchart" | "radar" | "scatter" | "divergence";

interface MetricConfig {
  label: string;
  shortLabel: string;
  unit: string;
  description: string;
  format: (v: number) => string;
  formatSpread: (spread: number) => string;
  extract: (p: CountryMacroProfile) => number;
  higherIsBetter?: boolean;
}

const METRIC_CONFIGS: Record<ComparisonMetricKey, MetricConfig> = {
  gdpGrowth: {
    label: "Real GDP Growth (YoY)",
    shortLabel: "GDP Growth",
    unit: "%",
    description: "Annualized real economic expansion rate adjusted for inflation",
    format: (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}${s.toFixed(1)}%`,
    extract: (p) => p.gdpGrowthYoY.value,
    higherIsBetter: true,
  },
  inflation: {
    label: "CPI Inflation (Headline)",
    shortLabel: "CPI Inflation",
    unit: "%",
    description: "Annual consumer price index rate vs target central bank band",
    format: (v) => `${v.toFixed(1)}%`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}${s.toFixed(1)}%`,
    extract: (p) => p.inflationCPI.value,
    higherIsBetter: false,
  },
  policyRate: {
    label: "Central Bank Policy Rate",
    shortLabel: "Policy Rate",
    unit: "%",
    description: "Target benchmark overnight rate set by monetary authority",
    format: (v) => `${v.toFixed(2)}%`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}${(s * 100).toFixed(0)} bps`,
    extract: (p) => p.policyRate.value,
  },
  realRate: {
    label: "Real Policy Rate (Nominal − CPI)",
    shortLabel: "Real Carry Rate",
    unit: "%",
    description: "Real policy rate driving cross-border FX carry trade appeal",
    format: (v) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}${(s * 100).toFixed(0)} bps`,
    extract: (p) => p.policyRate.value - p.inflationCPI.value,
    higherIsBetter: true,
  },
  yield10Y: {
    label: "10-Year Sovereign Bond Yield",
    shortLabel: "10Y Benchmark",
    unit: "%",
    description: "Long-term risk-free borrowing cost and duration anchor",
    format: (v) => `${v.toFixed(2)}%`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}${(s * 100).toFixed(0)} bps`,
    extract: (p) => p.sovereign10YYield.value,
  },
  gdpNominal: {
    label: "Nominal Output (GDP)",
    shortLabel: "Nominal GDP",
    unit: "$T",
    description: "Total annual economic output in trillions of USD",
    format: (v) => `$${v.toFixed(2)}T`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}$${s.toFixed(2)}T`,
    extract: (p) => p.gdpNominal.value,
    higherIsBetter: true,
  },
  debtToGDP: {
    label: "Public Debt-to-GDP Ratio",
    shortLabel: "Debt / GDP",
    unit: "%",
    description: "Gross sovereign government debt obligations relative to annual GDP",
    format: (v) => `${v.toFixed(0)}%`,
    formatSpread: (s) => `${s > 0 ? "+" : ""}${s.toFixed(0)}%`,
    extract: (p) => p.debtToGDP.value,
    higherIsBetter: false,
  },
};

const G10_ISO = new Set(["USA", "JPN", "DEU", "GBR", "FRA", "ITA", "CAN", "CHE", "SWE", "AUS"]);

/**
 * Metric-specific theme colors matching the rest of the terminal:
 * GDP Growth = Emerald, Inflation = Amber, Policy Rate = Sky, Carry Rate = Indigo,
 * 10Y Yield = Purple, Nominal GDP = Gold/Amber, Debt/GDP = Rose.
 */
const METRIC_ACTIVE_STYLES: Record<ComparisonMetricKey, string> = {
  gdpGrowth: "bg-white dark:bg-[var(--surface-2)] text-emerald-600 dark:text-emerald-400",
  inflation: "bg-white dark:bg-[var(--surface-2)] text-amber-600 dark:text-amber-400",
  policyRate: "bg-white dark:bg-[var(--surface-2)] text-sky-600 dark:text-sky-400",
  realRate: "bg-white dark:bg-[var(--surface-2)] text-indigo-600 dark:text-indigo-400",
  yield10Y: "bg-white dark:bg-[var(--surface-2)] text-purple-600 dark:text-purple-400",
  gdpNominal: "bg-white dark:bg-[var(--surface-2)] text-amber-500 dark:text-amber-300",
  debtToGDP: "bg-white dark:bg-[var(--surface-2)] text-rose-600 dark:text-rose-400",
};

export const COMPARISON_METRIC_KEYS: ComparisonMetricKey[] = [
  "gdpGrowth",
  "inflation",
  "policyRate",
  "realRate",
  "yield10Y",
  "gdpNominal",
  "debtToGDP",
];

// Radar comparison colors
const RADAR_COLORS = [
  { stroke: "#38bdf8", fill: "#38bdf8", name: "Sky" },
  { stroke: "#f59e0b", fill: "#f59e0b", name: "Amber" },
  { stroke: "#10b981", fill: "#10b981", name: "Emerald" },
  { stroke: "#ec4899", fill: "#ec4899", name: "Pink" },
];

const PRESET_GROUPS = [
  { id: "g4", label: "G4 Powers", isos: ["USA", "CHN", "DEU", "JPN"] },
  { id: "atlantic", label: "Transatlantic", isos: ["USA", "GBR", "DEU", "FRA"] },
  { id: "pacific", label: "Pacific Rim", isos: ["USA", "CHN", "JPN", "AUS"] },
  { id: "em_giants", label: "EM Giants", isos: ["IND", "BRA", "IDN", "MEX"] },
];

interface MacroBenchmarkVisualizerProps {
  profiles: CountryMacroProfile[];
}

export default function MacroBenchmarkVisualizer({ profiles }: MacroBenchmarkVisualizerProps) {
  const [mounted, setMounted] = useState(false);
  // Default to the Benchmark Bars mode (capped at Top 15)
  const [mode, setMode] = useState<VisualizerMode>("barchart");
  const [metricKey, setMetricKey] = useState<ComparisonMetricKey>("gdpGrowth");
  const [peerGroup, setPeerGroup] = useState<PeerGroupFilter>("all");
  // Default cap at 15 for optimal legibility
  const [peerLimit, setPeerLimit] = useState<PeerLimitOption>("top15");
  const [searchFilter, setSearchFilter] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  // Anchor for relative divergence mode
  const [anchorIso, setAnchorIso] = useState<string>("USA");

  // Radar selected sovereigns (2 to 4 countries)
  const [radarSelectedIsos, setRadarSelectedIsos] = useState<string[]>(["USA", "CHN", "DEU", "JPN"]);

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  useEffect(() => {
    setMounted(true);
  }, []);

  // Left / Right arrow shortcut navigation: cycles through all 7 comparison metrics
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        const curr = COMPARISON_METRIC_KEYS.indexOf(metricKey);
        const next = curr === -1 || curr === COMPARISON_METRIC_KEYS.length - 1 ? 0 : curr + 1;
        setMetricKey(COMPARISON_METRIC_KEYS[next]);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const curr = COMPARISON_METRIC_KEYS.indexOf(metricKey);
        const prev = curr <= 0 ? COMPARISON_METRIC_KEYS.length - 1 : curr - 1;
        setMetricKey(COMPARISON_METRIC_KEYS[prev]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [metricKey]);

  const cfg = METRIC_CONFIGS[metricKey];

  // 1. Peer Group Filtering
  const filteredProfiles = useMemo(() => {
    let list = [...profiles];

    if (peerGroup === "g10") {
      list = list.filter((p) => G10_ISO.has(p.iso3));
    } else if (peerGroup === "em") {
      list = list.filter((p) => !G10_ISO.has(p.iso3));
    } else if (peerGroup === "americas") {
      list = list.filter((p) => p.region === "Americas");
    } else if (peerGroup === "europe") {
      list = list.filter((p) => p.region === "Europe");
    } else if (peerGroup === "apac") {
      list = list.filter((p) => p.region === "Asia-Pacific");
    }

    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.iso3.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q)
      );
    }

    return list;
  }, [profiles, peerGroup, searchFilter]);

  // 2. Statistical Aggregations for HUD
  const stats = useMemo(() => {
    if (!filteredProfiles.length) {
      return { median: 0, highest: null, lowest: null, spread: 0, totalGdp: 0 };
    }
    const values = filteredProfiles.map((p) => cfg.extract(p)).sort((a, b) => a - b);
    const midIdx = Math.floor(values.length / 2);
    const median =
      values.length % 2 !== 0 ? values[midIdx] : (values[midIdx - 1] + values[midIdx]) / 2;

    const sortedByVal = [...filteredProfiles].sort((a, b) => cfg.extract(b) - cfg.extract(a));
    const highest = sortedByVal[0];
    const lowest = sortedByVal[sortedByVal.length - 1];
    const spread = cfg.extract(highest) - cfg.extract(lowest);
    const totalGdp = filteredProfiles.reduce((sum, p) => sum + p.gdpNominal.value, 0);

    return { median, highest, lowest, spread, totalGdp };
  }, [filteredProfiles, cfg]);

  // 3. Recharts BarChart Data (Respecting Top 15 Cap)
  const barChartData = useMemo(() => {
    let list = [...filteredProfiles].sort((a, b) => {
      const va = cfg.extract(a);
      const vb = cfg.extract(b);
      return sortOrder === "desc" ? vb - va : va - vb;
    });

    if (peerLimit === "top15") {
      list = list.slice(0, 15);
    } else if (peerLimit === "top25") {
      list = list.slice(0, 25);
    } else if (peerLimit === "top50") {
      list = list.slice(0, 50);
    }

    return list.map((p, idx) => {
      const val = cfg.extract(p);
      const spread = val - stats.median;
      return {
        iso3: p.iso3,
        name: p.name,
        flag: p.flag,
        displayName: `${p.flag} ${p.iso3}`,
        value: Number(val.toFixed(2)),
        formattedValue: cfg.format(val),
        spread: Number(spread.toFixed(2)),
        formattedSpread: cfg.formatSpread(spread),
        region: p.region,
        rank: idx + 1,
      };
    });
  }, [filteredProfiles, cfg, sortOrder, stats.median, peerLimit]);

  // 4. Anchor Sovereign for Relative Spread Mode
  const anchorProfile = useMemo(() => {
    return profiles.find((p) => p.iso3 === anchorIso) || profiles[0];
  }, [profiles, anchorIso]);

  const anchorValue = useMemo(() => {
    if (anchorIso === "MEDIAN") return stats.median;
    return anchorProfile ? cfg.extract(anchorProfile) : 0;
  }, [anchorIso, anchorProfile, cfg, stats.median]);

  // 5. Divergence Spreads List (Zero-Centered Relative Value)
  const divergenceData = useMemo(() => {
    let list = filteredProfiles.map((p) => {
      const val = cfg.extract(p);
      const spread = val - anchorValue;
      return {
        profile: p,
        val,
        spread,
      };
    });

    // Sort by absolute spread or value
    list.sort((a, b) => b.val - a.val);

    if (peerLimit === "top15") {
      list = list.slice(0, 15);
    } else if (peerLimit === "top25") {
      list = list.slice(0, 25);
    } else if (peerLimit === "top50") {
      list = list.slice(0, 50);
    }

    return list;
  }, [filteredProfiles, cfg, anchorValue, peerLimit]);

  const maxAbsSpread = useMemo(() => {
    const vals = divergenceData.map((d) => Math.abs(d.spread));
    return Math.max(...vals, 0.01);
  }, [divergenceData]);

  // 6. Recharts Radar Multi-Axis Data
  const radarComparisonData = useMemo(() => {
    const selectedProfiles = radarSelectedIsos
      .map((iso) => profiles.find((p) => p.iso3 === iso))
      .filter(Boolean) as CountryMacroProfile[];

    const axes = [
      {
        axis: "Growth Momentum",
        fullName: "Real GDP Growth (YoY)",
        calc: (p: CountryMacroProfile) => Math.max(5, Math.min(100, ((p.gdpGrowthYoY.value - -2) / 10) * 100)),
        rawFormat: (p: CountryMacroProfile) => `${p.gdpGrowthYoY.value > 0 ? "+" : ""}${p.gdpGrowthYoY.value}%`,
      },
      {
        axis: "Price Stability",
        fullName: "Inflation Stability (Target 2% Band)",
        calc: (p: CountryMacroProfile) => {
          const dev = Math.abs(p.inflationCPI.value - 2.0);
          return Math.max(5, Math.min(100, 100 - dev * 15));
        },
        rawFormat: (p: CountryMacroProfile) => `${p.inflationCPI.value}% CPI`,
      },
      {
        axis: "Carry Appeal",
        fullName: "Real Policy Rate (Nominal − CPI)",
        calc: (p: CountryMacroProfile) => {
          const real = p.policyRate.value - p.inflationCPI.value;
          return Math.max(5, Math.min(100, ((real - -4) / 10) * 100));
        },
        rawFormat: (p: CountryMacroProfile) => {
          const r = p.policyRate.value - p.inflationCPI.value;
          return `${r > 0 ? "+" : ""}${r.toFixed(1)}% Real`;
        },
      },
      {
        axis: "Sovereign Yield",
        fullName: "10-Year Bond Risk-Free Rate",
        calc: (p: CountryMacroProfile) => Math.max(5, Math.min(100, (p.sovereign10YYield.value / 8) * 100)),
        rawFormat: (p: CountryMacroProfile) => `${p.sovereign10YYield.value}% Yield`,
      },
      {
        axis: "Fiscal Solvency",
        fullName: "Debt Health (Inverse Debt/GDP)",
        calc: (p: CountryMacroProfile) => Math.max(10, Math.min(100, 130 - p.debtToGDP.value * 0.7)),
        rawFormat: (p: CountryMacroProfile) => `${p.debtToGDP.value}% Debt/GDP`,
      },
      {
        axis: "Employment Strength",
        fullName: "Labor Health (Inverse Unemp)",
        calc: (p: CountryMacroProfile) => Math.max(10, Math.min(100, 105 - p.unemploymentRate.value * 7.5)),
        rawFormat: (p: CountryMacroProfile) => `${p.unemploymentRate.value}% Unemp`,
      },
    ];

    const radarPoints = axes.map((a) => {
      const point: Record<string, string | number> = { axis: a.axis, fullName: a.fullName };
      selectedProfiles.forEach((p) => {
        point[p.iso3] = Math.round(a.calc(p));
        point[`${p.iso3}_raw`] = a.rawFormat(p);
      });
      return point;
    });

    return { radarPoints, selectedProfiles, axes };
  }, [radarSelectedIsos, profiles]);

  const toggleRadarIso = (iso: string) => {
    if (radarSelectedIsos.includes(iso)) {
      if (radarSelectedIsos.length > 2) {
        setRadarSelectedIsos(radarSelectedIsos.filter((i) => i !== iso));
      }
    } else {
      if (radarSelectedIsos.length < 4) {
        setRadarSelectedIsos([...radarSelectedIsos, iso]);
      } else {
        setRadarSelectedIsos([...radarSelectedIsos.slice(1), iso]);
      }
    }
  };

  return (
    <div className="w-full space-y-3 font-sans select-text">
      {/* ─────────────────────────────────────────────────────────────
          1. BENCHMARK COCKPIT HEADER CONTROLS
          ───────────────────────────────────────────────────────────── */}
      <div className="wows-card p-2.5 sm:p-3 rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2 border-b border-[var(--line)]">
          {/* Header Title */}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-black uppercase tracking-wider text-[var(--text-primary)]">
                SOVEREIGN BENCHMARK VISUALIZER
              </span>
              <span className="text-[8px] font-mono px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded font-bold">
                COMP • INSTITUTIONAL
              </span>
            </div>
            <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
              {cfg.description} • Viewing {barChartData.length} sovereigns
            </p>
          </div>

          {/* Visualizer Mode Switcher (4 Focused Graphical Views) */}
          <div className="w-full lg:w-auto flex flex-col sm:flex-row sm:items-center gap-1.5 self-start lg:self-auto shrink-0">
            <span className="text-[9px] font-mono text-[var(--text-muted)] uppercase tracking-wider hidden sm:inline mr-1">
              VIEW:
            </span>
            <nav className="grid grid-cols-2 lg:flex items-center gap-1 bg-[var(--surface-2)]/60 border border-[var(--line)] p-1 sm:p-0.5 rounded-none sm:rounded-xl w-full lg:w-auto">
              <button
                type="button"
                onClick={() => setMode("barchart")}
                className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1 text-[10px] sm:text-[10.5px] font-mono rounded-none sm:rounded-lg transition-all whitespace-nowrap cursor-pointer focus:outline-none font-bold ${
                  mode === "barchart"
                    ? "bg-[var(--surface-1)] text-sky-600 dark:text-sky-400 shadow-sm border border-sky-500/40 font-black"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/40 dark:hover:bg-white/5"
                }`}
              >
                <BarChart3 className={`h-3.5 w-3.5 sm:h-3 sm:w-3 shrink-0 ${mode === "barchart" ? "text-sky-500" : "text-[var(--text-muted)]"}`} />
                <span>Benchmark Bars</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("radar")}
                className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1 text-[10px] sm:text-[10.5px] font-mono rounded-none sm:rounded-lg transition-all whitespace-nowrap cursor-pointer focus:outline-none font-bold ${
                  mode === "radar"
                    ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 shadow-sm border border-amber-500/40 font-black"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/40 dark:hover:bg-white/5"
                }`}
              >
                <Compass className={`h-3.5 w-3.5 sm:h-3 sm:w-3 shrink-0 ${mode === "radar" ? "text-amber-500" : "text-[var(--text-muted)]"}`} />
                <span><span className="hidden sm:inline">Macro Radar (Spider)</span><span className="sm:hidden">Macro Radar</span></span>
              </button>

              <button
                type="button"
                onClick={() => setMode("scatter")}
                className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1 text-[10px] sm:text-[10.5px] font-mono rounded-none sm:rounded-lg transition-all whitespace-nowrap cursor-pointer focus:outline-none font-bold ${
                  mode === "scatter"
                    ? "bg-[var(--surface-1)] text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-500/40 font-black"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/40 dark:hover:bg-white/5"
                }`}
              >
                <Globe2 className={`h-3.5 w-3.5 sm:h-3 sm:w-3 shrink-0 ${mode === "scatter" ? "text-emerald-500" : "text-[var(--text-muted)]"}`} />
                <span><span className="hidden sm:inline">Global Bubble Atlas</span><span className="sm:hidden">Bubble Atlas</span></span>
              </button>

              <button
                type="button"
                onClick={() => setMode("divergence")}
                className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1 text-[10px] sm:text-[10.5px] font-mono rounded-none sm:rounded-lg transition-all whitespace-nowrap cursor-pointer focus:outline-none font-bold ${
                  mode === "divergence"
                    ? "bg-[var(--surface-1)] text-purple-600 dark:text-purple-400 shadow-sm border border-purple-500/40 font-black"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/40 dark:hover:bg-white/5"
                }`}
              >
                <TrendingUp className={`h-3.5 w-3.5 sm:h-3 sm:w-3 shrink-0 ${mode === "divergence" ? "text-purple-500" : "text-[var(--text-muted)]"}`} />
                <span>Spread vs Anchor</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Indicator Buttons & Peer Controls */}
        <div className="flex flex-col gap-2 pt-1 w-full">
          {/* Indicator Selector (Clean edge-to-edge scroll strip with header) */}
          <div className="flex flex-col gap-1 w-full">
            <div className="flex items-center justify-between text-[9px] font-mono text-[var(--text-muted)] w-full">
              <span className="uppercase tracking-wider font-bold">METRIC INDICATOR:</span>
              <span className="text-[8px] opacity-75 sm:hidden font-mono flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                <span>9 Indicators • Swipe →</span>
              </span>
            </div>
            <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth touch-pan-x bg-[var(--surface-2)]/60 border border-[var(--line)] p-1 sm:p-0.5 rounded-none sm:rounded-lg w-full">
              {(Object.keys(METRIC_CONFIGS) as ComparisonMetricKey[]).map((key) => {
                const active = metricKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMetricKey(key)}
                    className={`px-3 py-2 sm:px-2 sm:py-0.5 text-[9.5px] sm:text-[8.5px] font-mono rounded-none sm:rounded-md transition-all whitespace-nowrap cursor-pointer focus:outline-none shrink-0 font-bold ${
                      active
                        ? `${METRIC_ACTIVE_STYLES[key]} shadow-sm font-black border border-current/30`
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/40 dark:hover:bg-white/5"
                    }`}
                  >
                    {METRIC_CONFIGS[key].shortLabel}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Scope, Limit Caps & Search Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 w-full pt-1 sm:pt-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
              {/* Display Limit Cap */}
              {(mode === "barchart" || mode === "scatter" || mode === "divergence") && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 bg-[var(--surface-2)]/80 p-1 sm:p-0.5 rounded-none sm:rounded border border-[var(--line)] text-[9px] font-mono w-full sm:w-auto">
                  <span className="px-1 text-[8px] text-[var(--text-muted)] uppercase font-bold shrink-0">
                    DISPLAY:
                  </span>
                  <div className="grid grid-cols-4 sm:flex gap-1 w-full sm:w-auto">
                    {(
                      [
                        { id: "top15", label: "Top 15" },
                        { id: "top25", label: "Top 25" },
                        { id: "top50", label: "Top 50" },
                        { id: "all", label: `All (${filteredProfiles.length})` },
                      ] as Array<{ id: PeerLimitOption; label: string }>
                    ).map((limit) => (
                      <button
                        key={limit.id}
                        type="button"
                        onClick={() => setPeerLimit(limit.id)}
                        className={`py-1.5 sm:py-0.5 px-2 text-center rounded-none sm:rounded transition-all cursor-pointer font-bold ${
                          peerLimit === limit.id
                            ? "bg-amber-500 text-neutral-950 font-black shadow-xs"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {limit.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Peer Scope Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 bg-[var(--surface-2)]/60 p-1 sm:p-0.5 rounded-none sm:rounded border border-[var(--line)] text-[9px] font-mono w-full sm:w-auto">
                <span className="px-1 text-[8px] text-[var(--text-muted)] uppercase font-bold shrink-0">
                  PEERS:
                </span>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth w-full sm:w-auto">
                  {(
                    [
                      { id: "all", label: "Global" },
                      { id: "g10", label: "G10" },
                      { id: "em", label: "EM" },
                      { id: "americas", label: "Americas" },
                      { id: "europe", label: "Europe" },
                      { id: "apac", label: "APAC" },
                    ] as Array<{ id: PeerGroupFilter; label: string }>
                  ).map((scope) => (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => setPeerGroup(scope.id)}
                      className={`py-1.5 sm:py-0.5 px-2.5 sm:px-2 rounded-none sm:rounded transition-all cursor-pointer shrink-0 whitespace-nowrap font-bold ${
                        peerGroup === scope.id
                          ? "bg-amber-500 text-neutral-950 font-black shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {scope.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-32">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search sovereign..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-7 pr-2 py-1.5 sm:py-0.5 text-[9.5px] font-mono bg-[var(--surface-2)] border border-[var(--line)] rounded-none sm:rounded focus:outline-none focus:border-amber-500 text-[var(--text-primary)]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. STATISTICAL TELEMETRY HUD
          ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 font-mono px-2 sm:px-0">
        <div className="p-2 sm:p-2.5 rounded-none sm:rounded-lg border border-[var(--line)] bg-[var(--surface-1)]">
          <div className="text-[8.5px] text-[var(--text-muted)] uppercase font-bold flex items-center justify-between">
            <span>BENCHMARK MEDIAN</span>
            <span className="text-[7.5px] px-1 bg-[var(--surface-2)] text-[var(--text-muted)] rounded">50TH %ILE</span>
          </div>
          <div className="text-sm sm:text-base font-black text-amber-600 dark:text-amber-400 mt-1">
            {cfg.format(stats.median)}
          </div>
          <div className="text-[8.5px] text-[var(--text-muted)] mt-0.5">
            Cross-border baseline
          </div>
        </div>

        <div className="p-2 sm:p-2.5 rounded-none sm:rounded-lg border border-[var(--line)] bg-[var(--surface-1)]">
          <div className="text-[8.5px] text-[var(--text-muted)] uppercase font-bold flex items-center justify-between">
            <span>MAX OUTPERFORMER</span>
            <span className="text-[7.5px] px-1 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded">HIGH</span>
          </div>
          <div className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-1 truncate">
            {stats.highest?.flag} {stats.highest?.iso3} {stats.highest ? cfg.format(cfg.extract(stats.highest)) : "-"}
          </div>
          <div className="text-[8.5px] text-[var(--text-muted)] mt-0.5 truncate">
            {stats.highest?.name}
          </div>
        </div>

        <div className="p-2 sm:p-2.5 rounded-none sm:rounded-lg border border-[var(--line)] bg-[var(--surface-1)]">
          <div className="text-[8.5px] text-[var(--text-muted)] uppercase font-bold flex items-center justify-between">
            <span>MIN LAGGARD</span>
            <span className="text-[7.5px] px-1 bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded">LOW</span>
          </div>
          <div className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-1 truncate">
            {stats.lowest?.flag} {stats.lowest?.iso3} {stats.lowest ? cfg.format(cfg.extract(stats.lowest)) : "-"}
          </div>
          <div className="text-[8.5px] text-[var(--text-muted)] mt-0.5 truncate">
            {stats.lowest?.name}
          </div>
        </div>

        <div className="p-2 sm:p-2.5 rounded-none sm:rounded-lg border border-[var(--line)] bg-[var(--surface-1)]">
          <div className="text-[8.5px] text-[var(--text-muted)] uppercase font-bold flex items-center justify-between">
            <span>GLOBAL DISPERSION</span>
            <span className="text-[7.5px] px-1 bg-[var(--surface-2)] text-[var(--text-muted)] rounded">SPREAD</span>
          </div>
          <div className="text-sm sm:text-base font-black text-[var(--text-primary)] mt-1">
            {cfg.format(stats.spread)}
          </div>
          <div className="text-[8.5px] text-[var(--text-muted)] mt-0.5">
            Inter-country policy gap
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. MAIN VISUALIZATION ENGINES
          ───────────────────────────────────────────────────────────── */}

      {/* VIEW 1: BENCHMARK BARCHART (CAPPED AT 15 BY DEFAULT) */}
      {mode === "barchart" && (
        <div className="wows-card p-2.5 sm:p-3 rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-[var(--text-primary)]">
                SOVEREIGN BENCHMARK RANKING ({cfg.label})
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 bg-sky-500/15 text-sky-700 dark:text-sky-300 rounded font-bold">
                Showing {barChartData.length} Sovereigns • Median: {cfg.format(stats.median)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[9px] font-mono">
              <button
                type="button"
                onClick={() => setSortOrder(sortOrder === "desc" ? "asc" : "desc")}
                className="neu-inset-sm px-2 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-primary)] cursor-pointer flex items-center gap-1"
              >
                <span>Order: {sortOrder === "desc" ? "High → Low" : "Low → High"}</span>
              </button>
            </div>
          </div>

          {/* Recharts Horizontal Bar Chart */}
          <div
            className="w-full overflow-y-auto pr-1"
            style={{
              height: `${Math.min(620, Math.max(420, barChartData.length * 28 + 40))}px`,
            }}
          >
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barChartData}
                  layout="vertical"
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke={isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)"}
                  />
                  <XAxis
                    type="number"
                    stroke="var(--text-muted)"
                    fontSize={10}
                    fontFamily="monospace"
                    tickFormatter={(v) => `${v}${cfg.unit}`}
                  />
                  <YAxis
                    dataKey="displayName"
                    type="category"
                    stroke="var(--text-muted)"
                    fontSize={10}
                    fontFamily="monospace"
                    width={85}
                  />
                  <RechartsTooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="p-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-1)] shadow-xl font-mono text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                            <span className="text-base">{d.flag}</span>
                            <span>{d.name} ({d.iso3})</span>
                            <span className="text-[9px] text-[var(--text-muted)]">#{d.rank}</span>
                          </div>
                          <div className="text-sm font-black text-amber-500">
                            {cfg.shortLabel}: {d.formattedValue}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            Spread vs Median:{" "}
                            <span
                              className={
                                d.spread >= 0
                                  ? "text-emerald-500 font-bold"
                                  : "text-rose-500 font-bold"
                              }
                            >
                              {d.formattedSpread}
                            </span>
                          </div>
                          <div className="text-[9px] text-[var(--text-muted)]">Region: {d.region}</div>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine
                    x={stats.median}
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    label={{
                      value: `Median: ${cfg.format(stats.median)}`,
                      fill: "#f59e0b",
                      fontSize: 10,
                      position: "top",
                    }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {barChartData.map((entry) => {
                      const isAbove = entry.value >= stats.median;
                      const color =
                        cfg.higherIsBetter === true
                          ? isAbove
                            ? "#10b981"
                            : "#f43f5e"
                          : cfg.higherIsBetter === false
                          ? isAbove
                            ? "#f43f5e"
                            : "#10b981"
                          : "#38bdf8";

                      return <Cell key={`cell-${entry.iso3}`} fill={color} fillOpacity={0.85} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: BLOOMBERG ECWB MULTI-SOVEREIGN MACRO RADAR (SPIDER) */}
      {mode === "radar" && (
        <div className="wows-card p-2.5 sm:p-3 rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-[var(--text-primary)]">
                  HEAD-TO-HEAD MACRO HEALTH RADAR (6 PILLARS)
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded font-bold">
                  {radarComparisonData.selectedProfiles.length} Sovereigns Selected
                </span>
              </div>
              <p className="text-[9.5px] font-mono text-[var(--text-muted)]">
                Normalized scores (0-100) across Growth, Inflation Stability, Real Yield, Duration, Solvency & Labor
              </p>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1">
              <span className="text-[8.5px] font-mono text-[var(--text-muted)] uppercase font-bold mr-1">
                PRESETS:
              </span>
              {PRESET_GROUPS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setRadarSelectedIsos(preset.isos)}
                  className="neu-inset-sm px-2 py-0.5 text-[9px] font-mono rounded bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-[var(--text-primary)] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Comparing Tags */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[var(--surface-2)]/40 p-2 rounded-lg border border-[var(--line)]">
            <span className="text-[8.5px] font-mono text-[var(--text-muted)] uppercase font-bold mr-1">
              COMPARING:
            </span>
            {radarComparisonData.selectedProfiles.map((p, idx) => {
              const color = RADAR_COLORS[idx % RADAR_COLORS.length];
              return (
                <span
                  key={p.iso3}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--surface-1)] border shadow-xs"
                  style={{ borderColor: color.stroke, color: color.stroke }}
                >
                  <span>{p.flag}</span>
                  <span>{p.name} ({p.iso3})</span>
                  {radarSelectedIsos.length > 2 && (
                    <button
                      type="button"
                      onClick={() => toggleRadarIso(p.iso3)}
                      className="hover:opacity-75 cursor-pointer ml-0.5"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </span>
              );
            })}

            {/* Add Country */}
            {radarSelectedIsos.length < 4 && (
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    toggleRadarIso(e.target.value);
                    e.target.value = "";
                  }
                }}
                defaultValue=""
                className="bg-[var(--surface-1)] text-[9.5px] font-mono border border-[var(--line)] rounded px-1.5 py-0.5 text-[var(--text-muted)] outline-none cursor-pointer"
              >
                <option value="" disabled>+ Add Country</option>
                {profiles
                  .filter((p) => !radarSelectedIsos.includes(p.iso3))
                  .map((p) => (
                    <option key={p.iso3} value={p.iso3}>
                      {p.flag} {p.name} ({p.iso3})
                    </option>
                  ))}
              </select>
            )}
          </div>

          {/* Radar Chart & Breakdown Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            {/* The Radar Chart (7 Cols) */}
            <div className="lg:col-span-7 h-[380px] sm:h-[420px] w-full flex items-center justify-center relative">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarComparisonData.radarPoints}>
                    <PolarGrid stroke={isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)"} />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: isDark ? "#cbd5e1" : "#334155", fontSize: 10, fontFamily: "monospace" }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: "var(--text-muted)", fontSize: 8 }}
                    />
                    {radarComparisonData.selectedProfiles.map((p, idx) => {
                      const color = RADAR_COLORS[idx % RADAR_COLORS.length];
                      return (
                        <Radar
                          key={p.iso3}
                          name={`${p.flag} ${p.name}`}
                          dataKey={p.iso3}
                          stroke={color.stroke}
                          fill={color.fill}
                          fillOpacity={0.25}
                          strokeWidth={2}
                        />
                      );
                    })}
                    <RechartsTooltip
                      contentStyle={{
                        background: isDark ? "#0f172a" : "#ffffff",
                        borderColor: "var(--line)",
                        borderRadius: "8px",
                        fontSize: "11px",
                        fontFamily: "monospace",
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Pillar Breakdown (5 Cols) */}
            <div className="lg:col-span-5 space-y-2 font-mono text-xs">
              <div className="p-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/30 space-y-2">
                <div className="text-[10px] uppercase font-bold text-[var(--text-primary)] pb-1 border-b border-[var(--line)]">
                  RADAR PILLAR BREAKDOWN
                </div>
                <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                  {radarComparisonData.axes.map((ax) => (
                    <div
                      key={ax.axis}
                      className="p-1.5 rounded bg-[var(--surface-1)] border border-[var(--line)] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold text-[var(--text-primary)]">
                        <span>{ax.axis}</span>
                        <span className="text-[8px] text-[var(--text-muted)]">{ax.fullName}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                        {radarComparisonData.selectedProfiles.map((p, idx) => {
                          const color = RADAR_COLORS[idx % RADAR_COLORS.length];
                          const score = Math.round(ax.calc(p));
                          return (
                            <div
                              key={p.iso3}
                              className="px-1.5 py-1 rounded bg-[var(--surface-2)]/50 border border-[var(--line)] text-center"
                            >
                              <div className="text-[8px] text-[var(--text-muted)] flex items-center justify-center gap-1">
                                <span>{p.flag}</span>
                                <span style={{ color: color.stroke }} className="font-bold">
                                  {p.iso3}
                                </span>
                              </div>
                              <div className="text-[11px] font-black text-[var(--text-strong)] mt-0.5">
                                {score} <span className="text-[8px] text-[var(--text-muted)]">/100</span>
                              </div>
                              <div className="text-[7.5px] text-[var(--text-muted)] truncate mt-0.5">
                                {ax.rawFormat(p)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: GLOBAL SOVEREIGN BUBBLE MAP (PRECISE PROPORTIONAL SYMBOLS) */}
      {mode === "scatter" && (
        <PhillipsCycleBubbleChart
          profiles={filteredProfiles}
          peerLimit={peerLimit}
          searchFilter={searchFilter}
          peerGroup={peerGroup}
          isDark={isDark}
        />
      )}

      {/* VIEW 4: ZERO-CENTERED RELATIVE VALUE SPREAD ENGINE (REPLACED ECMX TABLE) */}
      {mode === "divergence" && (
        <div className="wows-card p-2.5 sm:p-3 rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-[var(--text-primary)]">
                RELATIVE DIVERGENCE SPREAD ENGINE ({cfg.label})
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded font-bold">
                Anchor: {anchorIso === "MEDIAN" ? "Peer Median" : `${anchorProfile.flag} ${anchorProfile.iso3} (${cfg.format(anchorValue)})`}
              </span>
            </div>

            {/* Anchor Selector */}
            <div className="flex items-center justify-between sm:justify-start gap-1.5 bg-[var(--surface-2)]/60 px-2 py-1 sm:py-0.5 rounded-none sm:rounded border border-[var(--line)] w-full sm:w-auto">
              <span className="text-[8.5px] font-mono text-[var(--text-muted)] uppercase font-bold">
                BENCHMARK ANCHOR:
              </span>
              <select
                value={anchorIso}
                onChange={(e) => setAnchorIso(e.target.value)}
                aria-label="Select benchmark anchor sovereign"
                className="bg-transparent text-[9.5px] font-mono font-bold text-amber-600 dark:text-amber-400 outline-none cursor-pointer"
              >
                <option value="USA">🇺🇸 United States (USA)</option>
                <option value="DEU">🇩🇪 Germany (DEU)</option>
                <option value="JPN">🇯🇵 Japan (JPN)</option>
                <option value="CHN">🇨🇳 China (CHN)</option>
                <option value="GBR">🇬🇧 United Kingdom (GBR)</option>
                <option value="MEDIAN">✦ Cross-Sovereign Median</option>
              </select>
            </div>
          </div>

          {/* Divergence Bar Rows */}
          <div className="space-y-1 sm:space-y-1.5 max-h-[580px] overflow-y-auto pr-0.5 sm:pr-1">
            {divergenceData.map((item, idx) => {
              const { profile: p, val, spread } = item;
              const isAnchor = p.iso3 === anchorIso;
              const isPositive = spread >= 0;
              const barWidthPercent = Math.min(48, (Math.abs(spread) / maxAbsSpread) * 48);

              return (
                <div
                  key={p.iso3}
                  className={`group flex items-center text-xs font-mono p-1 sm:p-1.5 rounded-none sm:rounded-lg border transition-all ${
                    isAnchor
                      ? "bg-amber-500/10 border-amber-500/40"
                      : "bg-[var(--surface-2)]/30 border-[var(--line)] hover:bg-[var(--surface-2)]/60"
                  }`}
                >
                  {/* Left: Rank, Flag, Country Name */}
                  <div className="w-28 sm:w-44 shrink-0 flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <span className="w-4 sm:w-5 text-[8.5px] sm:text-[9px] text-[var(--text-muted)] font-bold text-right shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-xs sm:text-sm shrink-0">{p.flag}</span>
                    <div className="truncate min-w-0 pr-1">
                      <div className="font-bold text-[10px] sm:text-[11px] text-[var(--text-primary)] truncate">
                        {p.name}
                      </div>
                      <div className="text-[7.5px] sm:text-[8px] text-[var(--text-muted)] uppercase truncate">
                        {p.iso3}
                        <span className="hidden sm:inline"> • {p.region}</span>
                      </div>
                    </div>
                  </div>

                  {/* Absolute Value */}
                  <div className="w-12 sm:w-20 shrink-0 text-right font-black text-[10px] sm:text-[11px] text-[var(--text-primary)] pr-1 sm:pr-2">
                    {cfg.format(val)}
                  </div>

                  {/* Center Zero-Divided Divergence Graphic Track (Thin & elongated on mobile, original on desktop) */}
                  <div className="flex-1 h-2 sm:h-5 relative flex items-center px-0.5 sm:px-1 bg-[var(--surface-2)]/60 sm:bg-[var(--surface-1)] border border-[var(--line)] rounded-full sm:rounded overflow-hidden mx-1 sm:mx-0">
                    {/* Zero Anchor Divider Line */}
                    <div className="absolute left-1/2 top-0 bottom-0 w-[1px] sm:w-[1.5px] bg-[var(--text-muted)]/50 z-10" />

                    {/* Negative Bar (left of zero) */}
                    {!isPositive && !isAnchor && (
                      <div
                        className="absolute right-1/2 h-1.5 sm:h-3.5 rounded-l-full sm:rounded-l bg-rose-500 transition-all duration-300"
                        style={{ width: `${Math.max(barWidthPercent, 2)}%` }}
                      />
                    )}

                    {/* Positive Bar (right of zero) */}
                    {isPositive && !isAnchor && (
                      <div
                        className="absolute left-1/2 h-1.5 sm:h-3.5 rounded-r-full sm:rounded-r bg-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.max(barWidthPercent, 2)}%` }}
                      />
                    )}

                    {/* Anchor Marker */}
                    {isAnchor && (
                      <>
                        <div className="absolute left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.9)] z-20 sm:hidden" />
                        <div className="absolute left-1/2 -translate-x-1/2 px-2 py-0.5 bg-amber-500 text-neutral-950 font-black text-[8px] rounded z-20 shadow-xs hidden sm:block">
                          BENCHMARK ANCHOR
                        </div>
                      </>
                    )}
                  </div>

                  {/* Right: Spread Delta Badge */}
                  <div className="w-16 sm:w-24 shrink-0 text-right pl-1 sm:pl-2">
                    {isAnchor ? (
                      <span className="text-[8.5px] sm:text-[9px] font-black text-amber-600 dark:text-amber-400">
                        0.0 (BASE)
                      </span>
                    ) : (
                      <span
                        className={`text-[9.5px] sm:text-[10px] font-black ${
                          isPositive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {cfg.formatSpread(spread)}
                      </span>
                    )}
                  </div>

                  {/* Dossier Link */}
                  <div className="w-6 shrink-0 text-center opacity-0 group-hover:opacity-100 transition-opacity hidden sm:block">
                    <Link
                      href={`/economy/${p.iso3.toLowerCase()}`}
                      prefetch={false}
                      className="text-[var(--text-muted)] hover:text-amber-500"
                      title={`Inspect ${p.name} Dossier`}
                    >
                      <ExternalLink className="h-3 w-3 inline" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
