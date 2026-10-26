"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  WORLD_COUNTRIES,
  WORLD_MAP_WIDTH,
  WORLD_MAP_HEIGHT,
} from "@/lib/markets/world-map";
import { CountryMacroProfile, MacroDataPoint } from "@/lib/macro/types";
import { ArrowRight, Sparkles } from "lucide-react";

export type MacroMetricType = "gdpGrowth" | "inflation" | "policyRate" | "debtToGDP";

interface MacroWorldMapProps {
  embedded?: boolean;
  profiles: CountryMacroProfile[];
  onCountrySelect?: (iso3: string) => void;
}

interface HoverState {
  name: string;
  iso3: string;
  value: string;
  metricLabel: string;
  x: number;
  y: number;
  profile?: CountryMacroProfile;
}

export interface MetricScaleTier {
  label: string;
  colorLight: string;
  colorDark: string;
  check: (val: number) => boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// VIBRANT, COOL & DIGESTIBLE CHOROPLETH COLOR ENGINE
// Order-Dashboard-Inspired Cool Palettes: Electric Cyan, Teal, Mint, Slate & Rose
// ─────────────────────────────────────────────────────────────────────────────
export const CHOROPLETH_CONFIG: Record<
  MacroMetricType,
  {
    label: string;
    short: string;
    tiers: MetricScaleTier[];
    extractPoint: (p: CountryMacroProfile) => MacroDataPoint<number>;
    extractValue: (p: CountryMacroProfile) => number;
    formatValue: (p: CountryMacroProfile) => string;
  }
> = {
  gdpGrowth: {
    label: "Real GDP Growth (YoY)",
    short: "GDP Growth",
    extractPoint: (p) => p.gdpGrowthYoY,
    extractValue: (p) => p.gdpGrowthYoY.value,
    formatValue: (p) =>
      p.gdpGrowthYoY.status === "not_available"
        ? "N/A"
        : `${p.gdpGrowthYoY.value > 0 ? "+" : ""}${p.gdpGrowthYoY.value.toFixed(1)}%`,
    tiers: [
      {
        label: ">5.0% (Boom)",
        colorLight: "#059669", // Vibrant Emerald Mint
        colorDark: "#10b981",
        check: (v) => v >= 5.0,
      },
      {
        label: "2.5–5.0% (Robust)",
        colorLight: "#0d9488", // Vivid Ocean Teal
        colorDark: "#14b8a6",
        check: (v) => v >= 2.5,
      },
      {
        label: "1.0–2.5% (Moderate)",
        colorLight: "#0284c7", // Cool Ocean Sky
        colorDark: "#38bdf8",
        check: (v) => v >= 1.0,
      },
      {
        label: "0.0–1.0% (Stalling)",
        colorLight: "#64748b", // Cool Slate Steel (Clean & Digestible, No Muddy Orange)
        colorDark: "#94a3b8",
        check: (v) => v >= 0.0,
      },
      {
        label: "<0.0% (Contraction)",
        colorLight: "#e11d48", // Crisp Crimson Rose
        colorDark: "#f43f5e",
        check: (v) => v < 0.0,
      },
    ],
  },

  inflation: {
    label: "CPI Inflation (Headline)",
    short: "Inflation",
    extractPoint: (p) => p.inflationCPI,
    extractValue: (p) => p.inflationCPI.value,
    formatValue: (p) =>
      p.inflationCPI.status === "not_available"
        ? "N/A"
        : `${p.inflationCPI.value.toFixed(1)}%`,
    tiers: [
      {
        label: "1.5–3.0% (Target Band)",
        colorLight: "#059669", // Cool Target Emerald
        colorDark: "#10b981",
        check: (v) => v >= 1.5 && v <= 3.0,
      },
      {
        label: "<1.5% (Disinflation)",
        colorLight: "#0284c7", // Cool Sky Blue
        colorDark: "#38bdf8",
        check: (v) => v < 1.5,
      },
      {
        label: "3.0–6.0% (Elevated)",
        colorLight: "#d97706", // Crisp Golden Amber
        colorDark: "#f59e0b",
        check: (v) => v > 3.0 && v <= 6.0,
      },
      {
        label: ">6.0% (High Pressure)",
        colorLight: "#e11d48", // Crisp Rose
        colorDark: "#f43f5e",
        check: (v) => v > 6.0,
      },
    ],
  },

  policyRate: {
    label: "Central Bank Policy Rate",
    short: "Rates",
    extractPoint: (p) => p.policyRate,
    extractValue: (p) => p.policyRate.value,
    formatValue: (p) =>
      p.policyRate.status === "not_available"
        ? "N/A"
        : `${p.policyRate.value.toFixed(2)}%`,
    tiers: [
      {
        label: "<2.0% (Accommodative)",
        colorLight: "#0284c7", // Cool Ocean Sky
        colorDark: "#38bdf8",
        check: (v) => v < 2.0,
      },
      {
        label: "2.0–4.0% (Neutral)",
        colorLight: "#2563eb", // Royal Electric Blue
        colorDark: "#60a5fa",
        check: (v) => v >= 2.0 && v < 4.0,
      },
      {
        label: "4.0–6.0% (Restrictive)",
        colorLight: "#4f46e5", // Deep Indigo
        colorDark: "#818cf8",
        check: (v) => v >= 4.0 && v < 6.0,
      },
      {
        label: ">6.0% (Hawkish/Tight)",
        colorLight: "#7c3aed", // Vibrant Violet/Purple
        colorDark: "#a855f7",
        check: (v) => v >= 6.0,
      },
    ],
  },

  debtToGDP: {
    label: "Public Debt / GDP",
    short: "Debt / GDP",
    extractPoint: (p) => p.debtToGDP,
    extractValue: (p) => p.debtToGDP.value,
    formatValue: (p) =>
      p.debtToGDP.status === "not_available"
        ? "N/A"
        : `${p.debtToGDP.value.toFixed(1)}% of GDP`,
    tiers: [
      {
        label: "<60% (Sustainable)",
        colorLight: "#059669", // Vibrant Emerald
        colorDark: "#10b981",
        check: (v) => v < 60,
      },
      {
        label: "60–90% (Moderate)",
        colorLight: "#0284c7", // Cool Ocean Blue
        colorDark: "#38bdf8",
        check: (v) => v >= 60 && v < 90,
      },
      {
        label: "90–120% (Elevated)",
        colorLight: "#6366f1", // Cool Indigo
        colorDark: "#818cf8",
        check: (v) => v >= 90 && v <= 120,
      },
      {
        label: ">120% (High Stress)",
        colorLight: "#e11d48", // Crisp Rose
        colorDark: "#f43f5e",
        check: (v) => v > 120,
      },
    ],
  },
};

/**
 * High-impact sovereign financial centers with land areas below the 1:110m polygon threshold.
 * Rendered at exact Miller-projected coordinates (2000×986) as interactive indicator anchors.
 */
const MICROSTATE_NODES = [
  { id: "SGP", name: "Singapore", x: 1577, y: 630, r: 4.5 },
  { id: "HKG", name: "Hong Kong", x: 1634, y: 511, r: 4.5 },
];

const GEO_MAP_METRICS: MacroMetricType[] = [
  "gdpGrowth",
  "inflation",
  "policyRate",
  "debtToGDP",
];

export default function MacroWorldMap({ profiles, onCountrySelect, embedded = false }: MacroWorldMapProps) {
  const [metric, setMetric] = useState<MacroMetricType>("gdpGrowth");
  const [hover, setHover] = useState<HoverState | null>(null);
  const [mounted, setMounted] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keyboard Left / Right arrow shortcut navigation: cycles through map metrics
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (embedded && !wrapperRef.current?.parentElement?.contains(document.activeElement)) return;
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
        const curr = GEO_MAP_METRICS.indexOf(metric);
        const next = curr === -1 || curr === GEO_MAP_METRICS.length - 1 ? 0 : curr + 1;
        setMetric(GEO_MAP_METRICS[next]);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const curr = GEO_MAP_METRICS.indexOf(metric);
        const prev = curr <= 0 ? GEO_MAP_METRICS.length - 1 : curr - 1;
        setMetric(GEO_MAP_METRICS[prev]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [metric, embedded]);

  const isDark = mounted ? resolvedTheme !== "light" : true;

  // Create fast ISO-3 map of profiles
  const profileMap = useMemo(() => {
    const map = new Map<string, CountryMacroProfile>();
    for (const p of profiles) {
      map.set(p.iso3, p);
    }
    return map;
  }, [profiles]);

  const activeMetricConfig = CHOROPLETH_CONFIG[metric];

  /**
   * Generates fill color for a country based on the active metric and theme.
   */
  const getCountryColor = useCallback(
    (iso3: string): string => {
      const profile = profileMap.get(iso3);
      if (!profile) {
        // Unmonitored clean porcelain slate / deep obsidian
        return isDark ? "#131823" : "#eef2f6";
      }

      const point = activeMetricConfig.extractPoint(profile);
      if (point.status === "not_available" || point.value === null || isNaN(point.value)) {
        return isDark ? "#131823" : "#eef2f6";
      }

      const val = activeMetricConfig.extractValue(profile);
      for (const tier of activeMetricConfig.tiers) {
        if (tier.check(val)) {
          return isDark ? tier.colorDark : tier.colorLight;
        }
      }

      return isDark ? "#1e293b" : "#cbd5e1";
    },
    [profileMap, activeMetricConfig, isDark]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const target = (e.target as Element).closest<SVGElement>("[data-iso]");
      const bounds = wrapperRef.current?.getBoundingClientRect();

      if (!target || !bounds) {
        setHover(null);
        return;
      }

      const iso3 = target.getAttribute("data-iso") ?? "";
      const name = target.getAttribute("data-name") ?? "";
      const profile = profileMap.get(iso3);

      let valStr = "Not Monitored";
      const metricLabel = activeMetricConfig.label;

      if (profile) {
        valStr = activeMetricConfig.formatValue(profile);
      }

      setHover({
        name,
        iso3,
        value: valStr,
        metricLabel,
        profile,
        x: e.clientX - bounds.left,
        y: e.clientY - bounds.top,
      });
    },
    [profileMap, activeMetricConfig]
  );

