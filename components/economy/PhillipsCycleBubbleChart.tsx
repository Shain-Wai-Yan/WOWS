"use client";

import React, { useRef, useState, useMemo, useCallback, useEffect } from "react";
import Link from "next/link";
import { zoom, zoomIdentity, ZoomBehavior } from "d3-zoom";
import { select } from "d3-selection";
import "d3-transition";
import { CountryMacroProfile } from "@/lib/macro/types";
import { PeerLimitOption, PeerGroupFilter } from "./MacroBenchmarkVisualizer";
import {
  WORLD_COUNTRIES,
  WORLD_MAP_WIDTH,
  WORLD_MAP_HEIGHT,
} from "@/lib/markets/world-map";
import { getCountryCentroid } from "@/lib/markets/country-centroids";
import {
  Globe2,
  CircleDot,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ExternalLink,
  Sparkles,
  SlidersHorizontal,
  Search,
  Play,
  Pause,
  X,
} from "lucide-react";

import {
  BubbleSizeMetric,
  BubbleSizeDensity,
  DENSITY_FACTORS,
  calculateAdaptiveRadius,
} from "@/lib/macro/bubble-scaling";

export type { BubbleSizeMetric, BubbleSizeDensity };
export { DENSITY_FACTORS, calculateAdaptiveRadius };

// Color encoding modes reflecting sovereign macroeconomic situations
export type BubbleColorMode =
  | "regime"      // Ray Dalio 4-Quadrant Macro Regime (Goldilocks, Overheating, Stagnation, Stagflation)
  | "realRate"    // Monetary Stance (Restrictive Carry vs Accommodative)
  | "spectrum"    // Metric Heatmap Gradient
  | "imfTeal";    // Signature Monochromatic Forest Teal

export type RegimeFilter = "all" | "goldilocks" | "overheating" | "stagnation" | "stagflation";

interface PhillipsCycleBubbleChartProps {
  profiles: CountryMacroProfile[];
  peerLimit: PeerLimitOption;
  searchFilter?: string;
  peerGroup?: PeerGroupFilter;
  isDark: boolean;
}

const METRIC_SIZE_CONFIGS: Record<
  BubbleSizeMetric,
  {
    label: string;
    short: string;
    unit: string;
    extract: (p: CountryMacroProfile) => number;
    format: (v: number) => string;
  }
