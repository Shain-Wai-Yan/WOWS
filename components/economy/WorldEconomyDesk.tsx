"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CountryMacroProfile,
  CentralBank,
  GlobalPulse,
  RateDifferential,
  MacroTransmissionChain,
  MacroCalendarEvent,
  YieldCurveSpread,
  CommodityFlow,
  MacroDataPoint,
} from "@/lib/macro/types";
import { SovereignBondYield } from "@/lib/macro/yield-curves";
import MacroTickerStrip from "./MacroTickerStrip";
import MacroWorldMap from "./MacroWorldMap";
import MacroBenchmarkVisualizer from "./MacroBenchmarkVisualizer";
import GlobalMacroHeatmapMatrix from "./GlobalMacroHeatmapMatrix";
import WorldEconomyAIExplorer from "./WorldEconomyAIExplorer";
import {
  Globe,
  Table2,
  Layers,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Search,
  RefreshCw,
  Check,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  Landmark,
  Flame,
  Zap,
  Sparkles,
  Calendar,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Terminal,
  Ship,
  BarChart3,
  Info,
  SlidersHorizontal,
  Filter,
  X,
} from "lucide-react";
import { G10_ISO3_CODES } from "@/lib/macro/calendar-engine";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface WorldEconomyDeskProps {
  profiles: CountryMacroProfile[];
  centralBanks: CentralBank[];
  pulse: GlobalPulse;
  differentials: RateDifferential[];
  transmissions: MacroTransmissionChain[];
  calendar: MacroCalendarEvent[];
  yieldSpreads: YieldCurveSpread[];
  sovereignBonds: SovereignBondYield[];
  commodityFlows: CommodityFlow[];
}

type DeskTabId =
  | "matrix"
  | "map"
  | "comparison"
  | "yields"
  | "banks"
  | "commodities"
  | "transmissions"
  | "calendar";

type SortField =
  | "name"
  | "gdp"
  | "gdpGrowth"
  | "inflation"
  | "policyRate"
  | "yield10Y"
  | "spreadVsUs"
  | "unemployment"
  | "debtToGDP";

type SortOrder = "asc" | "desc";

const MATRIX_REGIONS = [
  "ALL",
  "G7",
  "EUROPE",
  "APAC",
  "AMERICAS",
  "MIDDLE_EAST",
  "AFRICA",
  "EMERGING",
] as const;

const COMMODITY_CATEGORIES = [
  "ALL",
  "Energy",
  "Industrial Metals",
  "Precious Metals",
  "Agriculture",
  "Maritime Shipping",
] as const;

const CALENDAR_CATALYST_CATEGORIES = [
  { id: "ALL", label: "ALL" },
  { id: "monetary", label: "CENTRAL BANKS" },
  { id: "inflation", label: "CPI / INFLATION" },
  { id: "gdp", label: "GDP" },
  { id: "labor", label: "LABOR / JOBS" },
  { id: "trade", label: "TRADE" },
  { id: "activity", label: "PMI / IND" },
] as const;