  const handleCountryClick = (iso3: string) => {
    if (onCountrySelect) {
      onCountrySelect(iso3);
      return;
    }
    const profile = profileMap.get(iso3);
    if (profile) {
      router.push(`/economy/${iso3.toLowerCase()}`);
    }
  };

  const METRIC_TABS: Array<{ id: MacroMetricType; short: string }> = [
    { id: "gdpGrowth", short: "GDP Growth" },
    { id: "inflation", short: "Inflation" },
    { id: "policyRate", short: "Rates" },
    { id: "debtToGDP", short: "Debt / GDP" },
  ];

  return (
    <div className={embedded ? "flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface-1" : "wows-card w-full overflow-hidden rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] transition-all select-none"}>
      {/* ─────────────────────────────────────────────────────────────
          1. MAP HEADER & METRIC TELEMETRY SWITCHER
      ───────────────────────────────────────────────────────────── */}
      {embedded ? <div className="flex h-9 shrink-0 items-center gap-2 border-b border-hairline px-2"><select aria-label="World map metric" value={metric} onChange={(event) => setMetric(event.target.value as MacroMetricType)} className="h-6 rounded border border-hairline bg-surface-1 px-1 text-[10px]">{METRIC_TABS.map((tab) => <option key={tab.id} value={tab.id}>{tab.short}</option>)}</select><span className="ml-auto text-[9px] text-text-muted">{profiles.length} sovereigns</span></div> : <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 border-b border-[var(--line)] bg-[var(--surface-2)]/30">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
          </span>
          <div className="flex items-center gap-1.5 font-mono">
            <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-cyan-500" />
              <span>GLOBAL CHOROPLETH RADAR</span>
            </span>
            <span className="text-[7.5px] font-mono px-1 py-0 bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)] rounded">
              GMAP
            </span>
          </div>
          <span className="hidden md:inline text-[9px] font-mono text-[var(--text-muted)] border-l border-[var(--line)] pl-2">
            {profiles.length} Monitored Sovereigns • Miller 2000×986 Projection
          </span>
        </div>

        {/* Metric Selector Buttons (Tactile Raised Pills with White Interior in Light Mode) */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
          {METRIC_TABS.map((t) => {
            const isActive = metric === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMetric(t.id)}
                className={`neu-ticker-box px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-none sm:rounded-lg text-[9px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-white dark:bg-[var(--surface-2)] text-amber-600 dark:text-amber-400 border border-amber-500/50 shadow-xs font-black ring-1 ring-amber-500/20"
                    : "bg-white/80 dark:bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--line)]"
                }`}
              >
                {t.short}
              </button>
            );
          })}
        </div>
      </div>

      }
      {/* ─────────────────────────────────────────────────────────────
          2. INTERACTIVE CHOROPLETH SVG VIEWPORT
      ───────────────────────────────────────────────────────────── */}
      <div
        ref={wrapperRef}
        className={`w-full relative overflow-hidden select-none ${embedded ? "min-h-0 flex-1" : ""}`}
        style={{
          background: isDark
            ? "radial-gradient(ellipse at 50% 50%, #0d121c 0%, #080a0f 100%)"
            : "radial-gradient(ellipse at 50% 50%, #f9fafb 0%, #edf2f7 100%)",
        }}
      >
        <svg
          viewBox={`0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`}
          className={embedded ? "h-full w-full cursor-crosshair" : "w-full h-auto cursor-crosshair block"}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHover(null)}
        >
          {WORLD_COUNTRIES.map((c) => {
            const isMonitored = profileMap.has(c.id);
            const fill = getCountryColor(c.id);

            return (
              <path
                key={c.id}
                d={c.d}
                data-iso={c.id}
                data-name={c.name}
                fill={fill}
                stroke={isMonitored ? (isDark ? "rgba(255,255,255,0.18)" : "#ffffff") : (isDark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.9)")}
                strokeWidth={isMonitored ? 0.8 : 0.5}
                className={`transition-all duration-150 ${
                  isMonitored
                    ? "hover:stroke-amber-400 dark:hover:stroke-amber-300 hover:stroke-[1.75px] hover:filter hover:brightness-105 cursor-pointer"
                    : "opacity-70 dark:opacity-50"
                }`}
                onClick={() => handleCountryClick(c.id)}
              />
            );
          })}

          {/* Microstate Interactive Anchors (Singapore, Hong Kong) */}
          {MICROSTATE_NODES.map((node) => {
            const isMonitored = profileMap.has(node.id);
            const fill = getCountryColor(node.id);
            return (
              <g key={node.id} className="cursor-pointer">
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r + 3.5}
                  fill="none"
                  stroke={isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.25)"}
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                  className="pointer-events-none"
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r}
                  data-iso={node.id}
                  data-name={node.name}
                  fill={fill}
                  stroke={isMonitored ? "#ffffff" : (isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.2)")}
                  strokeWidth={1.2}
                  className="transition-all duration-150 hover:stroke-amber-400 hover:scale-125 cursor-pointer"
                  onClick={() => handleCountryClick(node.id)}
                />
              </g>
            );
          })}
        </svg>

        {/* Floating Readout Tooltip */}
        {hover && (
          <div
            className="pointer-events-none absolute z-40 transform -translate-x-1/2 -translate-y-full mb-3 px-3 py-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)] shadow-2xl backdrop-blur-md text-xs font-mono text-[var(--text-primary)] min-w-[210px]"
            style={{
              left: `${Math.max(110, Math.min(hover.x, (wrapperRef.current?.clientWidth || 800) - 110))}px`,
              top: `${Math.max(12, hover.y - 10)}px`,
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)]/60 pb-1 mb-1.5">
              <div className="flex items-center gap-1.5 font-bold font-sans text-xs">
                {hover.profile?.flag && <span className="text-sm">{hover.profile.flag}</span>}
                <span className="text-[var(--text-primary)]">{hover.name}</span>
                <span className="text-[9px] font-mono text-[var(--text-muted)]">[{hover.iso3}]</span>
              </div>
              {hover.profile && (() => {
                const point = activeMetricConfig.extractPoint(hover.profile);
                const status = point.status;
                let badgeClass = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
                let badgeText = "OFFICIAL";
                if (status === "modeled_estimate") {
                  badgeClass = "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30";
                  badgeText = "ESTIMATE";
                } else if (status === "stale_historical") {
                  badgeClass = "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30";
                  badgeText = "HISTORICAL";
                } else if (status === "not_available") {
                  badgeClass = "bg-slate-500/10 text-slate-500 border-slate-500/30";
                  badgeText = "N/A";
                }
                return (
                  <span className={`text-[8px] font-mono px-1 py-0 rounded border font-bold ${badgeClass}`}>
                    {badgeText}
                  </span>
                );
              })()}
            </div>

            <div className="space-y-1 text-[10px]">
              <div className="flex items-center justify-between font-bold">
                <span className="text-[var(--text-muted)] font-normal">{hover.metricLabel}:</span>
                <span className="text-amber-600 dark:text-amber-400 font-mono text-[11px] font-bold">
                  {hover.value}
                </span>
              </div>

              {hover.profile && (
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] pt-1 border-t border-[var(--line)]/40 text-[var(--text-muted)]">
                  <div>
                    Growth: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{hover.profile.gdpGrowthYoY.status === 'not_available' ? 'N/A' : `+${hover.profile.gdpGrowthYoY.value}%`}</span>
                  </div>
                  <div>
                    CPI: <span className="text-amber-600 dark:text-amber-400 font-semibold">{hover.profile.inflationCPI.status === 'not_available' ? 'N/A' : `${hover.profile.inflationCPI.value}%`}</span>
                  </div>
                  <div>
                    Rate: <span className="text-sky-600 dark:text-sky-400 font-semibold">{hover.profile.policyRate.status === 'not_available' ? 'N/A' : `${hover.profile.policyRate.value}%`}</span>
                  </div>
                  <div>
                    GDP: <span className="text-[var(--text-primary)] font-semibold">${hover.profile.gdpNominal.value}T</span>
                  </div>
                </div>
              )}
            </div>

            {hover.profile && (
              <div className="mt-1.5 pt-1 border-t border-[var(--line)]/40 flex items-center justify-between text-[8.5px] text-amber-600 dark:text-amber-400 font-sans font-bold">
                <span>{embedded ? "Click for country summary" : "Click to open Sovereign Dossier"}</span>
                <ArrowRight className="h-2.5 w-2.5" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. COLOR SCALE LEGEND & DATA PROVENANCE STRIP
      ───────────────────────────────────────────────────────────── */}
      <div className={`${embedded ? "shrink-0" : ""} flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[9px] font-mono border-t border-[var(--line)] bg-[var(--surface-2)]/20 text-[var(--text-muted)]`}>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="font-bold uppercase tracking-wider opacity-70">SCALE:</span>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {activeMetricConfig.tiers.map((tier, idx) => {
              const swatchColor = isDark ? tier.colorDark : tier.colorLight;
              return (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-xs shadow-xs border border-black/10 dark:border-white/10"
                    style={{ backgroundColor: swatchColor }}
                  />
                  <span className="font-medium text-[9px]">{tier.label}</span>
                </span>
              );
            })}
          </div>
        </div>

        {!embedded && <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
          <span>FRED • Central Banks • World Bank • IMF SDMX 2.1</span>
          <span>•</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Live Telemetry</span>
        </div>}
      </div>
    </div>
  );
}