> = {
  gdpNominal: {
    label: "Nominal GDP",
    short: "GDP ($T)",
    unit: "$T",
    extract: (p) => p.gdpNominal.value,
    format: (v) => `$${v.toFixed(2)}T`,
  },
  inflationCPI: {
    label: "CPI Inflation Rate",
    short: "Inflation (%)",
    unit: "%",
    extract: (p) => p.inflationCPI.value,
    format: (v) => `${v.toFixed(1)}%`,
  },
  policyRate: {
    label: "Central Bank Policy Rate",
    short: "Policy Rate (%)",
    unit: "%",
    extract: (p) => p.policyRate.value,
    format: (v) => `${v.toFixed(2)}%`,
  },
  debtToGDP: {
    label: "Public Debt-to-GDP",
    short: "Debt / GDP (%)",
    unit: "%",
    extract: (p) => p.debtToGDP.value,
    format: (v) => `${v.toFixed(1)}%`,
  },
  gdpGrowthYoY: {
    label: "Real GDP Growth",
    short: "Growth (%)",
    unit: "%",
    extract: (p) => p.gdpGrowthYoY.value,
    format: (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`,
  },
  unemploymentRate: {
    label: "Unemployment Rate",
    short: "Unemployment (%)",
    unit: "%",
    extract: (p) => p.unemploymentRate.value,
    format: (v) => `${v.toFixed(1)}%`,
  },
};

const METRIC_KEYS: BubbleSizeMetric[] = [
  "gdpNominal",
  "inflationCPI",
  "policyRate",
  "debtToGDP",
  "gdpGrowthYoY",
];

export default function PhillipsCycleBubbleChart({
  profiles,
  peerLimit,
  searchFilter = "",
  peerGroup = "all",
  isDark,
}: PhillipsCycleBubbleChartProps) {
  // Sizing and Color Controls
  const [sizeMetric, setSizeMetric] = useState<BubbleSizeMetric>("gdpNominal");
  const [sizeDensity, setSizeDensity] = useState<BubbleSizeDensity>("balanced");
  const [colorMode, setColorMode] = useState<BubbleColorMode>("regime");
  const [activeRegime, setActiveRegime] = useState<RegimeFilter>("all");
  const [localPeerLimit, setLocalPeerLimit] = useState<PeerLimitOption>(peerLimit);

  useEffect(() => {
    setLocalPeerLimit(peerLimit);
  }, [peerLimit]);

  // Local Search Input
  const [localSearch, setLocalSearch] = useState("");

  // Auto-Tour Playback
  const [isAutoTouring, setIsAutoTouring] = useState(false);

  // Hover & Selection Inspection
  const [hoveredProfile, setHoveredProfile] = useState<CountryMacroProfile | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<CountryMacroProfile | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // SVG & D3 Zoom Engine
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [currentZoomK, setCurrentZoomK] = useState(1);

  // 1. Filter Profiles based on Peer Limit, Search, and Scope
  const filteredProfiles = useMemo(() => {
    let list = [...profiles];

    const query = (localSearch.trim() || searchFilter.trim()).toLowerCase();
    if (query) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.iso3.toLowerCase().includes(query) ||
          p.region.toLowerCase().includes(query)
      );
    }

    if (localPeerLimit === "top15") {
      list = list.sort((a, b) => b.gdpNominal.value - a.gdpNominal.value).slice(0, 15);
    } else if (localPeerLimit === "top25") {
      list = list.sort((a, b) => b.gdpNominal.value - a.gdpNominal.value).slice(0, 25);
    } else if (localPeerLimit === "top50") {
      list = list.sort((a, b) => b.gdpNominal.value - a.gdpNominal.value).slice(0, 50);
    }

    return list;
  }, [profiles, localPeerLimit, searchFilter, localSearch]);

  // 2. Classify Macro Regimes (Ray Dalio 4-Quadrant Framework)
  const getProfileRegime = useCallback((p: CountryMacroProfile): "goldilocks" | "overheating" | "stagnation" | "stagflation" => {
    const gro = p.gdpGrowthYoY.value;
    const inf = p.inflationCPI.value;
    if (gro >= 2.0 && inf <= 2.5) return "goldilocks";
    if (gro >= 2.0 && inf > 2.5) return "overheating";
    if (gro < 2.0 && inf <= 2.5) return "stagnation";
    return "stagflation";
  }, []);

  const categorizedProfiles = useMemo(() => {
    const goldilocks: CountryMacroProfile[] = [];
    const overheating: CountryMacroProfile[] = [];
    const stagnation: CountryMacroProfile[] = [];
    const stagflation: CountryMacroProfile[] = [];

    filteredProfiles.forEach((p) => {
      const reg = getProfileRegime(p);
      if (reg === "goldilocks") goldilocks.push(p);
      else if (reg === "overheating") overheating.push(p);
      else if (reg === "stagnation") stagnation.push(p);
      else stagflation.push(p);
    });

    return { goldilocks, overheating, stagnation, stagflation };
  }, [filteredProfiles, getProfileRegime]);

  // 3. Precise Proportional Bubble Calculations for the World Map
  const sizeConfig = METRIC_SIZE_CONFIGS[sizeMetric];

  const mapBubbles = useMemo(() => {
    const values = filteredProfiles.map((p) => sizeConfig.extract(p));
    const nonOutlierVals = values.filter((v) => !isNaN(v) && isFinite(v));
    const maxVal = nonOutlierVals.length > 0 ? Math.max(...nonOutlierVals) : 1;
    const minVal = nonOutlierVals.length > 0 ? Math.min(...nonOutlierVals) : 0;
    const sumVal = nonOutlierVals.reduce((a, b) => a + b, 0);
    const avgVal = nonOutlierVals.length > 0 ? sumVal / nonOutlierVals.length : 0;
    const visibleCount = filteredProfiles.length;

    const list = filteredProfiles
      .map((p) => {
        const centroid = getCountryCentroid(p.iso3);
        if (!centroid) return null;

        const val = sizeConfig.extract(p);
        const regime = getProfileRegime(p);
        const matchesRegimeFilter = activeRegime === "all" || activeRegime === regime;

        const radius = calculateAdaptiveRadius(
          val,
          sizeMetric,
          maxVal,
          minVal,
          avgVal,
          visibleCount,
          sizeDensity
        );

        // Color based on economic situation
        let color = "#10b981";
        if (colorMode === "regime") {
          if (regime === "goldilocks") color = "#10b981";       // Emerald
          else if (regime === "overheating") color = "#f59e0b"; // Golden Amber
          else if (regime === "stagnation") color = "#06b6d4";  // Ocean Sky
          else color = "#f43f5e";                               // Crimson Rose
        } else if (colorMode === "realRate") {
          const realRate = p.policyRate.value - p.inflationCPI.value;
          color = realRate >= 0 ? "#10b981" : "#f43f5e";
        } else if (colorMode === "imfTeal") {
          color = "#2e8b7e"; // Pure signature IMF DataMapper teal
        } else if (colorMode === "spectrum") {
          const pct = Math.max(0, Math.min(1, (val - minVal) / Math.max(0.01, maxVal - minVal)));
          if (pct < 0.25) color = "#06b6d4";
          else if (pct < 0.5) color = "#10b981";
          else if (pct < 0.75) color = "#f59e0b";
          else color = "#f43f5e";
        }

        return {
          profile: p,
          iso3: p.iso3,
          name: p.name,
          flag: p.flag,
          cx: centroid.x,
          cy: centroid.y,
          r: radius,
          val,
          color,
          regime,
          matchesRegimeFilter,
        };
      })
      .filter(Boolean) as Array<{
        profile: CountryMacroProfile;
        iso3: string;
        name: string;
        flag: string;
        cx: number;
        cy: number;
        r: number;
        val: number;
        color: string;
        regime: "goldilocks" | "overheating" | "stagnation" | "stagflation";
        matchesRegimeFilter: boolean;
      }>;

    // Sort descending by radius so smaller bubbles are drawn ON TOP of larger ones
    return list.sort((a, b) => b.r - a.r);
  }, [filteredProfiles, sizeConfig, sizeMetric, colorMode, activeRegime, sizeDensity, getProfileRegime]);

  // Global ranking for sized metric
  const metricRankings = useMemo(() => {
    const sorted = [...filteredProfiles].sort(
      (a, b) => sizeConfig.extract(b) - sizeConfig.extract(a)
    );
    const map = new Map<string, number>();
    sorted.forEach((p, idx) => map.set(p.iso3, idx + 1));
    return map;
  }, [filteredProfiles, sizeConfig]);

  // Top 6 Leaders for the Quick-Access Strip
  const topLeaders = useMemo(() => {
    const sorted = [...filteredProfiles].sort(
      (a, b) => sizeConfig.extract(b) - sizeConfig.extract(a)
    );
    return sorted.slice(0, 6);
  }, [filteredProfiles, sizeConfig]);

  // 4. D3-Zoom Integration: 60/120fps Hardware-Accelerated Smooth Zoom & Pan
  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;

    const svgElement = svgRef.current;
    const gElement = gRef.current;
    const svgSelection = select(svgElement);

    // Initialize D3 Zoom with boundary clamping and smooth logarithmic scaling
    const zoomBehavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 8])
      .translateExtent([
        [0, 0],
        [WORLD_MAP_WIDTH, WORLD_MAP_HEIGHT],
      ])
      .on("zoom", (event) => {
        // Direct GPU transform on SVG <g> — zero React reconciliation latency
        gElement.setAttribute("transform", event.transform.toString());
        setCurrentZoomK(event.transform.k);
      });

    svgSelection.call(zoomBehavior);
    zoomBehaviorRef.current = zoomBehavior;

    return () => {
      svgSelection.on(".zoom", null);
    };
  }, []);

  // Programmatic Zoom Controls using smooth D3 transitions
  const handleZoomIn = useCallback(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current)
      .transition()
      .duration(320)
      .call(zoomBehaviorRef.current.scaleBy, 1.4);
  }, []);

  const handleZoomOut = useCallback(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current)
      .transition()
      .duration(320)
      .call(zoomBehaviorRef.current.scaleBy, 0.71);
  }, []);

  const handleResetZoom = useCallback(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current)
      .transition()
      .duration(450)
      .call(zoomBehaviorRef.current.transform, zoomIdentity);
  }, []);

  const handleRegionJump = useCallback(
    (region: "global" | "americas" | "europe" | "apac" | "mea") => {
      if (!svgRef.current || !zoomBehaviorRef.current) return;

      let targetTransform = zoomIdentity;
      if (region === "americas") {
        const k = 2.0;
        const x = WORLD_MAP_WIDTH / 2 - 550 * k;
        const y = WORLD_MAP_HEIGHT / 2 - 500 * k;
        targetTransform = zoomIdentity.translate(x, y).scale(k);
      } else if (region === "europe") {
        const k = 3.2;
        const x = WORLD_MAP_WIDTH / 2 - 1050 * k;
        const y = WORLD_MAP_HEIGHT / 2 - 340 * k;
        targetTransform = zoomIdentity.translate(x, y).scale(k);
      } else if (region === "apac") {
        const k = 2.0;
        const x = WORLD_MAP_WIDTH / 2 - 1600 * k;
        const y = WORLD_MAP_HEIGHT / 2 - 550 * k;
        targetTransform = zoomIdentity.translate(x, y).scale(k);
      } else if (region === "mea") {
        const k = 2.2;
        const x = WORLD_MAP_WIDTH / 2 - 1150 * k;
        const y = WORLD_MAP_HEIGHT / 2 - 560 * k;
        targetTransform = zoomIdentity.translate(x, y).scale(k);
      }

      select(svgRef.current)
        .transition()
        .duration(600)
        .call(zoomBehaviorRef.current.transform, targetTransform);
    },
    []
  );

  // Stable selection without camera displacement
  const selectSovereign = useCallback(
    (iso3: string) => {
      const targetProfile = profiles.find((p) => p.iso3 === iso3);
      if (targetProfile) setSelectedProfile(targetProfile);
    },
    [profiles]
  );

  // 5. Auto-Tour Interval Timer (Smoothly morphs through macroeconomic dimensions)
  useEffect(() => {
    if (!isAutoTouring) return;
    const interval = setInterval(() => {
      setSizeMetric((prev) => {
        const idx = METRIC_KEYS.indexOf(prev);
        const next = (idx + 1) % METRIC_KEYS.length;
        return METRIC_KEYS[next];
      });
    }, 4500);

    return () => clearInterval(interval);
  }, [isAutoTouring]);

  // Adaptive stroke widths based on current zoom scale
  const bubbleStrokeWidth = Math.max(0.85, 1.5 / Math.sqrt(currentZoomK));
  const landStrokeWidth = Math.max(0.35, 0.65 / Math.sqrt(currentZoomK));

  const activeInspection = selectedProfile || hoveredProfile || filteredProfiles[0] || null;

  return (
    <div className="wows-card p-2.5 sm:p-3 rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] space-y-2.5 font-sans select-none">
      {/* ─────────────────────────────────────────────────────────────
          1. TOP TOOLBAR: TITLE + SEARCH + AUTO-TOUR + D3 ZOOM CONTROLS
      ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-mono">
            <Globe2 className="h-4 w-4 text-emerald-500" />
            <span className="text-xs font-bold text-[var(--text-primary)]">
              GLOBAL SOVEREIGN BUBBLE ATLAS
            </span>
          </div>

          <span className="text-[9px] font-mono px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 rounded-full font-bold">
            {filteredProfiles.length} Sovereigns
          </span>

          {/* Quick Peer Universe Scope Filter */}
          <div className="flex items-center gap-0.5 bg-[var(--surface-2)]/70 p-0.5 rounded border border-[var(--line)] text-[8.5px] font-mono">
            <span className="px-1 text-[7.5px] text-[var(--text-muted)] font-bold">SHOW:</span>
            {(
              [
                { id: "top15", label: "Top 15" },
                { id: "top25", label: "Top 25" },
                { id: "top50", label: "Top 50" },
                { id: "all", label: "All 177" },
              ] as const
            ).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLocalPeerLimit(l.id)}
                className={`px-1.5 py-0.5 rounded cursor-pointer transition-all font-bold ${
                  localPeerLimit === l.id
                    ? "bg-emerald-500 text-neutral-950 font-black shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
                title={`Filter universe: ${l.label}`}
              >
                {l.label}
              </button>
            ))}
          </div>

          {/* Auto-Tour Button */}
          <button
            type="button"
            onClick={() => setIsAutoTouring((p) => !p)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[8.5px] font-mono font-bold transition-all cursor-pointer ${
              isAutoTouring
                ? "bg-amber-500 text-neutral-950 ring-2 ring-amber-500/30 shadow-xs"
                : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--line)]"
            }`}
            title="Auto-cycle through all macroeconomic dimensions"
          >
            {isAutoTouring ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
            <span>{isAutoTouring ? "Touring..." : "Auto-Tour"}</span>
          </button>
        </div>

        {/* Search Input & Zoom Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Find Country Input */}
          <div className="relative flex items-center">
            <Search className="absolute left-2 h-3 w-3 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Find sovereign..."
              className="pl-7 pr-6 py-0.5 text-[9px] font-mono rounded bg-[var(--surface-2)]/80 border border-[var(--line)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-amber-500/50 w-28 sm:w-36 transition-all"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch("")}
                className="absolute right-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          {/* Region Focus Presets */}
          <div className="flex items-center gap-0.5 bg-[var(--surface-2)]/60 p-0.5 rounded border border-[var(--line)] text-[8.5px] font-mono">
            <button
              type="button"
              onClick={() => handleRegionJump("global")}
              className="px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Global
            </button>
            <button
              type="button"
              onClick={() => handleRegionJump("americas")}
              className="px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Americas
            </button>
            <button
              type="button"
              onClick={() => handleRegionJump("europe")}
              className="px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Europe
            </button>
            <button
              type="button"
              onClick={() => handleRegionJump("apac")}
              className="px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              APAC
            </button>
            <button
              type="button"
              onClick={() => handleRegionJump("mea")}
              className="px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              MEA
            </button>
          </div>

          {/* D3-Powered Smooth Zoom Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleZoomIn}
              className="neu-inset-sm p-1 rounded bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className="neu-inset-sm p-1 rounded bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="neu-inset-sm inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono rounded bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Reset Zoom & Pan"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. DYNAMIC CONTROLS: SIZE BY + BUBBLE DENSITY + COLOR BY + REGIME FILTER
      ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono bg-[var(--surface-2)]/30 p-1.5 rounded-lg border border-[var(--line)]">
        {/* Sizing Dimension & Density Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="px-1 text-[8.5px] text-[var(--text-muted)] uppercase font-bold flex items-center gap-1">
              <CircleDot className="h-3 w-3 text-amber-500" />
              <span>SIZE:</span>
            </span>
            {(
              [
                { id: "gdpNominal", label: "GDP ($T)" },
                { id: "inflationCPI", label: "CPI Inflation (%)" },
                { id: "policyRate", label: "Policy Rate (%)" },
                { id: "debtToGDP", label: "Debt / GDP (%)" },
                { id: "gdpGrowthYoY", label: "Growth YoY (%)" },
              ] as Array<{ id: BubbleSizeMetric; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSizeMetric(m.id)}
                className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
                  sizeMetric === m.id
                    ? "bg-amber-500 text-neutral-950 font-black shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--surface-2)]/50"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Bubble Density Scale */}
          <div className="flex items-center gap-0.5 bg-[var(--surface-2)]/70 p-0.5 rounded border border-[var(--line)]">
            <span className="px-1 text-[8px] text-[var(--text-muted)] uppercase font-bold flex items-center gap-1">
              <Sparkles className="h-2.5 w-2.5 text-emerald-500" />
              <span>DENSITY:</span>
            </span>
            {(
              [
                { id: "compact", label: "Compact" },
                { id: "balanced", label: "Balanced" },
                { id: "prominent", label: "Large" },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSizeDensity(d.id)}
                className={`px-1.5 py-0.5 rounded cursor-pointer transition-all font-bold ${
                  sizeDensity === d.id
                    ? "bg-emerald-500 text-neutral-950 font-black shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
                title={`Bubble Density Scale: ${d.label}`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Color Situation Encoding */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="px-1 text-[8.5px] text-[var(--text-muted)] uppercase font-bold flex items-center gap-1">
            <SlidersHorizontal className="h-3 w-3 text-cyan-500" />
            <span>COLOR:</span>
          </span>
          <button
            type="button"
            onClick={() => setColorMode("regime")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              colorMode === "regime"
                ? "bg-cyan-500 text-neutral-950 font-black shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--surface-2)]/50"
            }`}
          >
            Macro Regime
          </button>
          <button
            type="button"
            onClick={() => setColorMode("realRate")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              colorMode === "realRate"
                ? "bg-cyan-500 text-neutral-950 font-black shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--surface-2)]/50"
            }`}
          >
            Real Carry
          </button>
          <button
            type="button"
            onClick={() => setColorMode("spectrum")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              colorMode === "spectrum"
                ? "bg-cyan-500 text-neutral-950 font-black shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--surface-2)]/50"
            }`}
          >
            Metric Heatmap
          </button>
          <button
            type="button"
            onClick={() => setColorMode("imfTeal")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              colorMode === "imfTeal"
                ? "bg-emerald-600 text-white font-black shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--surface-2)]/50"
            }`}
          >
            Signature Teal
          </button>
        </div>

        {/* Regime Filter Chips */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="px-1 text-[8.5px] text-[var(--text-muted)] uppercase font-bold">
            FILTER:
          </span>
          <button
            type="button"
            onClick={() => setActiveRegime("all")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              activeRegime === "all"
                ? "bg-[var(--text-primary)] text-[var(--surface-1)] font-black"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setActiveRegime("goldilocks")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              activeRegime === "goldilocks"
                ? "bg-emerald-500 text-neutral-950 font-black"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            ✦ Goldilocks ({categorizedProfiles.goldilocks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveRegime("overheating")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              activeRegime === "overheating"
                ? "bg-amber-500 text-neutral-950 font-black"
                : "text-amber-600 dark:text-amber-400"
            }`}
          >
            ▲ Overheating ({categorizedProfiles.overheating.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveRegime("stagnation")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              activeRegime === "stagnation"
                ? "bg-cyan-500 text-neutral-950 font-black"
                : "text-cyan-600 dark:text-cyan-400"
            }`}
          >
            ▼ Stagnation ({categorizedProfiles.stagnation.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveRegime("stagflation")}
            className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
              activeRegime === "stagflation"
                ? "bg-rose-500 text-neutral-950 font-black"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            ✕ Stagflation ({categorizedProfiles.stagflation.length})
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. D3-POWERED WORLD BUBBLE MAP VIEWPORT (ZERO JITTER)
      ───────────────────────────────────────────────────────────── */}
      <div
        ref={mapContainerRef}
        className="relative w-full h-[550px] rounded-xl border border-[var(--line)] overflow-hidden shadow-inner cursor-grab active:cursor-grabbing"
        style={{
          background: isDark
            ? "radial-gradient(ellipse at 50% 50%, #0d131f 0%, #070a10 100%)"
            : "radial-gradient(ellipse at 50% 50%, #f8fafc 0%, #edf2f7 100%)",
        }}
        onMouseLeave={() => {
          setHoveredProfile(null);
          setTooltipPos(null);
        }}
      >
        {/* SVG Map Canvas with D3 Zoom Listener */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`}
          className="w-full h-full block"
        >
          {/* Subtle Institutional Graticule Lines (Equator & Prime Meridian) */}
          <g opacity={0.08} stroke={isDark ? "#ffffff" : "#0f172a"} strokeWidth={0.8} strokeDasharray="4 4">
            <line x1={0} y1={502} x2={WORLD_MAP_WIDTH} y2={502} />
            <line x1={1000} y1={0} x2={1000} y2={WORLD_MAP_HEIGHT} />
            <line x1={0} y1={338} x2={WORLD_MAP_WIDTH} y2={338} />
            <line x1={0} y1={666} x2={WORLD_MAP_WIDTH} y2={666} />
          </g>

          {/* D3-Transformed Map Group — Direct 60/120fps GPU Transform */}
          <g ref={gRef} className="map-transform-group">
            {/* Layer 1: Country Landmass Polygons */}
            <g className="base-polygons">
              {WORLD_COUNTRIES.map((c) => {
                const isHovered = hoveredProfile?.iso3 === c.id;
                return (
                  <path
                    key={c.id}
                    d={c.d}
                    fill={
                      isHovered
                        ? isDark
                          ? "#28344c"
                          : "#b8c9da"
                        : isDark
                        ? "#1a2233"
                        : "#d8e1ea"
                    }
                    stroke={isDark ? "rgba(255,255,255,0.08)" : "#ffffff"}
                    strokeWidth={landStrokeWidth}
                    className="transition-colors duration-150"
                  />
                );
              })}
            </g>

            {/* Layer 2: Precise Proportional Symbol Bubbles */}
            <g className="bubble-layer">
              {mapBubbles.map((b) => {
                const isHovered = hoveredProfile?.iso3 === b.iso3;
                const isSelected = selectedProfile?.iso3 === b.iso3;
                const opacity = b.matchesRegimeFilter
                  ? isHovered || isSelected
                    ? 0.95
                    : 0.65
                  : 0.08;

                const showLabel =
                  b.matchesRegimeFilter &&
                  (b.r >= 10.0 || (currentZoomK >= 2.0 && b.r >= 5.5));

                return (
                  <g
                    key={b.iso3}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectSovereign(b.iso3);
                    }}
                    onMouseEnter={(e) => {
                      setHoveredProfile(b.profile);
                      const rect = mapContainerRef.current?.getBoundingClientRect();
                      if (rect) {
                        setTooltipPos({
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top,
                        });
                      }
                    }}
                    onMouseMove={(e) => {
                      const rect = mapContainerRef.current?.getBoundingClientRect();
                      if (rect) {
                        setTooltipPos({
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top,
                        });
                      }
                    }}
                  >
                    {/* Generous Hit Target for Microstates */}
                    <circle
                      cx={b.cx}
                      cy={b.cy}
                      r={Math.max(b.r, 13 / Math.sqrt(currentZoomK))}
                      fill="transparent"
                    />

                    {/* Active Selection / Hover Static Ring (No Rotation, Rock Solid) */}
                    {(isHovered || isSelected) && (
                      <circle
                        cx={b.cx}
                        cy={b.cy}
                        r={b.r + 3.0 / Math.sqrt(currentZoomK)}
                        fill="none"
                        stroke={isSelected ? "#ffffff" : b.color}
                        strokeWidth={2 / Math.sqrt(currentZoomK)}
                        opacity={0.9}
                      />
                    )}

                    {/* Main Proportional Translucent Bubble */}
                    <circle
                      cx={b.cx}
                      cy={b.cy}
                      r={b.r}
                      fill={b.color}
                      fillOpacity={opacity}
                      stroke="#ffffff"
                      strokeWidth={
                        isHovered || isSelected
                          ? 2.0 / Math.sqrt(currentZoomK)
                          : bubbleStrokeWidth
                      }
                      style={{
                        filter: isHovered
                          ? "drop-shadow(0 0 10px rgba(255,255,255,0.6))"
                          : "drop-shadow(0 1.5px 3px rgba(0,0,0,0.25))",
                        transition: "r 0.2s ease-out, fill 0.2s ease-out",
                      }}
                    />

                    {/* Centered Sovereign ISO3 Label */}
                    {showLabel && (
                      <text
                        x={b.cx}
                        y={b.cy + (b.r * 0.28) / Math.sqrt(currentZoomK)}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={Math.max(
                          5.5,
                          Math.min(9.5, (b.r * 0.48) / Math.sqrt(currentZoomK))
                        )}
                        fontWeight="bold"
                        fontFamily="monospace"
                        style={{
                          textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                          pointerEvents: "none",
                          userSelect: "none",
                        }}
                      >
                        {b.iso3}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </g>
        </svg>

        {/* Floating Tooltip HUD (Auto-Flips Near Screen Edges) */}
        {hoveredProfile && tooltipPos && (
          <div
            className="absolute pointer-events-none z-30 transition-all duration-75"
            style={{
              left: `${
                tooltipPos.x > (mapContainerRef.current?.clientWidth || 800) - 260
                  ? tooltipPos.x - 245
                  : tooltipPos.x + 16
              }px`,
              top: `${
                tooltipPos.y > (mapContainerRef.current?.clientHeight || 500) - 210
                  ? tooltipPos.y - 195
                  : Math.max(12, tooltipPos.y - 40)
              }px`,
            }}
          >
            <div className="w-[230px] p-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-1)]/95 backdrop-blur-md shadow-2xl font-mono text-xs space-y-1.5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-1 border-b border-[var(--line)]">
                <div className="flex items-center gap-1.5">
                  <span className="text-base">{hoveredProfile.flag}</span>
                  <span className="font-bold text-[var(--text-primary)]">
                    {hoveredProfile.name}
                  </span>
                  <span className="text-[10px] text-amber-500 font-bold">
                    ({hoveredProfile.iso3})
                  </span>
                </div>
                <span className="text-[8.5px] px-1 py-0.2 bg-[var(--surface-2)] text-[var(--text-muted)] rounded font-bold">
                  #{metricRankings.get(hoveredProfile.iso3) || "-"}&nbsp;Global
                </span>
              </div>

              {/* Sized Metric Value */}
              <div className="p-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] flex items-center justify-between">
                <span className="text-[9px] text-[var(--text-muted)] uppercase">
                  {sizeConfig.short}:
                </span>
                <span className="text-xs font-bold text-amber-500">
                  {sizeConfig.format(sizeConfig.extract(hoveredProfile))}
                </span>
              </div>

              {/* Macro Situation Badge */}
              {(() => {
                const reg = getProfileRegime(hoveredProfile);
                if (reg === "goldilocks") {
                  return (
                    <div className="text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                      ✦ Goldilocks Expansion (Overweight Equities)
                    </div>
                  );
                }
                if (reg === "overheating") {
                  return (
                    <div className="text-[8.5px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                      ▲ Overheating & Reflation (Overweight TIPS)
                    </div>
                  );
                }
                if (reg === "stagnation") {
                  return (
                    <div className="text-[8.5px] font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                      ▼ Disinflationary Stagnation (Duration Bonds)
                    </div>
                  );
                }
                return (
                  <div className="text-[8.5px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                    ✕ Stagflation Risk (Overweight Cash & Gold)
                  </div>
                );
              })()}

              {/* Telemetry Snapshot */}
              <div className="grid grid-cols-2 gap-1 text-[9px] pt-0.5 text-[var(--text-muted)]">
                <div>
                  Growth: <b className="text-emerald-500">+{hoveredProfile.gdpGrowthYoY.value}%</b>
                </div>
                <div>
                  CPI: <b className="text-amber-500">{hoveredProfile.inflationCPI.value}%</b>
                </div>
                <div>
                  Policy Rate: <b className="text-sky-500">{hoveredProfile.policyRate.value}%</b>
                </div>
                <div>
                  Debt/GDP: <b>{hoveredProfile.debtToGDP.value}%</b>
                </div>
              </div>

              <div className="text-[8px] text-[var(--text-muted)] pt-1 text-right border-t border-[var(--line)]">
                ✦ Click to lock sovereign dossier below
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. QUICK-ACCESS SOVEREIGN LEADERS TRAY (CAMERA REMAINS STEADY)
      ───────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-1 bg-[var(--surface-2)]/20 rounded-lg border border-[var(--line)] text-[9px] font-mono">
        <span className="text-[8px] text-[var(--text-muted)] uppercase font-bold shrink-0 px-1">
          TOP LEADERS:
        </span>
        {topLeaders.map((lead, idx) => {
          const isSelected = selectedProfile?.iso3 === lead.iso3;
          return (
            <button
              key={lead.iso3}
              type="button"
              onClick={() => selectSovereign(lead.iso3)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isSelected
                  ? "bg-amber-500 text-neutral-950 font-bold shadow-xs"
                  : "bg-[var(--surface-1)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--line)] hover:border-amber-500/40"
              }`}
            >
              <span className="font-bold opacity-60">#{idx + 1}</span>
              <span>{lead.flag}</span>
              <span className="font-bold">{lead.iso3}</span>
              <span className="opacity-80">({sizeConfig.format(sizeConfig.extract(lead))})</span>
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. PINNED SOVEREIGN DOSSIER & ASSET ALLOCATION PLAYBOOK
      ───────────────────────────────────────────────────────────── */}
      {activeInspection && (
        <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 text-xs font-mono space-y-2.5 animate-in fade-in">
          {/* Top Line: Flag, Name, Tactical Asset Playbook */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="text-xl">{activeInspection.flag}</span>
              <div>
                <span className="font-bold text-sm text-[var(--text-primary)]">
                  {activeInspection.name}
                </span>
                <span className="text-[11px] text-amber-500 font-bold ml-1.5">
                  ({activeInspection.iso3})
                </span>
                <span className="text-[9.5px] text-[var(--text-muted)] ml-2">
                  • {activeInspection.region}
                </span>
              </div>
            </div>

            {/* Tactical Asset Playbook Badge */}
            <div className="flex items-center gap-2">
              {activeInspection.gdpGrowthYoY.value >= 2.0 &&
                activeInspection.inflationCPI.value <= 2.5 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30">
                    ✦ Goldilocks Expansion (Overweight Equities)
                  </span>
                )}
              {activeInspection.gdpGrowthYoY.value >= 2.0 &&
                activeInspection.inflationCPI.value > 2.5 && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30">
                    ▲ Overheating & Reflation (Overweight Commodities / TIPS)
                  </span>
                )}
              {activeInspection.gdpGrowthYoY.value < 2.0 &&
                activeInspection.inflationCPI.value <= 2.5 && (
                  <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold border border-cyan-500/30">
                    ▼ Disinflationary Stagnation (Overweight Duration / Bonds)
                  </span>
                )}
              {activeInspection.gdpGrowthYoY.value < 2.0 &&
                activeInspection.inflationCPI.value > 2.5 && (
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold border border-rose-500/30">
                    ✕ Stagflation Risk (Overweight Cash & Gold)
                  </span>
                )}

              <Link
                href={`/economy/${activeInspection.iso3.toLowerCase()}`}
                prefetch={false}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-500 hover:underline px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20"
              >
                <span>Full Dossier</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Institutional Telemetry Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-0.5">
            <div className="p-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)]">
              <span className="text-[9px] text-[var(--text-muted)] uppercase block">
                Nominal GDP
              </span>
              <span className="text-sm font-bold text-[var(--text-primary)]">
                ${activeInspection.gdpNominal.value.toFixed(2)}T
              </span>
              <span className="text-[8.5px] text-[var(--text-muted)] block">
                Rank #{metricRankings.get(activeInspection.iso3) || "-"}
              </span>
            </div>

            <div className="p-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)]">
              <span className="text-[9px] text-[var(--text-muted)] uppercase block">
                Real Growth
              </span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                +{activeInspection.gdpGrowthYoY.value}%
              </span>
              <span className="text-[8.5px] text-[var(--text-muted)] block">YoY Annualized</span>
            </div>

            <div className="p-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)]">
              <span className="text-[9px] text-[var(--text-muted)] uppercase block">
                CPI Inflation
              </span>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                {activeInspection.inflationCPI.value}%
              </span>
              <span className="text-[8.5px] text-[var(--text-muted)] block">vs 2.0% Target</span>
            </div>

            <div className="p-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)]">
              <span className="text-[9px] text-[var(--text-muted)] uppercase block">
                Policy Rate
              </span>
              <span className="text-sm font-bold text-sky-600 dark:text-sky-400">
                {activeInspection.policyRate.value}%
              </span>
              <span className="text-[8.5px] text-[var(--text-muted)] block">Target Benchmark</span>
            </div>

            <div className="p-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)]">
              <span className="text-[9px] text-[var(--text-muted)] uppercase block">
                Real Carry Rate
              </span>
              {(() => {
                const real = activeInspection.policyRate.value - activeInspection.inflationCPI.value;
                return (
                  <span
                    className={`text-sm font-bold ${
                      real >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {real > 0 ? "+" : ""}
                    {real.toFixed(2)}%
                  </span>
                );
              })()}
              <span className="text-[8.5px] text-[var(--text-muted)] block">
                {activeInspection.policyRate.value >= activeInspection.inflationCPI.value
                  ? "Restrictive Carry"
                  : "Accommodative"}
              </span>
            </div>

            <div className="p-2 rounded-lg bg-[var(--surface-1)] border border-[var(--line)]">
              <span className="text-[9px] text-[var(--text-muted)] uppercase block">
                Public Debt / GDP
              </span>
              <span className="text-sm font-bold text-purple-600 dark:text-purple-400">
                {activeInspection.debtToGDP.value}%
              </span>
              <span className="text-[8.5px] text-[var(--text-muted)] block">Fiscal Solvency</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