export default function WorldEconomyDesk({
  profiles,
  centralBanks,
  pulse,
  differentials,
  transmissions,
  calendar,
  yieldSpreads,
  sovereignBonds,
  commodityFlows,
}: WorldEconomyDeskProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DeskTabId>("matrix");
  const [currentTime, setCurrentTime] = useState<string>("");
  const [syncing, setSyncing] = useState<boolean>(false);
  const [synced, setSynced] = useState<boolean>(false);

  // Table Controls
  const [search, setSearch] = useState<string>("");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [sortField, setSortField] = useState<SortField>("gdp");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [pageSize, setPageSize] = useState<number | "ALL">(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [matrixPresentation, setMatrixPresentation] = useState<"heatmap" | "ledger">("heatmap");



  // Yield Spreads active tab
  const [selectedSpreadId, setSelectedSpreadId] = useState<string>(
    yieldSpreads[0]?.id || "us_10y_2y"
  );

  // Commodity category filter
  const [selectedCommodityCategory, setSelectedCommodityCategory] = useState<string>("ALL");

  // Tab 8: Economic Calendar Filter State
  const [calRegion, setCalRegion] = useState<string>("ALL");
  const [calImpact, setCalImpact] = useState<"ALL" | "high" | "medium">("ALL");
  const [calCategory, setCalCategory] = useState<string>("ALL");
  const [calSearch, setCalSearch] = useState<string>("");

  // Live UTC Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toUTCString().slice(17, 25) + " UTC");
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard Navigation:
  // - Number keys 1-8 switch main desk tabs
  // - ArrowLeft / ArrowRight shortcut navigation:
  //   - On Matrix tab: cycles regions ALL <-> G7 <-> EUROPE <-> APAC <-> AMERICAS <-> MID EAST <-> AFRICA <-> EMERGING
  //   - On Commodities tab: cycles categories ALL <-> ENERGY <-> INDUSTRIAL METALS <-> PRECIOUS METALS <-> AGRICULTURE <-> MARITIME SHIPPING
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
      const keyMap: Record<string, DeskTabId> = {
        "1": "matrix",
        "2": "map",
        "3": "comparison",
        "4": "yields",
        "5": "banks",
        "6": "commodities",
        "7": "transmissions",
        "8": "calendar",
      };
      if (keyMap[e.key]) {
        setActiveTab(keyMap[e.key]);
        return;
      }

      // Left / Right arrow navigation for sub-filters
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (activeTab === "matrix") {
          e.preventDefault();
          const curr = (MATRIX_REGIONS as readonly string[]).indexOf(selectedRegion);
          if (e.key === "ArrowRight") {
            const next = curr === -1 || curr === MATRIX_REGIONS.length - 1 ? 0 : curr + 1;
            setSelectedRegion(MATRIX_REGIONS[next]);
          } else {
            const prev = curr <= 0 ? MATRIX_REGIONS.length - 1 : curr - 1;
            setSelectedRegion(MATRIX_REGIONS[prev]);
          }
        } else if (activeTab === "commodities") {
          e.preventDefault();
          const curr = (COMMODITY_CATEGORIES as readonly string[]).indexOf(selectedCommodityCategory);
          if (e.key === "ArrowRight") {
            const next = curr === -1 || curr === COMMODITY_CATEGORIES.length - 1 ? 0 : curr + 1;
            setSelectedCommodityCategory(COMMODITY_CATEGORIES[next]);
          } else {
            const prev = curr <= 0 ? COMMODITY_CATEGORIES.length - 1 : curr - 1;
            setSelectedCommodityCategory(COMMODITY_CATEGORIES[prev]);
          }
        } else if (activeTab === "calendar") {
          e.preventDefault();
          const curr = CALENDAR_CATALYST_CATEGORIES.findIndex((c) => c.id === calCategory);
          if (e.key === "ArrowRight") {
            const next = curr === -1 || curr === CALENDAR_CATALYST_CATEGORIES.length - 1 ? 0 : curr + 1;
            setCalCategory(CALENDAR_CATALYST_CATEGORIES[next].id);
          } else {
            const prev = curr <= 0 ? CALENDAR_CATALYST_CATEGORIES.length - 1 : curr - 1;
            setCalCategory(CALENDAR_CATALYST_CATEGORIES[prev].id);
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, selectedRegion, selectedCommodityCategory, calCategory]);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSynced(false);
    try {
      const res = await fetch("/api/macro/sync");
      if (res.ok) {
        setSynced(true);
        router.refresh();
        setTimeout(() => setSynced(false), 3000);
      }
    } catch (err) {
      console.warn("Macro sync failed:", err);
    } finally {
      setSyncing(false);
    }
  };

  // Aggregated Macro KPIs
  const kpiData = useMemo(() => {
    const totalGdp = profiles.reduce(
      (sum, p) => sum + (p.gdpNominal?.value || 0),
      0
    );
    const avgGrowth =
      profiles.reduce((sum, p) => sum + p.gdpGrowthYoY.value, 0) /
      (profiles.length || 1);
    const avgInflation =
      profiles.reduce((sum, p) => sum + p.inflationCPI.value, 0) /
      (profiles.length || 1);
    const activeSpread = yieldSpreads[0] || {
      spreadPercent: 0.47,
      status: "normal" as const,
    };
    const avgPolicyRate =
      centralBanks.reduce((sum, cb) => sum + cb.currentRate.value, 0) /
      (centralBanks.length || 1);

    return {
      totalGdpTrillions: totalGdp.toFixed(1),
      avgGrowth: avgGrowth.toFixed(1),
      avgInflation: avgInflation.toFixed(1),
      spread: activeSpread,
      avgPolicyRate: avgPolicyRate.toFixed(2),
    };
  }, [profiles, centralBanks, yieldSpreads]);

  // Filtering & Sorting for Master Table
  const g7Isos = useMemo(
    () => new Set(["USA", "JPN", "DEU", "GBR", "FRA", "CAN", "ITA"]),
    []
  );

  const emergingIsos = useMemo(
    () =>
      new Set([
        "CHN",
        "IND",
        "BRA",
        "MEX",
        "IDN",
        "SAU",
        "TUR",
        "ZAF",
        "ARG",
        "MYS",
        "THA",
        "VNM",
        "PHL",
        "RUS",
        "TWN",
        "CHL",
        "COL",
        "PER",
        "EGY",
        "NGA",
        "HUN",
        "PAK",
        "POL",
      ]),
    []
  );

  const regionCounts = useMemo(() => {
    return {
      all: profiles.length,
      g7: profiles.filter((p) => g7Isos.has(p.iso3)).length,
      europe: profiles.filter((p) => p.region === "Europe").length,
      apac: profiles.filter((p) => p.region === "Asia-Pacific").length,
      americas: profiles.filter((p) => p.region === "Americas").length,
      middleEast: profiles.filter((p) => p.region === "Middle East").length,
      africa: profiles.filter((p) => p.region === "Africa").length,
      emerging: profiles.filter((p) => emergingIsos.has(p.iso3)).length,
    };
  }, [profiles, g7Isos, emergingIsos]);

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.iso3.toLowerCase().includes(search.toLowerCase()) ||
        p.currency.toLowerCase().includes(search.toLowerCase());
      if (!matchesSearch) return false;

      if (selectedRegion === "ALL") return true;
      if (selectedRegion === "G7") return g7Isos.has(p.iso3);
      if (selectedRegion === "EUROPE") return p.region === "Europe";
      if (selectedRegion === "APAC") return p.region === "Asia-Pacific";
      if (selectedRegion === "AMERICAS") return p.region === "Americas";
      if (selectedRegion === "MIDDLE_EAST") return p.region === "Middle East";
      if (selectedRegion === "AFRICA") return p.region === "Africa";
      if (selectedRegion === "EMERGING") return emergingIsos.has(p.iso3);
      return true;
    });
  }, [profiles, search, selectedRegion, g7Isos, emergingIsos]);

  const us10YYield = useMemo(() => {
    return profiles.find((p) => p.iso2 === "US")?.sovereign10YYield.value ?? 4.42;
  }, [profiles]);

  const filteredCommodities = useMemo(() => {
    if (selectedCommodityCategory === "ALL") return commodityFlows;
    return commodityFlows.filter((c) => c.category === selectedCommodityCategory);
  }, [commodityFlows, selectedCommodityCategory]);

  const sortedProfiles = useMemo(() => {
    return [...filteredProfiles].sort((a, b) => {
      let aVal = 0;
      let bVal = 0;

      switch (sortField) {
        case "name":
          return sortOrder === "asc"
            ? a.name.localeCompare(b.name)
            : b.name.localeCompare(a.name);
        case "gdp":
          aVal = a.gdpNominal?.value ?? 0;
          bVal = b.gdpNominal?.value ?? 0;
          break;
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
        case "spreadVsUs":
          aVal = (a.sovereign10YYield.value - us10YYield) * 100;
          bVal = (b.sovereign10YYield.value - us10YYield) * 100;
          break;
        case "debtToGDP":
          aVal = a.debtToGDP.value;
          bVal = b.debtToGDP.value;
          break;
        case "unemployment":
          aVal = a.unemploymentRate.value;
          bVal = b.unemploymentRate.value;
          break;
      }
      return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
    });
  }, [filteredProfiles, sortField, sortOrder, us10YYield]);

  // Reset to page 1 whenever filters or ordering change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedRegion, sortField, sortOrder, pageSize]);

  const totalItems = sortedProfiles.length;
  const effectivePageSize = pageSize === "ALL" ? totalItems : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / (effectivePageSize || 1)));

  const paginatedProfiles = useMemo(() => {
    if (pageSize === "ALL") return sortedProfiles;
    const start = (currentPage - 1) * effectivePageSize;
    return sortedProfiles.slice(start, start + effectivePageSize);
  }, [sortedProfiles, currentPage, pageSize, effectivePageSize]);

  // Tab 8 Calendar Filters & Counts
  const filteredCalendar = useMemo(() => {
    return calendar.filter((ev) => {
      // 1. Region filter
      if (calRegion === "G10") {
        if (!ev.iso3 || !G10_ISO3_CODES.has(ev.iso3.toUpperCase())) return false;
      } else if (calRegion !== "ALL") {
        if (ev.region !== calRegion) return false;
      }

      // 2. Impact filter
      if (calImpact !== "ALL") {
        if (ev.impact !== calImpact) return false;
      }

      // 3. Category filter
      if (calCategory !== "ALL") {
        if (ev.category !== calCategory) return false;
      }

      // 4. Search query
      if (calSearch.trim()) {
        const q = calSearch.toLowerCase().trim();
        const matchCountry = ev.country.toLowerCase().includes(q);
        const matchEvent = ev.event.toLowerCase().includes(q);
        const matchSource = ev.source.toLowerCase().includes(q);
        const matchIso = ev.iso3?.toLowerCase().includes(q);
        const matchCurrency = ev.currency?.toLowerCase().includes(q);
        if (!matchCountry && !matchEvent && !matchSource && !matchIso && !matchCurrency) {
          return false;
        }
      }

      return true;
    });
  }, [calendar, calRegion, calImpact, calCategory, calSearch]);

  const calCounts = useMemo(() => {
    const all = calendar.length;
    const g10 = calendar.filter((e) => e.iso3 && G10_ISO3_CODES.has(e.iso3.toUpperCase())).length;
    const americas = calendar.filter((e) => e.region === "Americas").length;
    const europe = calendar.filter((e) => e.region === "Europe").length;
    const apac = calendar.filter((e) => e.region === "Asia-Pacific").length;
    const mideast = calendar.filter((e) => e.region === "Middle East").length;
    const africa = calendar.filter((e) => e.region === "Africa").length;
    const uniqueCountries = new Set(calendar.map((e) => e.country)).size;
    return { all, g10, americas, europe, apac, mideast, africa, uniqueCountries };
  }, [calendar]);

  const handleTableSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  const TableSortIndicator = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-2.5 h-2.5 opacity-30 ml-1 inline" />;
    }
    return sortOrder === "asc" ? (
      <ChevronUp className="w-2.5 h-2.5 text-amber-500 dark:text-amber-400 ml-1 inline" />
    ) : (
      <ChevronDown className="w-2.5 h-2.5 text-amber-500 dark:text-amber-400 ml-1 inline" />
    );
  };

  // Color Helper Functions
  const getGrowthColor = (val: number) => {
    if (val > 2.0) return "text-emerald-600 dark:text-emerald-400 font-semibold";
    if (val >= 0) return "text-amber-600 dark:text-amber-400 font-semibold";
    return "text-rose-600 dark:text-rose-400 font-semibold";
  };

  const getInflationColor = (val: number) => {
    if (val < 2.5) return "text-emerald-600 dark:text-emerald-400 font-semibold";
    if (val <= 4.0) return "text-amber-600 dark:text-amber-400 font-semibold";
    return "text-rose-600 dark:text-rose-400 font-semibold";
  };

  const getSpreadColor = (bps: number) => {
    if (bps > 100) return "text-rose-600 dark:text-rose-400 font-mono";
    if (bps < -50) return "text-emerald-600 dark:text-emerald-400 font-mono";
    return "text-[var(--text-muted)] font-mono";
  };

  // Data Provenance Tooltip
  const ProvenanceBadge = ({
    point,
    label,
  }: {
    point: MacroDataPoint<number>;
    label: string;
  }) => (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center text-[var(--text-muted)]/60 hover:text-amber-500 dark:hover:text-amber-400 transition-colors ml-1 p-0.5 rounded cursor-pointer"
            aria-label={`Source for ${label}`}
          >
            <Info className="h-2.5 w-2.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          className="max-w-xs p-2.5 bg-slate-950 text-slate-100 border border-slate-800 text-[10px] font-mono rounded shadow-xl z-50"
        >
          <div className="font-bold text-amber-400 uppercase tracking-wider mb-1">
            {label}
          </div>
          <div className="space-y-0.5 text-slate-300">
            <div>
              <span className="text-slate-500">Source:</span> {point.source}
            </div>
            <div>
              <span className="text-slate-500">Period:</span> {point.period}
            </div>
            {point.sourceUrl && (
              <a
                href={point.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-400 hover:underline pt-0.5"
              >
                Official Verification <ExternalLink className="h-2 w-2" />
              </a>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );



  // Tabs List
  const TABS: Array<{ id: DeskTabId; code: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "matrix", code: "ECOW", label: "Sovereign Matrix", icon: Table2 },
    { id: "map", code: "GMAP", label: "Geo Radar & Map", icon: Globe },
    { id: "comparison", code: "COMP", label: "Comparison Benchmark", icon: BarChart3 },
    { id: "yields", code: "YCRV", label: "Yield Curves & Debt", icon: TrendingUp },
    { id: "banks", code: "CBAN", label: "Central Banks & Carry", icon: Landmark },
    { id: "commodities", code: "COMM", label: "Commodities & Flows", icon: Flame },
    { id: "transmissions", code: "SCEN", label: "Macro Scenario Lab", icon: Zap },
    { id: "calendar", code: "CALN", label: "Economic Calendar", icon: Calendar },
  ];

  return (
    <div className="w-full flex flex-col font-sans select-text space-y-2 sm:space-y-2.5">
      {/* ─────────────────────────────────────────────────────────────
          1. INTEGRATED COMMAND HEADER & KPI DESK (UNIFIED PANEL)
          ───────────────────────────────────────────────────────────── */}
      <div className="panel w-full overflow-hidden rounded-none sm:rounded-xl border-x-0 sm:border-x transition-all shrink-0">
        {/* Top: Institutional Command Header Ribbon */}
        <div className="w-full h-6 sm:h-7 px-2 sm:px-2.5 flex flex-row items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-2)]/40 overflow-hidden whitespace-nowrap">
          {/* Left: Terminal Identity & Telemetry — strictly left-aligned */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="flex items-center gap-1.5 font-mono">
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
              </span>
              <Terminal className="h-2.5 w-2.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)]">
                WOWS <span className="text-amber-600 dark:text-amber-400">MACRO DESK</span>
              </span>
              <span className="text-[7.5px] font-mono px-1 py-0 bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)] rounded">
                ECOW
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-1 text-[8.5px] font-mono text-[var(--text-muted)] border-l border-[var(--line)] pl-2 shrink-0">
              <Clock className="h-2.5 w-2.5 text-[var(--text-muted)]" />
              <span>{currentTime || "LIVE UTC"}</span>
            </div>

            <div className="hidden lg:flex items-center gap-1 text-[8px] font-mono text-[var(--text-muted)] border-l border-[var(--line)] pl-2 shrink-0">
              <span className="opacity-70">FEEDS:</span>
              <span className="font-semibold text-[var(--text-primary)]">FRED</span>
              <span>•</span>
              <span className="font-semibold text-[var(--text-primary)]">World Bank ({profiles.length})</span>
              <span>•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">12h Redis</span>
            </div>
          </div>

          {/* Right: Telemetry & Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* US Yield Curve Quick Status */}
            <div className="hidden md:flex items-center gap-1 px-1.5 py-0 bg-[var(--surface-2)]/60 border border-[var(--line)] text-[8px] font-mono rounded neu-inset-sm shrink-0">
              <span className="text-[var(--text-muted)]">10Y-2Y:</span>
              <span
                className={`font-bold ${
                  kpiData.spread.spreadPercent < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {kpiData.spread.spreadPercent > 0 ? "+" : ""}
                {kpiData.spread.spreadPercent.toFixed(2)}%
              </span>
              <span className="text-[7px] uppercase tracking-wider text-[var(--text-muted)]">
                ({kpiData.spread.status})
              </span>
            </div>

            {/* Sync Button */}
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="neu-inset-sm inline-flex items-center gap-1 px-1.5 h-5 text-[8.5px] font-mono font-bold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-primary)] border border-[var(--neu-rim-dark)] rounded transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              title="Refresh Live Data from External APIs"
            >
              {synced ? (
                <>
                  <Check className="h-2.5 w-2.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">SYNCED</span>
                </>
              ) : (
                <>
                  <RefreshCw
                    className={`h-2.5 w-2.5 text-amber-500 dark:text-amber-400 ${
                      syncing ? "animate-spin" : ""
                    }`}
                  />
                  <span>{syncing ? "SYNCING..." : "SYNC FEEDS"}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Bottom: Institutional KPI Summary Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-[var(--line)]">
          <div className="bg-[var(--surface-1)] px-3 py-2.5">
            <div className="text-[8px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              TOTAL OUTPUT (GDP)
            </div>
            <div className="text-base font-mono font-black text-[var(--text-primary)] mt-0.5">
              ${kpiData.totalGdpTrillions}T
            </div>
            <div className="text-[9px] font-mono text-[var(--text-muted)]">
              Across {profiles.length} Sovereigns
            </div>
          </div>

          <div className="bg-[var(--surface-1)] px-3 py-2.5">
            <div className="text-[8px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              AVG REAL GROWTH (YOY)
            </div>
            <div className="text-base font-mono font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              +{kpiData.avgGrowth}%
            </div>
            <div className="text-[9px] font-mono text-[var(--text-muted)]">
              Global Expansion Benchmark
            </div>
          </div>

          <div className="bg-[var(--surface-1)] px-3 py-2.5">
            <div className="text-[8px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              AVG CPI INFLATION
            </div>
            <div className="text-base font-mono font-black text-amber-600 dark:text-amber-400 mt-0.5">
              {kpiData.avgInflation}%
            </div>
            <div className="text-[9px] font-mono text-[var(--text-muted)]">
              Cross-Country Price Index
            </div>
          </div>

          <div className="bg-[var(--surface-1)] px-3 py-2.5">
            <div className="text-[8px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              FRED 10Y-2Y SPREAD
            </div>
            <div
              className={`text-base font-mono font-black mt-0.5 ${
                kpiData.spread.spreadPercent < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {kpiData.spread.spreadPercent > 0 ? "+" : ""}
              {kpiData.spread.spreadPercent.toFixed(2)}%
            </div>
            <div className="text-[9px] font-mono text-[var(--text-muted)] uppercase">
              Curve: {kpiData.spread.status}
            </div>
          </div>

          <div className="col-span-2 md:col-span-1 bg-[var(--surface-1)] px-3 py-2.5">
            <div className="text-[8px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              AVG POLICY RATE
            </div>
            <div className="text-base font-mono font-black text-sky-600 dark:text-sky-400 mt-0.5">
              {kpiData.avgPolicyRate}%
            </div>
            <div className="text-[9px] font-mono text-[var(--text-muted)]">
              {centralBanks.length} Central Banks Tracked
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. LIVE GLOBAL BENCHMARKS TICKER STRIP (S&P 500, BTC, GOLD)
          ───────────────────────────────────────────────────────────── */}
      <MacroTickerStrip />

      {/* ─────────────────────────────────────────────────────────────
          4. SHARP TAB NAVIGATION BAR (THEME-RESPONSIVE)
          ───────────────────────────────────────────────────────────── */}
      <div className="wows-card flex flex-row items-center rounded-none sm:rounded-xl border-x-0 sm:border-x overflow-x-auto no-scrollbar scroll-smooth p-1 gap-1 transition-all">
        {TABS.map((tab, idx) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 sm:px-3 sm:py-1 min-h-[38px] sm:min-h-[32px] font-mono text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider rounded-none sm:rounded-lg transition-all shrink-0 cursor-pointer ${
                isActive
                  ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 border border-amber-500/50 shadow-xs ring-1 ring-amber-500/20 font-black"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-1)]/50 border border-transparent"
              }`}
            >
              <span className="text-[9px] opacity-50 font-normal">
                [{idx + 1}]
              </span>
              <Icon className="h-3 w-3" />
              <span>{tab.label}</span>
              <span className="text-[8px] opacity-40 hidden lg:inline">
                ({tab.code})
              </span>
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. TAB CONTENT CONTAINER (THEME-RESPONSIVE PANEL)
          ───────────────────────────────────────────────────────────── */}
      <div className="panel w-full rounded-none sm:rounded-xl border-x-0 sm:border-x p-0 sm:p-4 transition-all">
        {/* =========================================================
            TAB 1: SOVEREIGN MATRIX (ECOW)
            ========================================================= */}
        {activeTab === "matrix" && (
          <div className="space-y-2.5">
            {/* Stable Presentation Selector (Zero Layout Shift) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 p-2 sm:p-0 pb-2 border-b border-[var(--line)] w-full">
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                <span className="text-[9px] font-mono text-[var(--text-muted)] uppercase tracking-wider font-bold shrink-0">
                  PRESENTATION:
                </span>
                <nav className="grid grid-cols-2 sm:flex sm:items-center gap-1 sm:gap-0.5 bg-[var(--surface-2)]/60 border border-[var(--line)] p-1 sm:p-0.5 rounded-none sm:rounded-lg text-[9.5px] font-mono w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setMatrixPresentation("heatmap")}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1 rounded-none sm:rounded-md transition-all cursor-pointer font-bold ${
                      matrixPresentation === "heatmap"
                        ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-black shadow-xs border border-amber-500/30"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    <span>Heatmap Stack</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixPresentation("ledger")}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1 rounded-none sm:rounded-md transition-all cursor-pointer font-bold ${
                      matrixPresentation === "ledger"
                        ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-black shadow-xs border border-amber-500/30"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    <span>Classic Ledger Table</span>
                  </button>
                </nav>
              </div>

              <div className="text-[9.5px] font-mono text-[var(--text-muted)] hidden sm:inline">
                {matrixPresentation === "heatmap"
                  ? "Multi-Pillar Normalized Signals • Daily Feeds"
                  : `Tracking ${filteredProfiles.length} Sovereign Profiles`}
              </div>
            </div>

            {matrixPresentation === "heatmap" ? (
              <GlobalMacroHeatmapMatrix profiles={profiles} />
            ) : (
              <div className="space-y-2.5">
                {/* Table Filter Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-[var(--line)]">
              {/* Region Chips */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar font-mono text-[10px]">
                {[
                  { id: "ALL", label: `ALL (${regionCounts.all})` },
                  { id: "G7", label: `G7 (${regionCounts.g7})` },
                  { id: "EUROPE", label: `EUROPE (${regionCounts.europe})` },
                  { id: "APAC", label: `APAC (${regionCounts.apac})` },
                  { id: "AMERICAS", label: `AMERICAS (${regionCounts.americas})` },
                  { id: "MIDDLE_EAST", label: `MID EAST (${regionCounts.middleEast})` },
                  { id: "AFRICA", label: `AFRICA (${regionCounts.africa})` },
                  { id: "EMERGING", label: `EMERGING (${regionCounts.emerging})` },
                ].map((reg) => (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => setSelectedRegion(reg.id)}
                    className={`px-2.5 py-1 rounded-md border uppercase font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      selectedRegion === reg.id
                        ? "bg-[var(--text-primary)] text-[var(--surface-0)] font-bold border-transparent shadow-sm"
                        : "border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {reg.label}
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  placeholder="Filter economy, ISO, currency..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full sm:w-64 bg-[var(--surface-2)]/60 border border-[var(--line)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 text-xs font-mono rounded-lg pl-8 pr-3 py-1 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Dense Sovereign Table */}
            <div className="overflow-x-auto no-scrollbar border border-[var(--line)] rounded-lg">
              <table className="w-full text-left text-[11px] font-mono">
                <thead>
                  <tr className="bg-[var(--surface-2)] border-b border-[var(--line)] text-[9px] uppercase font-bold text-[var(--text-muted)] tracking-wider">
                    <th
                      className="py-2 px-2.5 cursor-pointer hover:text-[var(--text-primary)]"
                      onClick={() => handleTableSort("name")}
                    >
                      SOVEREIGN <TableSortIndicator field="name" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)]"
                      onClick={() => handleTableSort("gdp")}
                    >
                      GDP ($T) <TableSortIndicator field="gdp" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)]"
                      onClick={() => handleTableSort("gdpGrowth")}
                    >
                      REAL GROWTH <TableSortIndicator field="gdpGrowth" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)]"
                      onClick={() => handleTableSort("inflation")}
                    >
                      CPI INFLATION <TableSortIndicator field="inflation" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)]"
                      onClick={() => handleTableSort("policyRate")}
                    >
                      POLICY RATE <TableSortIndicator field="policyRate" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)]"
                      onClick={() => handleTableSort("yield10Y")}
                    >
                      10Y BOND <TableSortIndicator field="yield10Y" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)] hidden md:table-cell"
                      onClick={() => handleTableSort("spreadVsUs")}
                    >
                      SPREAD VS US <TableSortIndicator field="spreadVsUs" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)] hidden lg:table-cell"
                      onClick={() => handleTableSort("debtToGDP")}
                    >
                      DEBT/GDP <TableSortIndicator field="debtToGDP" />
                    </th>
                    <th
                      className="py-2 px-2.5 text-right cursor-pointer hover:text-[var(--text-primary)] hidden xl:table-cell"
                      onClick={() => handleTableSort("unemployment")}
                    >
                      UNEMPLOYMENT <TableSortIndicator field="unemployment" />
                    </th>
                    <th className="py-2 px-2.5 text-center">DOSSIER</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {paginatedProfiles.map((p, idx) => {
                    const spreadBps = Math.round(
                      (p.sovereign10YYield.value - us10YYield) * 100
                    );
                    const isEven = idx % 2 === 0;

                    return (
                      <tr
                        key={p.iso3}
                        className={`hover:bg-[var(--surface-2)]/80 transition-colors ${
                          isEven
                            ? "bg-[var(--surface-1)]"
                            : "bg-[var(--surface-2)]/30"
                        }`}
                      >
                        {/* Sovereign Name & Flags */}
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <Link
                            href={`/economy/${p.iso3.toLowerCase()}`}
                            className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)] hover:text-amber-500 group"
                          >
                            <span className="text-sm">{p.flag}</span>
                            <span className="text-[12px] group-hover:underline">
                              {p.name}
                            </span>
                            <span className="text-[9px] font-normal text-[var(--text-muted)]">
                              [{p.iso3} • {p.currency}]
                            </span>
                          </Link>
                        </td>

                        {/* Nominal GDP */}
                        <td className="py-2 px-2.5 text-right font-medium text-[var(--text-strong)] whitespace-nowrap">
                          ${(p.gdpNominal?.value ?? 0).toFixed(2)}T
                          {p.gdpNominal && (
                            <ProvenanceBadge
                              point={p.gdpNominal}
                              label={`${p.name} Nominal GDP`}
                            />
                          )}
                        </td>

                        {/* Real Growth */}
                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                          <span className={getGrowthColor(p.gdpGrowthYoY.value)}>
                            {p.gdpGrowthYoY.value > 0 ? "+" : ""}
                            {p.gdpGrowthYoY.value.toFixed(1)}%
                          </span>
                          <ProvenanceBadge
                            point={p.gdpGrowthYoY}
                            label={`${p.name} Real GDP Growth`}
                          />
                        </td>

                        {/* Inflation */}
                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                          <span className={getInflationColor(p.inflationCPI.value)}>
                            {p.inflationCPI.value.toFixed(1)}%
                          </span>
                          <ProvenanceBadge
                            point={p.inflationCPI}
                            label={`${p.name} CPI Inflation`}
                          />
                        </td>

                        {/* Policy Rate */}
                        <td className="py-2 px-2.5 text-right font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                          {p.policyRate.value.toFixed(2)}%
                          <ProvenanceBadge
                            point={p.policyRate}
                            label={`${p.name} Policy Rate`}
                          />
                        </td>

                        {/* 10Y Yield */}
                        <td className="py-2 px-2.5 text-right font-semibold text-[var(--text-strong)] whitespace-nowrap">
                          {p.sovereign10YYield.value.toFixed(2)}%
                          <ProvenanceBadge
                            point={p.sovereign10YYield}
                            label={`${p.name} 10Y Sovereign Yield`}
                          />
                        </td>

                        {/* Spread vs US 10Y (bps) */}
                        <td className="py-2 px-2.5 text-right hidden md:table-cell whitespace-nowrap">
                          <span className={getSpreadColor(spreadBps)}>
                            {p.iso2 === "US"
                              ? "BENCHMARK"
                              : `${spreadBps > 0 ? "+" : ""}${spreadBps} bps`}
                          </span>
                        </td>

                        {/* Debt to GDP */}
                        <td className="py-2 px-2.5 text-right text-[var(--text-muted)] hidden lg:table-cell whitespace-nowrap">
                          {p.debtToGDP.value.toFixed(0)}%
                          <ProvenanceBadge
                            point={p.debtToGDP}
                            label={`${p.name} Public Debt-to-GDP`}
                          />
                        </td>

                        {/* Unemployment */}
                        <td className="py-2 px-2.5 text-right text-[var(--text-muted)] hidden xl:table-cell whitespace-nowrap">
                          {p.unemploymentRate.value.toFixed(1)}%
                          <ProvenanceBadge
                            point={p.unemploymentRate}
                            label={`${p.name} Unemployment Rate`}
                          />
                        </td>

                        {/* Dossier Action Link */}
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <Link
                            href={`/economy/${p.iso3.toLowerCase()}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 rounded border border-amber-500/20 transition-colors"
                          >
                            <span>Dossier</span>
                            <ExternalLink className="h-2 w-2" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination & Page Size Control Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-1 text-[10px] font-mono text-[var(--text-muted)]">
              <div>
                Showing{" "}
                <span className="font-bold text-[var(--text-primary)]">
                  {totalItems === 0
                    ? 0
                    : pageSize === "ALL"
                    ? `1–${totalItems}`
                    : `${(currentPage - 1) * (effectivePageSize as number) + 1}–${Math.min(
                        currentPage * (effectivePageSize as number),
                        totalItems
                      )}`}
                </span>{" "}
                of <span className="font-bold text-[var(--text-primary)]">{totalItems}</span> sovereigns
              </div>

              <div className="flex items-center gap-3">
                {/* Page Size Selector */}
                <div className="flex items-center gap-1">
                  <span className="text-[9px] uppercase font-bold text-[var(--text-muted)]">Show:</span>
                  {([25, 50, 100, "ALL"] as const).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setPageSize(size)}
                      className={`neu-ticker-box px-2 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                        pageSize === size
                          ? "bg-white dark:bg-[var(--surface-2)] text-amber-600 dark:text-amber-400 border border-amber-500/50 shadow-xs font-black ring-1 ring-amber-500/20"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--line)]"
                      }`}
                    >
                      {size === "ALL" ? "All" : size}
                    </button>
                  ))}
                </div>

                {/* Page Navigation Buttons */}
                {pageSize !== "ALL" && totalPages > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(1)}
                      className="neu-ticker-box px-2 py-0.5 rounded text-[9px] font-bold border border-[var(--line)] disabled:opacity-40 disabled:cursor-not-allowed hover:text-[var(--text-primary)] cursor-pointer"
                      title="First Page"
                    >
                      &laquo;
                    </button>
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="neu-ticker-box px-2 py-0.5 rounded text-[9px] font-bold border border-[var(--line)] disabled:opacity-40 disabled:cursor-not-allowed hover:text-[var(--text-primary)] cursor-pointer"
                      title="Previous Page"
                    >
                      &lsaquo; Prev
                    </button>

                    <span className="px-1 text-[9px]">
                      Page <strong className="text-[var(--text-primary)]">{currentPage}</strong> of{" "}
                      <strong className="text-[var(--text-primary)]">{totalPages}</strong>
                    </span>

                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="neu-ticker-box px-2 py-0.5 rounded text-[9px] font-bold border border-[var(--line)] disabled:opacity-40 disabled:cursor-not-allowed hover:text-[var(--text-primary)] cursor-pointer"
                      title="Next Page"
                    >
                      Next &rsaquo;
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage(totalPages)}
                      className="neu-ticker-box px-2 py-0.5 rounded text-[9px] font-bold border border-[var(--line)] disabled:opacity-40 disabled:cursor-not-allowed hover:text-[var(--text-primary)] cursor-pointer"
                      title="Last Page"
                    >
                      &raquo;
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    )}

        {/* =========================================================
            TAB 2: GEO RADAR & CHOROPLETH WORLD MAP (GMAP)
            ========================================================= */}
        {activeTab === "map" && (
          <div className="space-y-3">
            <MacroWorldMap profiles={profiles} />
          </div>
        )}

        {/* =========================================================
            TAB 3: COMPARISON BENCHMARK (COMP)
            ========================================================= */}
        {activeTab === "comparison" && (
          <MacroBenchmarkVisualizer profiles={profiles} />
        )}

        {/* =========================================================
            TAB 3: YIELD CURVES & SOVEREIGN DEBT (YCRV)
            ========================================================= */}
        {activeTab === "yields" && (
          <div className="space-y-4">
            {/* US Curve Inversion Cockpit */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Left: US Inversion Active Card */}
              <div className="lg:col-span-5 p-3.5 bg-[var(--surface-2)]/50 border border-[var(--line)] rounded-lg flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
                      FRED LIVE INVERSION TELEMETRY
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider ${
                        yieldSpreads.find((s) => s.id === selectedSpreadId)?.status ===
                        "inverted"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                          : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                      }`}
                    >
                      {yieldSpreads.find((s) => s.id === selectedSpreadId)?.status ===
                      "inverted" ? (
                        <>
                          <AlertTriangle className="h-2.5 w-2.5" /> INVERTED
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-2.5 w-2.5" /> STEEPENING / NORMAL
                        </>
                      )}
                    </span>
                  </div>

                  {/* Spread Switcher Tabs */}
                  <div className="flex items-center gap-1 mt-2.5 font-mono text-xs">
                    {yieldSpreads.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setSelectedSpreadId(s.id)}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                          selectedSpreadId === s.id
                            ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 border border-[var(--line)] shadow-sm font-bold"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {s.shortName}
                      </button>
                    ))}
                  </div>

                  {/* Active Spread Highlight */}
                  {(() => {
                    const active =
                      yieldSpreads.find((s) => s.id === selectedSpreadId) ||
                      yieldSpreads[0];
                    return (
                      <div className="mt-4 space-y-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-mono font-black text-[var(--text-primary)]">
                            {active.spreadPercent > 0 ? "+" : ""}
                            {active.spreadPercent.toFixed(2)}%
                          </span>
                          <span className="text-xs font-mono text-[var(--text-muted)]">
                            ({active.spreadBps} bps)
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {active.historicalInterpretation}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                <div className="text-[10px] font-mono text-[var(--text-muted)] pt-2 border-t border-[var(--line)]">
                  Data provenance: St. Louis Federal Reserve Economic Data (FRED). Series: T10Y2Y / T10Y3M.
                </div>
              </div>

              {/* Right: Sovereign 10Y Matrix vs US */}
              <div className="lg:col-span-7 border border-[var(--line)] rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-[var(--surface-2)] border-b border-[var(--line)] flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-[var(--text-primary)] uppercase tracking-wider">
                    GLOBAL SOVEREIGN 10-YEAR SPREAD MATRIX VS. US BENCHMARK
                  </span>
                  <span className="text-[9px] font-mono text-[var(--text-muted)]">
                    US 10Y: {us10YYield.toFixed(2)}%
                  </span>
                </div>
                <div className="overflow-x-auto no-scrollbar max-h-96">
                  <table className="w-full text-left text-[11px] font-mono">
                    <thead className="sticky top-0 bg-[var(--surface-1)]">
                      <tr className="border-b border-[var(--line)] text-[9px] text-[var(--text-muted)] uppercase">
                        <th className="py-1.5 px-3">SOVEREIGN</th>
                        <th className="py-1.5 px-3">BOND NAME</th>
                        <th className="py-1.5 px-3 text-right">10Y YIELD</th>
                        <th className="py-1.5 px-3 text-right">SPREAD (BPS)</th>
                        <th className="py-1.5 px-3 text-center">1M TREND</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {sovereignBonds.map((b) => (
                        <tr
                          key={b.country}
                          className="hover:bg-[var(--surface-2)]/60 transition-colors"
                        >
                          <td className="py-1.5 px-3 whitespace-nowrap">
                            <span className="mr-1.5">{b.flag}</span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {b.country}
                            </span>
                            <span className="text-[9px] text-[var(--text-muted)] ml-1">
                              ({b.currency})
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-[var(--text-muted)] text-[10px] whitespace-nowrap">
                            {b.bondName}
                          </td>
                          <td className="py-1.5 px-3 text-right font-bold text-[var(--text-strong)] whitespace-nowrap">
                            {b.yieldPercent.toFixed(2)}%
                          </td>
                          <td className="py-1.5 px-3 text-right font-bold whitespace-nowrap">
                            <span className={getSpreadColor(b.spreadVsUS)}>
                              {b.spreadVsUS > 0 ? "+" : ""}
                              {b.spreadVsUS} bps
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                b.trend1M === "falling"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : b.trend1M === "rising"
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                  : "bg-slate-500/10 text-[var(--text-muted)]"
                              }`}
                            >
                              {b.trend1M}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 4: CENTRAL BANKS & FX CARRY DESK (CBAN)
            ========================================================= */}
        {activeTab === "banks" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Left: Central Bank Policy Rates & Overnight Benchmarks */}
              <div className="lg:col-span-8 border border-[var(--line)] rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-[var(--surface-2)] border-b border-[var(--line)] flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-[var(--text-primary)] uppercase tracking-wider">
                    CENTRAL BANK POLICY RATES & OVERNIGHT RFR ({centralBanks.length} INSTITUTIONS)
                  </span>
                  <span className="text-[9px] font-mono text-[var(--text-muted)]">
                    Target vs. Overnight Reference Index
                  </span>
                </div>
                <div className="overflow-x-auto no-scrollbar max-h-96">
                  <table className="w-full text-left text-[11px] font-mono">
                    <thead className="sticky top-0 bg-[var(--surface-1)]">
                      <tr className="border-b border-[var(--line)] text-[9px] text-[var(--text-muted)] uppercase">
                        <th className="py-1.5 px-3">CENTRAL BANK</th>
                        <th className="py-1.5 px-3">POLICY TARGET</th>
                        <th className="py-1.5 px-3 text-right">POLICY %</th>
                        <th className="py-1.5 px-3">OVERNIGHT RFR (SOFR/€STR)</th>
                        <th className="py-1.5 px-3 text-right">M2 / ASSETS</th>
                        <th className="py-1.5 px-3 text-center">STANCE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {centralBanks.map((cb) => (
                        <tr
                          key={cb.id}
                          className="hover:bg-[var(--surface-2)]/60 transition-colors"
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="mr-1.5">{cb.flag}</span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {cb.name}
                            </span>
                            <span className="text-[9px] text-[var(--text-muted)] ml-1">
                              ({cb.currency})
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[var(--text-muted)] whitespace-nowrap text-[10px]">
                            {cb.rateName}
                          </td>
                          <td className="py-2 px-3 text-right font-black text-amber-600 dark:text-amber-400 whitespace-nowrap text-xs">
                            {cb.currentRate.value.toFixed(2)}%
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {cb.overnightBenchmark ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--line)] text-[9px] font-mono">
                                <span className="font-bold text-sky-600 dark:text-sky-400">
                                  {cb.overnightBenchmark.code}:
                                </span>
                                <span className="text-[var(--text-primary)] font-semibold">
                                  {cb.overnightBenchmark.rate.toFixed(2)}%
                                </span>
                              </span>
                            ) : (
                              <span className="text-[9px] text-[var(--text-muted)] opacity-50">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                            {cb.balanceSheetTrillions ? (
                              <span>
                                ${cb.balanceSheetTrillions}T{" "}
                                {cb.m2YoYGrowth !== undefined && (
                                  <span className="text-emerald-600 dark:text-emerald-400 text-[9px]">
                                    (+{cb.m2YoYGrowth}%)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="opacity-50">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[8px] font-bold uppercase ${
                                cb.stance === "hawkish"
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                                  : cb.stance === "dovish"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : "bg-slate-500/10 text-[var(--text-muted)]"
                              }`}
                            >
                              {cb.stance}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right: FX Carry Trade Differentials */}
              <div className="lg:col-span-4 border border-[var(--line)] rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-[var(--surface-2)] border-b border-[var(--line)]">
                  <span className="text-[10px] font-mono font-bold text-[var(--text-primary)] uppercase tracking-wider">
                    FX CARRY SPREAD MATRIX (ANNUALIZED)
                  </span>
                </div>
                <div className="overflow-x-auto no-scrollbar max-h-96">
                  <table className="w-full text-left text-[11px] font-mono">
                    <thead className="sticky top-0 bg-[var(--surface-1)]">
                      <tr className="border-b border-[var(--line)] text-[9px] text-[var(--text-muted)] uppercase">
                        <th className="py-1.5 px-3">CURRENCY PAIR</th>
                        <th className="py-1.5 px-3 text-right">CARRY SPREAD</th>
                        <th className="py-1.5 px-3 text-center">DIRECTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {differentials.map((diff) => (
                        <tr
                          key={diff.pairSymbol}
                          className="hover:bg-[var(--surface-2)]/60 transition-colors"
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-bold text-[var(--text-primary)]">
                              {diff.pairSymbol}
                            </span>
                            <span className="text-[9px] text-[var(--text-muted)] ml-1">
                              ({diff.baseCurrency}/{diff.quoteCurrency})
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {diff.spread > 0 ? "+" : ""}
                            {diff.spread.toFixed(2)}%
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                diff.carryDirection === "long_base"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : diff.carryDirection === "short_base"
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                                  : "bg-slate-500/10 text-[var(--text-muted)]"
                              }`}
                            >
                              {diff.carryDirection.replace("_", " ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 5: COMMODITIES & FLOWS (COMM)
            ========================================================= */}
        {activeTab === "commodities" && (
          <div className="space-y-4">
            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-[10px] font-mono">
              {[
                { id: "ALL", label: `ALL (${commodityFlows.length})` },
                { id: "Energy", label: "ENERGY" },
                { id: "Industrial Metals", label: "INDUSTRIAL METALS" },
                { id: "Precious Metals", label: "PRECIOUS METALS" },
                { id: "Agriculture", label: "AGRICULTURE" },
                { id: "Maritime Shipping", label: "MARITIME SHIPPING (BDI / WCI)" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCommodityCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md border uppercase font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    selectedCommodityCategory === cat.id
                      ? "bg-[var(--text-primary)] text-[var(--surface-0)] font-bold border-transparent shadow-sm"
                      : "border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredCommodities.map((comm) => (
                <div
                  key={comm.id}
                  className="p-3 bg-[var(--surface-2)]/50 border border-[var(--line)] rounded-lg space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-[var(--text-primary)]">
                      {comm.name}
                    </span>
                    <span className="px-1.5 py-0.2 text-[9px] font-mono font-semibold uppercase bg-[var(--surface-1)] text-[var(--text-muted)] rounded border border-[var(--line)]">
                      {comm.category}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <div>
                      <span className="text-[9px] text-[var(--text-muted)] opacity-70">Indicator:</span>{" "}
                      <span className="font-black text-[var(--text-strong)]">
                        {comm.priceIndicator}
                      </span>
                      {comm.unit && (
                        <span className="text-[9px] text-[var(--text-muted)] ml-1">
                          {comm.unit}
                        </span>
                      )}
                    </div>
                    {comm.change24h !== undefined && (
                      <span
                        className={`text-[10px] font-bold ${
                          comm.change24h > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : comm.change24h < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {comm.change24h > 0 ? "+" : ""}
                        {comm.change24h.toFixed(2)}%
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[var(--text-muted)] leading-snug">
                    {comm.macroImpact}
                  </div>

                  <div className="pt-2 border-t border-[var(--line)] text-[9px] font-mono text-[var(--text-muted)]">
                    <div>
                      Net Exporters:{" "}
                      {comm.netExporters
                        .map((e) => `${e.flag} ${e.country} (${e.share})`)
                        .join(", ")}
                    </div>
                    <div className="mt-0.5">
                      Net Importers:{" "}
                      {comm.netImporters
                        .map((e) => `${e.flag} ${e.country} (${e.share})`)
                        .join(", ")}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Maritime Chokepoint Risk Radar */}
            <div className="border border-[var(--line)] rounded-lg p-3 bg-[var(--surface-1)] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--text-primary)]">
                <Ship className="h-4 w-4 text-sky-500" />
                <span>GLOBAL MARITIME CHOKEPOINTS RISK MONITOR</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Strategic straits and shipping canals governing global crude oil, LNG, and fertilizer containerized trade flows.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1 font-mono text-[10px]">
                {[
                  { name: "Strait of Hormuz", vol: "21M bpd (21% oil)", risk: "ELEVATED", riskColor: "text-rose-500" },
                  { name: "Strait of Malacca", vol: "16M bpd (Far East)", risk: "MODERATE", riskColor: "text-amber-500" },
                  { name: "Bab el-Mandeb / Red Sea", vol: "8.8M bpd & Suez traffic", risk: "HIGH", riskColor: "text-rose-500" },
                  { name: "Suez Canal", vol: "12% global trade", risk: "MODERATE", riskColor: "text-amber-500" },
                  { name: "Panama Canal", vol: "Freshwater draft cap", risk: "MONITORED", riskColor: "text-sky-500" },
                ].map((cp) => (
                  <div
                    key={cp.name}
                    className="p-2 bg-[var(--surface-2)]/60 border border-[var(--line)] rounded-md"
                  >
                    <div className="font-bold text-[var(--text-primary)]">{cp.name}</div>
                    <div className="text-[var(--text-muted)] text-[9px] mt-0.5">{cp.vol}</div>
                    <div className={`font-black text-[9px] mt-1 ${cp.riskColor}`}>
                      STATUS: {cp.risk}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 6: TRANSMISSIONS & MACRO AI (TRAN)
            ========================================================= */}
        {activeTab === "transmissions" && (
          <div className="w-full">
            <WorldEconomyAIExplorer />
          </div>
        )}

        {/* =========================================================
            TAB 8: ECONOMIC CALENDAR (CALN)
            ========================================================= */}
        {activeTab === "calendar" && (
          <div className="space-y-3">
            {/* Calendar Institutional Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 border-b border-[var(--line)] gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-xs font-mono font-bold text-[var(--text-primary)] uppercase tracking-wider">
                  SCHEDULED GLOBAL MACRO CATALYSTS & STATUTORY DECISIONS
                </span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  {filteredCalendar.length} OF {calendar.length} CATALYSTS
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
                <span>{calCounts.uniqueCountries} SOVEREIGNS</span>
                <span>•</span>
                <span>39 CENTRAL BANKS</span>
                <span>•</span>
                <span>G10 & EMERGING MARKETS</span>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col gap-2 p-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-1)]">
              {/* Region Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[9px] font-mono font-bold text-[var(--text-muted)] uppercase mr-1">
                  REGION:
                </span>
                {[
                  { id: "ALL", label: `ALL (${calCounts.all})` },
                  { id: "G10", label: `G10 BLOC (${calCounts.g10})` },
                  { id: "Americas", label: `AMERICAS (${calCounts.americas})` },
                  { id: "Europe", label: `EUROPE (${calCounts.europe})` },
                  { id: "Asia-Pacific", label: `ASIA-PACIFIC (${calCounts.apac})` },
                  { id: "Middle East", label: `MIDDLE EAST (${calCounts.mideast})` },
                  { id: "Africa", label: `AFRICA (${calCounts.africa})` },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setCalRegion(r.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                      calRegion === r.id
                        ? "bg-[var(--accent)] text-white font-bold shadow-xs"
                        : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]/80"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {/* Sub-Filters: Category, Impact, and Search Input */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--line)]">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Category Filter */}
                  <div className="flex items-center gap-1">
                    <span className="text-[9px] font-mono font-bold text-[var(--text-muted)] uppercase">
                      CATALYST:
                    </span>
                    {CALENDAR_CATALYST_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCalCategory(cat.id)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono transition-all cursor-pointer ${
                          calCategory === cat.id
                            ? "bg-[var(--surface-2)] text-amber-600 dark:text-amber-400 font-bold border border-[var(--line)] shadow-xs ring-1 ring-amber-500/40"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Impact Filter */}
                  <div className="flex items-center gap-1 pl-2 border-l border-[var(--line)]">
                    <span className="text-[9px] font-mono font-bold text-[var(--text-muted)] uppercase">
                      IMPACT:
                    </span>
                    {(["ALL", "high", "medium"] as const).map((imp) => (
                      <button
                        key={imp}
                        type="button"
                        onClick={() => setCalImpact(imp)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase transition-colors cursor-pointer ${
                          calImpact === imp
                            ? "bg-[var(--surface-2)] text-[var(--text-strong)] font-bold border border-[var(--line)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {imp === "ALL" ? "ALL" : imp}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Instant Live Search Input */}
                <div className="relative min-w-[200px] sm:w-64">
                  <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                  <input
                    type="text"
                    value={calSearch}
                    onChange={(e) => setCalSearch(e.target.value)}
                    placeholder="Search country, event, ISO..."
                    className="w-full pl-6 pr-6 py-1 bg-[var(--surface-2)] border border-[var(--line)] rounded text-[10px] font-mono text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--accent)]"
                  />
                  {calSearch && (
                    <button
                      type="button"
                      onClick={() => setCalSearch("")}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Calendar Data Table (Capped at ~18 country rows height in a scrollable container) */}
            <div className="overflow-x-auto overflow-y-auto max-h-[640px] border border-[var(--line)] rounded-lg relative shadow-xs">
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="sticky top-0 z-10 bg-[var(--surface-2)] shadow-xs">
                  <tr className="border-b border-[var(--line)] bg-[var(--surface-2)] text-[9px] text-[var(--text-muted)] uppercase">
                    <th className="py-2 px-3 whitespace-nowrap bg-[var(--surface-2)]">DATE / TIME (UTC)</th>
                    <th className="py-2 px-3 bg-[var(--surface-2)]">SOVEREIGN</th>
                    <th className="py-2 px-3 bg-[var(--surface-2)]">CATALYST EVENT</th>
                    <th className="py-2 px-3 text-center bg-[var(--surface-2)]">CATEGORY</th>
                    <th className="py-2 px-3 text-center bg-[var(--surface-2)]">IMPACT</th>
                    <th className="py-2 px-3 text-right bg-[var(--surface-2)]">CONSENSUS</th>
                    <th className="py-2 px-3 text-right bg-[var(--surface-2)]">PREVIOUS</th>
                    <th className="py-2 px-3 bg-[var(--surface-2)]">REPORTING AGENCY</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {filteredCalendar.length > 0 ? (
                    filteredCalendar.map((ev) => {
                      const evDate = new Date(ev.date);
                      return (
                        <tr
                          key={ev.id}
                          className="hover:bg-[var(--surface-2)]/60 transition-colors"
                        >
                          <td className="py-2 px-3 whitespace-nowrap text-[var(--text-muted)]">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {evDate.toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                timeZone: "UTC",
                              })}
                            </span>{" "}
                            <span>
                              {evDate.toLocaleTimeString("en-US", {
                                hour: "2-digit",
                                minute: "2-digit",
                                timeZone: "UTC",
                              })}{" "}
                              UTC
                            </span>
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-bold text-[var(--text-primary)]">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm leading-none">{ev.flag}</span>
                              <span>{ev.country}</span>
                              {ev.region && (
                                <span className="text-[8px] font-normal text-[var(--text-muted)] px-1 py-0.2 rounded bg-[var(--surface-2)]">
                                  {ev.region}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-semibold text-[var(--text-strong)]">
                            {ev.event}
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <span className="px-1.5 py-0.2 rounded text-[8px] font-bold uppercase bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)]">
                              {ev.category ?? "macro"}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase ${
                                ev.impact === "high"
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                              }`}
                            >
                              {ev.impact}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-[var(--text-primary)] whitespace-nowrap">
                            {ev.estimate != null ? `${ev.estimate}${ev.unit ?? ""}` : "—"}
                          </td>
                          <td className="py-2 px-3 text-right text-[var(--text-muted)] whitespace-nowrap">
                            {ev.previous != null ? `${ev.previous}${ev.unit ?? ""}` : "—"}
                          </td>
                          <td className="py-2 px-3 text-[var(--text-muted)] text-[10px] whitespace-nowrap">
                            {ev.source}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[var(--text-muted)]">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <AlertTriangle className="w-5 h-5 text-amber-500" />
                          <span className="text-xs font-semibold">
                            No macro catalyst events match your active filters.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCalRegion("ALL");
                              setCalImpact("ALL");
                              setCalCategory("ALL");
                              setCalSearch("");
                            }}
                            className="mt-1 px-3 py-1 rounded text-[10px] font-mono font-bold bg-[var(--accent)] text-white hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Calendar Institutional Provenance Banner */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-2 rounded-lg border border-[var(--line)] bg-[var(--surface-1)] text-[9px] font-mono text-[var(--text-muted)]">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  DATA LINEAGE: STATUTORY CENTRAL BANK SCHEDULES & NATIONAL STATISTICAL AGENCIES (BLS, DESTATIS, EUROSTAT, ONS, NBS, MOSPI, IBGE, INEGI, STATS SA)
                </span>
              </div>
              <span className="text-[var(--text-muted)]">
                OBSERVATION TIMESTAMPS STANDARDIZED TO UTC
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
