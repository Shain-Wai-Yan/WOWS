"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import {
  Scale,
  Activity,
  Layers,
  BarChart3,
  Bookmark,
  Calendar,
  Lock,
  LogIn,
  Terminal,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  ChevronRight,
  Zap,
  Sparkles,
  Brain,
  ExternalLink,
  Search,
  Clock,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  Maximize2,
  Columns,
  List,
  LayoutGrid,
  GitBranch,
} from "lucide-react";
import { authClient } from "@/lib/better-auth/client";
import type { MacroScenarioLabResult } from "@/app/api/macro/simulate/route";

const PRESET_SCENARIOS = [
  {
    id: "usdjpy_divergence",
    title: "USD/JPY Spread Compression (-50 bps)",
    shortName: "US-JP Spread (-50 bps)",
    category: "CARRY & FX",
    shockTag: "-50 bps spread",
    icon: Scale,
    query: "BoJ raises toward 0.75%, Fed cuts toward 4.00%, compressing US-Japan policy spread by 50 bps.",
  },
  {
    id: "oil_supply_shock",
    title: "Crude Oil Supply Disruption (+25%)",
    shortName: "Brent Supply Shock (+25%)",
    category: "COMMODITIES",
    shockTag: "+25% Brent",
    icon: Zap,
    query: "Physical crude oil transit bottleneck pushes Brent crude +25% from baseline.",
  },
  {
    id: "us10y_surge",
    title: "US 10Y Term Premium Spike (+75 bps)",
    shortName: "US 10Y Yield Spike (+75 bps)",
    category: "SOVEREIGN DEBT",
    shockTag: "+75 bps 10Y",
    icon: Activity,
    query: "US 10Y Treasury yield rises by 75 bps driven by widening fiscal deficits and term premium expansion.",
  },
  {
    id: "china_stimulus",
    title: "China Fiscal Stimulus & Reflation",
    shortName: "China Reflation & RRR",
    category: "EM CAPEX",
    shockTag: "PBoC RRR Cut",
    icon: Layers,
    query: "China coordinates PBoC RRR cut and special sovereign bond issuance for local debt recapitalization.",
  },
];

interface WorldEconomyAIExplorerProps {
  initialPrompt?: string;
}

type WorkspaceTab = "transmission" | "analogs" | "sensitivity" | "catalysts";
const WORKSPACE_TABS: WorkspaceTab[] = ["transmission", "analogs", "sensitivity", "catalysts"];
type SensitivityFilter = "ALL" | "WATCHLIST" | "POSITIVE" | "NEGATIVE" | "MIXED";
type LayoutMode = "split" | "full";

export default function WorldEconomyAIExplorer({
  initialPrompt,
}: WorldEconomyAIExplorerProps) {
  // Session Authentication Check
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const isAuthenticated = !!session?.user;

  const [activeScenarioId, setActiveScenarioId] = useState<string>("usdjpy_divergence");
  const [customQuery, setCustomQuery] = useState<string>(initialPrompt || "");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [labResult, setLabResult] = useState<MacroScenarioLabResult | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Terminal Layout & Navigation States (Eliminates vertical bubble stacking)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("transmission");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("split");
  const [sensitivityFilter, setSensitivityFilter] = useState<SensitivityFilter>("ALL");
  const [instrumentSearch, setInstrumentSearch] = useState<string>("");
  const [selectedEpisodeName, setSelectedEpisodeName] = useState<string | null>(null);
  const [expandedPhase, setExpandedPhase] = useState<number | null>(null);
  const [sensitivityViewMode, setSensitivityViewMode] = useState<"table" | "cards">("table");
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const tabListRef = useRef<HTMLDivElement>(null);

  // Automatically scroll active tab into view on mobile ribbon
  useEffect(() => {
    if (!tabListRef.current) return;
    const activeEl = tabListRef.current.querySelector('[aria-selected="true"]') as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [activeTab]);

  // Left & Right Arrow keyboard navigation across the 4 scenario analysis tabs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not intercept if user is typing in form inputs, textareas, search boxes, or selects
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
        setActiveTab((prev) => {
          const idx = WORKSPACE_TABS.indexOf(prev);
          const nextIdx = (idx + 1) % WORKSPACE_TABS.length;
          return WORKSPACE_TABS[nextIdx];
        });
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveTab((prev) => {
          const idx = WORKSPACE_TABS.indexOf(prev);
          const prevIdx = (idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
          return WORKSPACE_TABS[prevIdx];
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleTabKeyDown = (e: React.KeyboardEvent, currentTab: WorkspaceTab) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const idx = WORKSPACE_TABS.indexOf(currentTab);
      setActiveTab(WORKSPACE_TABS[(idx + 1) % WORKSPACE_TABS.length]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const idx = WORKSPACE_TABS.indexOf(currentTab);
      setActiveTab(WORKSPACE_TABS[(idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length]);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const deltaX = touchStartX - touchEndX;
    if (Math.abs(deltaX) > 50) {
      if (deltaX > 0) {
        // Swiped left -> advance to next tab
        setActiveTab((prev) => {
          const idx = WORKSPACE_TABS.indexOf(prev);
          return WORKSPACE_TABS[(idx + 1) % WORKSPACE_TABS.length];
        });
      } else {
        // Swiped right -> go to previous tab
        setActiveTab((prev) => {
          const idx = WORKSPACE_TABS.indexOf(prev);
          return WORKSPACE_TABS[(idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length];
        });
      }
    }
    setTouchStartX(null);
  };

  const runScenarioLab = useCallback(async (scenarioId: string, queryText: string) => {
    if (!isAuthenticated) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/macro/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId,
          query: queryText || undefined,
        }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Scenario evaluation failed");
      }

      setLabResult(data as MacroScenarioLabResult);
      if (data.telemetry?.historicalAnalogs?.episodes?.length > 0) {
        setSelectedEpisodeName(data.telemetry.historicalAnalogs.episodes[0].episode);
      }
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string } | null;
      if (errorObj?.name === "AbortError") {
        return;
      }
      console.error("[ScenarioLab] Error:", err);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to connect to Macro Scenario Lab"
      );
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [isAuthenticated]);

  // Auto-run baseline scenario on initial load if authenticated
  useEffect(() => {
    if (isAuthenticated && !labResult && !isLoading) {
      void runScenarioLab("usdjpy_divergence", "");
    }
  }, [isAuthenticated, labResult, isLoading, runScenarioLab]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customQuery.trim()) {
      void runScenarioLab("", customQuery.trim());
    }
  };

  const handlePresetSelect = (presetId: string) => {
    setActiveScenarioId(presetId);
    setCustomQuery("");
    void runScenarioLab(presetId, "");
  };

  const handleCopyBriefing = () => {
    if (!labResult) return;
    const { telemetry, aiBrief } = labResult;
    const text = `WOWS MACRO SCENARIO LAB [SCEN]: ${telemetry.title}
DISPATCH REF: SCEN-${telemetry.scenarioId.toUpperCase()}
TRIGGER ASSUMPTION: ${telemetry.triggerStatement}
CALCULATED AT: ${telemetry.calculatedAt}

=== 1. DETERMINISTIC POLICY SHOCKS ===
${telemetry.calculatedShocks
  .map(
    (s) =>
      `• ${s.label}: Baseline ${s.baseline} ➔ Scenario ${s.scenario} (${s.delta}) [Method: ${s.derivationMethod || "deterministic"}]`
  )
  .join("\n")}

=== 2. HISTORICAL ANALOG PRECEDENTS ===
Observed Median Outcome: ${telemetry.historicalAnalogs.observedMedianOutcome}
Observed Range: ${telemetry.historicalAnalogs.observedRange}
Dataset: ${telemetry.historicalAnalogs.sourceDataset}

=== 3. WATCHLIST & FACTOR SENSITIVITIES ===
${telemetry.instrumentSensitivities
  .map(
    (s) =>
      `• [${s.symbol}] ${s.name}: ${s.directionIcon} ${s.sensitivity} (${s.exposureFactor}) - ${s.rationale}${s.conditionality ? ` | Condition: ${s.conditionality}` : ""}`
  )
  .join("\n")}

=== 4. EXECUTIVE MACRO THESIS ===
${aiBrief.executiveThesis}

=== 5. KEY SCENARIO CAVEATS ===
${aiBrief.keyRisksAndCaveats.map((r, i) => `[Caveat 0${i + 1}] ${r}`).join("\n")}
`;

    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportJson = () => {
    if (!labResult) return;
    const jsonStr = JSON.stringify(labResult, null, 2);
    void navigator.clipboard.writeText(jsonStr);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const telemetry = labResult?.telemetry;
  const aiBrief = labResult?.aiBrief;

  const instrumentSensitivities = telemetry?.instrumentSensitivities;

  // Filter instruments based on tab filter & search
  const filteredInstruments = useMemo(() => {
    if (!instrumentSensitivities) return [];
    return instrumentSensitivities.filter((item) => {
      if (sensitivityFilter === "WATCHLIST" && !item.isWatchlistItem) return false;
      if (sensitivityFilter === "POSITIVE" && item.sensitivity !== "POSITIVE") return false;
      if (sensitivityFilter === "NEGATIVE" && item.sensitivity !== "NEGATIVE") return false;
      if (sensitivityFilter === "MIXED" && item.sensitivity !== "MIXED") return false;

      if (instrumentSearch.trim()) {
        const q = instrumentSearch.toLowerCase();
        return (
          item.symbol.toLowerCase().includes(q) ||
          (item.exposureChannel || item.exposureFactor || "").toLowerCase().includes(q) ||
          item.rationale.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [instrumentSensitivities, sensitivityFilter, instrumentSearch]);

  const spreadShock = telemetry?.calculatedShocks?.find((s) =>
    s.label.toLowerCase().includes("spread")
  );

  // ─────────────────────────────────────────────────────────────
  // 1. UNAUTHENTICATED TERMINAL RESTRICTION WORKSTATION
  // ─────────────────────────────────────────────────────────────
  if (!isAuthenticated && !sessionPending) {
    return (
      <div className="wows-card w-full rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden font-sans select-text shadow-xs">
        {/* Institutional Ribbon */}
        <div className="h-8 px-3 flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-2)]/60 text-[10.5px] font-mono">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-amber-500 tracking-wider">SCEN &lt;GO&gt;</span>
            <span className="text-[var(--line-strong)]">|</span>
            <span className="font-bold text-[var(--text-primary)] uppercase tracking-wide">
              Quantitative Macro Scenario Lab &middot; Access Clearance Required
            </span>
          </div>
          <span className="text-[9.5px] text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
            <Lock className="h-3 w-3" />
            OPERATOR AUTHENTICATION REQUIRED
          </span>
        </div>

        {/* Dense Architecture Overview */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="max-w-3xl space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9.5px] font-mono font-bold uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <ShieldAlert className="h-3 w-3" />
              Restricted Desk &middot; Level 2 Clearance
            </div>
            <h3 className="text-base sm:text-lg font-black text-[var(--text-primary)] tracking-tight">
              Deterministic Policy Shock Modeling &amp; Watchlist Transmission Desk
            </h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed font-sans">
              Test deterministic policy shocks against live central bank telemetry, evaluate empirical historical analog distributions, and stress-test factor sensitivities across your personal watchlist.
            </p>
          </div>

          {/* Integrated 4-Cell Ledger */}
          <div className="grid grid-cols-1 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] border border-[var(--line)] rounded-lg bg-[var(--surface-2)]/20 font-mono text-xs overflow-hidden">
            <div className="p-3 space-y-1">
              <span className="text-[8.5px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                01 &middot; LIVE TELEMETRY
              </span>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Fed EFFR 3.88% &middot; BoJ 0.50% &middot; Canonical Spot FX
              </p>
              <p className="text-[10px] text-[var(--text-muted)] font-sans">
                Statutory central bank feeds and unified market quotes.
              </p>
            </div>
            <div className="p-3 space-y-1">
              <span className="text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                02 &middot; SPREAD CALCULUS &amp; SHOCKS
              </span>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Spread: +338 bps ➔ +288 bps (-50 bps)
              </p>
              <p className="text-[10px] text-[var(--text-muted)] font-sans">
                Unhedged policy rate differential &amp; sovereign curves.
              </p>
            </div>
            <div className="p-3 space-y-1">
              <span className="text-[8.5px] font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider block">
                03 &middot; EMPIRICAL ANALOGS
              </span>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Median: -4.8% &middot; Regime-Weighted
              </p>
              <p className="text-[10px] text-[var(--text-muted)] font-sans">
                Historical precedent episodes with similarity weighting.
              </p>
            </div>
            <div className="p-3 space-y-1">
              <span className="text-[8.5px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block">
                04 &middot; WATCHLIST EXPOSURE
              </span>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                7 Asset Classes &middot; Personal Portfolio Filter
              </p>
              <p className="text-[10px] text-[var(--text-muted)] font-sans">
                Direct translation exposure &amp; multiple sensitivity.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--line)]">
            <Link
              href="/sign-in?redirect=/economy"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold text-xs shadow-xs transition-all cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Operator Sign In</span>
            </Link>
            <Link
              href="/sign-up?redirect=/economy"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-primary)] border border-[var(--line)] font-mono text-xs transition-colors cursor-pointer"
            >
              <span>Register Terminal Account</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wows-card w-full rounded-none sm:rounded-xl border-x-0 sm:border-x border-y sm:border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden font-sans select-text shadow-xs">
      {/* ─────────────────────────────────────────────────────────────
          1. UNIFIED TERMINAL CONTROL BAR (HEIGHT ~34px)
          ───────────────────────────────────────────────────────────── */}
      <div className="px-2.5 sm:px-3 py-1.5 border-b border-[var(--line)] bg-[var(--surface-2)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 text-[10px] font-mono w-full">
        {/* Left: Terminal Brand & Presets */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full sm:w-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-extrabold text-amber-500 tracking-wider">SCEN &lt;GO&gt;</span>
            <span className="text-[var(--line-strong)]">|</span>
          </div>

          {/* Segmented Preset Switcher (Full-width swipe on mobile, crisp flat tabs on desktop) */}
          <nav className="flex items-center gap-0.5 neu-inset-sm p-0.5 rounded-md overflow-x-auto no-scrollbar w-full sm:w-auto shrink-0">
            {PRESET_SCENARIOS.map((p) => {
              const isSelected = activeScenarioId === p.id && !customQuery;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePresetSelect(p.id)}
                  className={`px-2 py-0.5 rounded text-[9.5px] font-mono transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    isSelected
                      ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                  title={p.title}
                >
                  {p.shortName}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Workstation View Mode, Status & Actions */}
        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          {/* Layout Mode Switcher (Split vs Full) */}
          <div className="hidden lg:flex items-center gap-0.5 neu-inset-sm p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setLayoutMode("split")}
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono flex items-center gap-1 ${
                layoutMode === "split"
                  ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-bold shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
              title="Dual Console Split (Workbench + Memo)"
            >
              <Columns className="h-2.5 w-2.5" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("full")}
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono flex items-center gap-1 ${
                layoutMode === "full"
                  ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-bold shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
              title="Full-Width Ledger"
            >
              <Maximize2 className="h-2.5 w-2.5" />
              <span>Full</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            LIVE TELEMETRY
          </span>

          <button
            type="button"
            onClick={handleCopyBriefing}
            className="px-2 py-0.5 rounded text-[9.5px] font-mono bg-[var(--surface-1)] hover:bg-[var(--surface-2)] text-[var(--text-primary)] border border-[var(--line)] transition-all flex items-center gap-1 cursor-pointer"
            title="Copy Executive Brief"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? "Copied" : "Copy Brief"}</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. TERMINAL COMMAND LINE & ACTIVE SCENARIO STRIP (HEIGHT ~32px)
          ───────────────────────────────────────────────────────────── */}
      <div className="px-2.5 sm:px-3 py-1.5 sm:py-1 border-b border-[var(--line)] bg-[var(--surface-1)] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 text-xs font-mono w-full">
        {/* Command Input Form (Full-width on mobile, flex-1 on desktop) */}
        <form onSubmit={handleCustomSubmit} className="w-full sm:flex-1 sm:min-w-[280px]">
          <div className="flex items-center rounded-lg sm:rounded border border-[var(--line)] bg-[var(--surface-2)]/50 focus-within:border-amber-500 transition-colors w-full">
            <div className="pl-2 pr-1 text-amber-500 font-mono text-[10.5px] font-bold flex items-center gap-1 select-none">
              <Terminal className="h-3 w-3" />
              <span>&gt;</span>
            </div>
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="Simulate shock: 'BoJ hikes to 0.75%', 'US 10Y to 5.25%'..."
              className="w-full py-1.5 sm:py-1 pr-2 text-[10.5px] font-mono bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isLoading || !customQuery.trim()}
              className="px-3 sm:px-2.5 py-1 sm:py-0.5 mr-0.5 rounded text-[10px] font-mono font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              {isLoading ? "Running..." : "Exec"}
            </button>
          </div>
        </form>

        {/* Active Scenario Trigger Badge */}
        {telemetry && (
          <div className="text-[9.5px] sm:text-[10px] text-[var(--text-muted)] flex items-center justify-between sm:justify-start gap-1.5 w-full sm:w-auto shrink-0">
            <span className="font-bold text-[var(--text-primary)] uppercase shrink-0">TRIGGER:</span>
            <span className="text-[var(--text-muted)] truncate max-w-full sm:max-w-[320px] lg:max-w-[480px]">
              {telemetry.triggerStatement}
            </span>
          </div>
        )}
      </div>

      {/* Loading Bar */}
      {isLoading && (
        <div className="p-3 bg-amber-500/10 border-b border-[var(--line)] flex items-center justify-center gap-2 text-xs font-mono text-amber-600 dark:text-amber-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>EVALUATING SCENARIO SHOCKS AGAINST LIVE TELEMETRY MATRIX...</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 bg-rose-500/10 border-b border-[var(--line)] text-rose-600 dark:text-rose-400 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {telemetry && !isLoading && (
        <>
          {/* ─────────────────────────────────────────────────────────
              3. CONTIGUOUS TELEMETRY TICKER HUD (INTEGRATED SINGLE STRIP)
              ───────────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 divide-x divide-y lg:divide-y-0 divide-[var(--line)] border-b border-[var(--line)] bg-[var(--surface-1)] font-mono text-xs w-full">
            {telemetry.currentState.map((m, idx) => (
              <div
                key={idx}
                className={`px-2.5 sm:px-3 py-1.5 flex flex-col justify-between ${
                  idx === telemetry.currentState.length - 1 ? "col-span-2 sm:col-span-1" : ""
                }`}
              >
                <div className="flex items-center justify-between text-[9px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
                  <span className="truncate">{m.label}</span>
                  {m.source && <span className="opacity-60 text-[8px] truncate ml-1">{m.source}</span>}
                </div>
                <div className="flex items-baseline justify-between mt-0.5">
                  <span className="text-sm font-black text-[var(--text-primary)] tabular-nums">
                    {m.baseline}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] flex items-center gap-0.5 font-bold">
                    ➔ <span className="text-amber-600 dark:text-amber-400">{m.scenario}</span>
                  </span>
                </div>
                <div className="text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {m.delta}
                </div>
              </div>
            ))}
          </div>

          {/* Scenario Validation & Lineage Audit Strip */}
          {telemetry.scenarioValidation && (
            <div className="px-3 py-1.5 border-b border-[var(--line)] bg-[var(--surface-2)]/30 flex flex-wrap items-center justify-between text-[10px] font-mono gap-2">
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-bold border ${
                  telemetry.scenarioValidation.matchStatus === "parsed_query"
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                }`}>
                  AUDIT: {telemetry.scenarioValidation.matchStatus === "parsed_query" ? "PARSED INTENT" : "PRESET BASELINE"}
                </span>
                <span className="text-[var(--text-secondary)] font-medium">
                  {telemetry.scenarioValidation.requested.description}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {telemetry.scenarioValidation.applied.description}
                </span>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────
              4. MAIN SPLIT-PANE WORKSPACE (DESKTOP DUAL CONSOLE)
              ───────────────────────────────────────────────────────── */}
          <div
            className={`grid divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)] ${
              layoutMode === "split" ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1"
            }`}
          >
            {/* ───────────────────────────────────────────────────────
                LEFT / PRIMARY QUANTITATIVE WORKBENCH (7 of 12 cols in split mode)
                ─────────────────────────────────────────────────────── */}
            <div className={layoutMode === "split" ? "lg:col-span-7 flex flex-col w-full" : "w-full flex flex-col"}>
              {/* Internal Workbench Sub-Tabs Ribbon */}
              <div
                className="min-h-[42px] sm:h-8 px-2 sm:px-3 border-b border-[var(--line)] bg-[var(--surface-2)]/40 flex items-center justify-between text-[10px] font-mono select-none w-full"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                <div className="flex items-center justify-between w-full sm:w-auto gap-2">
                  <nav
                    ref={tabListRef}
                    className="flex items-center gap-1.5 sm:gap-1 overflow-x-auto no-scrollbar scroll-smooth w-full sm:w-auto py-1 sm:py-0"
                    role="tablist"
                    aria-label="Scenario Analysis Workstation Views"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "transmission"}
                      onClick={() => setActiveTab("transmission")}
                      onKeyDown={(e) => handleTabKeyDown(e, "transmission")}
                      className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-md sm:rounded text-[10px] sm:text-[9.5px] font-mono whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                        activeTab === "transmission"
                          ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-bold border border-[var(--line)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]/80"
                      }`}
                    >
                      1. Transmission &amp; Gauge
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "analogs"}
                      onClick={() => setActiveTab("analogs")}
                      onKeyDown={(e) => handleTabKeyDown(e, "analogs")}
                      className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-md sm:rounded text-[10px] sm:text-[9.5px] font-mono whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                        activeTab === "analogs"
                          ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-bold border border-[var(--line)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]/80"
                      }`}
                    >
                      2. Empirical Analogs ({telemetry.historicalAnalogs.episodes.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "sensitivity"}
                      onClick={() => setActiveTab("sensitivity")}
                      onKeyDown={(e) => handleTabKeyDown(e, "sensitivity")}
                      className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-md sm:rounded text-[10px] sm:text-[9.5px] font-mono whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                        activeTab === "sensitivity"
                          ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-bold border border-[var(--line)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]/80"
                      }`}
                    >
                      3. Watchlist Matrix ({telemetry.instrumentSensitivities.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "catalysts"}
                      onClick={() => setActiveTab("catalysts")}
                      onKeyDown={(e) => handleTabKeyDown(e, "catalysts")}
                      className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-md sm:rounded text-[10px] sm:text-[9.5px] font-mono whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                        activeTab === "catalysts"
                          ? "bg-[var(--surface-1)] text-amber-600 dark:text-amber-400 font-bold border border-[var(--line)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]/80"
                      }`}
                    >
                      4. Catalysts ({telemetry.scheduledCatalysts.length})
                    </button>
                  </nav>

                  {/* Mobile Tab Step Indicator (e.g. 3/4) */}
                  <div className="flex sm:hidden items-center gap-1 pl-1.5 shrink-0 text-[8.5px] font-mono text-[var(--text-muted)] border-l border-[var(--line)]/60 my-1">
                    <span className="font-bold text-amber-500">
                      {WORKSPACE_TABS.indexOf(activeTab) + 1}/4
                    </span>
                  </div>
                </div>

                <span className="text-[9px] text-[var(--text-muted)] hidden sm:inline shrink-0">
                  QUANTITATIVE SPREAD MATH
                </span>
              </div>

              {/* Touch-swipeable tab views container */}
              <div
                className="w-full flex-1"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {/* ─────────────────────────────────────────────────────
                    VIEW A: TRANSMISSION & SPREAD COMPRESSION GAUGE
                    ───────────────────────────────────────────────────── */}
                {activeTab === "transmission" && (
                  <div className="p-2.5 sm:p-3 space-y-2.5 sm:space-y-3 font-mono text-xs w-full">
                  {/* Visual Spread Compression Gauge (Screenshot 1 Enhanced) */}
                  {spreadShock && (() => {
                    const fedRateItem = telemetry.currentState.find((m) => m.label.toLowerCase().includes("fed"));
                    const bojRateItem = telemetry.currentState.find((m) => m.label.toLowerCase().includes("boj"));
                    const fedBaseline = fedRateItem?.baseline ?? "4.50%";
                    const fedScenario = fedRateItem?.scenario ?? "4.25%";
                    const bojBaseline = bojRateItem?.baseline ?? "0.50%";
                    const bojScenario = bojRateItem?.scenario ?? "0.75%";

                    const parseBps = (val: string | number) => {
                      const n = parseInt(String(val).replace(/[^0-9-]/g, ""), 10);
                      return isNaN(n) ? 0 : Math.abs(n);
                    };
                    const baselineBps = parseBps(spreadShock.baseline) || 400;
                    const scenarioBps = parseBps(spreadShock.scenario) || 350;
                    const maxBps = 500;
                    const baselinePct = Math.min(Math.max((baselineBps / maxBps) * 100, 20), 96);
                    const scenarioPct = Math.min(Math.max((scenarioBps / maxBps) * 100, 15), 90);

                    return (
                      <div className="p-2.5 sm:p-3.5 rounded-lg border border-[var(--line-strong)]/60 bg-[var(--surface-deep)]/40 space-y-2.5 sm:space-y-3 shadow-xs w-full">
                        {/* Gauge Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 border-b border-[var(--line)]/50 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
                            <span className="font-bold text-[10px] text-amber-600 dark:text-amber-400 uppercase tracking-wider font-mono">
                              POLICY SPREAD COMPRESSION GAUGE
                            </span>
                            <span className="text-[9px] text-[var(--text-muted)] font-mono hidden sm:inline">
                              (Bilateral Spread Calculus)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2 text-[9.5px] sm:text-[10px] font-mono">
                            <span className="text-[var(--text-muted)]">
                              Current: <strong className="text-[var(--text-primary)]">{spreadShock.baseline}</strong> ➔ Target: <strong className="text-amber-500">{spreadShock.scenario}</strong>
                            </span>
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold border border-rose-500/30 text-[9px] sm:text-[9.5px]">
                              ▼ {spreadShock.delta} Narrowing
                            </span>
                          </div>
                        </div>

                        {/* Dual Precision Rail Scales */}
                        <div className="space-y-2.5 font-mono">
                          {/* Rail 1: Baseline Carry Spread */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9px] sm:text-[9.5px]">
                              <span className="font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-xs bg-emerald-500" />
                                Baseline Spread ({spreadShock.baseline}):
                              </span>
                              <span className="text-[var(--text-primary)] font-bold truncate ml-1">
                                Fed {fedBaseline} vs BoJ {bojBaseline} &middot; Net +{baselineBps} bps
                              </span>
                            </div>
                            <div className="h-4 w-full bg-[var(--surface-3)]/90 rounded-sm overflow-hidden relative border border-[var(--line)]/50 flex items-center shadow-inner">
                              <div
                                style={{ width: `${baselinePct}%` }}
                                className="h-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-400 rounded-sm relative flex items-center justify-between px-2 sm:px-2.5 transition-all duration-300"
                              >
                                <span className="text-[7.5px] sm:text-[8.5px] font-black tracking-wider text-slate-950 uppercase drop-shadow-xs truncate">
                                  FED {fedBaseline} vs BOJ {bojBaseline} &middot; +{baselineBps} BPS SPREAD
                                </span>
                                <span className="h-full w-0.5 bg-white/90 shadow-[0_0_6px_rgba(255,255,255,1)] shrink-0" />
                              </div>
                            </div>
                          </div>

                          {/* Rail 2: Scenario Shock Target Spread */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9px] sm:text-[9.5px]">
                              <span className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-xs bg-amber-500" />
                                Scenario Shock ({spreadShock.scenario}):
                              </span>
                              <span className="text-amber-600 dark:text-amber-400 font-bold truncate ml-1">
                                Fed: {fedScenario} &middot; BoJ: {bojScenario}
                              </span>
                            </div>
                            <div className="h-4 w-full bg-[var(--surface-3)]/90 rounded-sm overflow-hidden relative border border-[var(--line)]/50 flex items-center shadow-inner">
                              <div
                                style={{ width: `${scenarioPct}%` }}
                                className="h-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 rounded-l-sm relative flex items-center px-2 sm:px-2.5 transition-all duration-300 shrink-0"
                              >
                                <span className="text-[7.5px] sm:text-[8.5px] font-black tracking-wider text-slate-950 uppercase drop-shadow-xs truncate">
                                  FED {fedScenario} vs BOJ {bojScenario} &middot; +{scenarioBps} BPS TARGET
                                </span>
                              </div>
                              {/* Compression Corridor (Hatched gap) */}
                              <div
                                style={{ width: `${Math.max(baselinePct - scenarioPct, 6)}%` }}
                                className="h-full bg-rose-500/25 border-l border-r border-rose-500/50 flex items-center justify-center text-[7.5px] sm:text-[8px] font-black text-rose-600 dark:text-rose-400 tracking-wider shrink-0"
                              >
                                {spreadShock.delta}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Ruler Axis Legend */}
                        <div className="flex items-center justify-between text-[7.5px] sm:text-[8.5px] text-[var(--text-muted)] pt-1 border-t border-[var(--line)]/40 font-mono w-full">
                          <span>0 bp (Parity)</span>
                          <span className="text-[var(--text-muted)] hidden sm:inline">+100 bp</span>
                          <span className="text-[var(--text-muted)] hidden sm:inline">+200 bp</span>
                          <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1 truncate px-1">
                            ◀ {String(spreadShock.delta).toUpperCase()} COMPRESSION ▶
                          </span>
                          <span className="text-[var(--text-muted)] hidden sm:inline">+400 bp (Baseline)</span>
                          <span>+500 bp</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Calculated Shock Ledger Rows */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {telemetry.calculatedShocks.map((s, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded border border-[var(--line)] bg-[var(--surface-1)] flex flex-col justify-between space-y-1"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[8.5px] font-bold uppercase text-[var(--text-muted)]">
                            <span className="truncate">{s.label}</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {s.derivationMethod === "exact_deterministic" ? "DETERMINISTIC SPREAD" : "ANALOG EMPIRICAL"}
                            </span>
                          </div>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-base font-black text-[var(--text-primary)] tabular-nums">
                              {s.scenario}
                            </span>
                            <span
                              className={`text-[10px] font-bold tabular-nums ${
                                s.direction === "down" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              ({s.delta})
                            </span>
                          </div>
                          <div className="text-[9.5px] text-[var(--text-muted)]">
                            Baseline: <strong className="text-[var(--text-primary)]">{s.baseline}</strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Causal Transmission Pathway Stepper */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-wider block">
                      CAUSAL TRANSMISSION PATHWAY:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {telemetry.transmissionFlow.map((node) => {
                        const isExpanded = expandedPhase === node.phase;
                        return (
                          <div
                            key={node.phase}
                            onClick={() => setExpandedPhase(isExpanded ? null : node.phase)}
                            className={`p-2.5 rounded border transition-all cursor-pointer flex flex-col justify-between space-y-1 ${
                              isExpanded
                                ? "border-amber-500 bg-amber-500/10"
                                : "border-[var(--line)] bg-[var(--surface-2)]/30 hover:bg-[var(--surface-2)]/60"
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between text-[8.5px] font-bold mb-0.5">
                                <span className="text-amber-500">PHASE 0{node.phase}</span>
                                <span
                                  className={`px-1 py-0.2 rounded text-[7.5px] uppercase font-bold ${
                                    node.confidence === "HIGH CONFIDENCE"
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                  }`}
                                >
                                  {node.confidence}
                                </span>
                              </div>
                              <div className="font-bold text-[var(--text-primary)] text-xs font-sans">
                                {node.title}
                              </div>
                              <div className="text-[9px] text-[var(--text-muted)]">
                                Channel: {node.channel}
                              </div>
                            </div>
                            <p className="text-[10px] text-[var(--text-muted)] font-sans leading-tight pt-1 border-t border-[var(--line)]">
                              {node.mechanism}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ─────────────────────────────────────────────────────
                  VIEW B: EMPIRICAL ANALOGS & DISTRIBUTION WHISKER
                  ───────────────────────────────────────────────────── */}
              {activeTab === "analogs" && (() => {
                const canonicalSpot = telemetry.provenance?.canonicalUsdJpy?.value ?? 158.19;
                const medianDriftPct = telemetry.historicalAnalogs?.distributionStats?.medianUsdJpyDriftPct ?? -5.1;
                const impliedMedianSpot = (canonicalSpot * (1 + medianDriftPct / 100)).toFixed(2);
                const aug2024Spot = (canonicalSpot * (1 - 0.064)).toFixed(2);
                const easing2019Spot = (canonicalSpot * (1 - 0.039)).toFixed(2);
                const distStats = telemetry.historicalAnalogs?.distributionStats;

                return (
                  <div className="p-2.5 sm:p-3 space-y-2.5 sm:space-y-3 font-mono text-xs w-full">
                    {/* Whisker Distribution Bar (Screenshot 2 Enhanced) */}
                    <div className="p-2.5 sm:p-3.5 rounded-lg border border-[var(--line-strong)]/60 bg-[var(--surface-deep)]/40 space-y-2.5 sm:space-y-3 shadow-xs font-mono w-full">
                      {/* Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--line)]/50 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                          <span className="font-bold text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                            EMPIRICAL OUTCOME DISTRIBUTION
                          </span>
                          <span className="text-[9px] text-[var(--text-muted)] hidden sm:inline">
                            (FRED / BoJ Historical Dispersion • Population N={distStats?.populationSampleSize ?? 14})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[9.5px]">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30">
                            Median Drift: USD/JPY {medianDriftPct}% (~{impliedMedianSpot} JPY)
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)] hidden md:inline">
                            US 10Y: -28 bps
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--line)] hidden md:inline">
                            JGB 10Y: +4 bps
                          </span>
                        </div>
                      </div>

                      {/* Multi-Layered Distribution Spectrum Visualizer */}
                      <div className="overflow-x-auto no-scrollbar pb-1 -mx-0.5 px-0.5">
                        <div className="min-w-[340px] space-y-2 pt-1">
                          {/* Top Pin Layer */}
                          <div className="relative h-6 w-full">
                            {/* Aug 2024 (-6.4%) */}
                            <div className="absolute left-[18%] -translate-x-1/2 flex flex-col items-center">
                              <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[8px] font-bold whitespace-nowrap">
                                Aug 2024: -6.4% ({aug2024Spot})
                              </span>
                              <span className="h-2 w-0.5 bg-rose-500/60 mt-0.5" />
                            </div>

                            {/* Median Pin */}
                            <div className="absolute left-[38%] -translate-x-1/2 flex flex-col items-center z-10">
                              <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-black text-[9px] shadow-sm ring-2 ring-emerald-500/30 whitespace-nowrap flex items-center gap-1">
                                <span>◆ MEDIAN {medianDriftPct}%</span>
                                <span className="opacity-80 font-mono">({impliedMedianSpot})</span>
                              </span>
                              <span className="h-1.5 w-1 bg-emerald-500" />
                            </div>

                            {/* 2019 Pivot (-3.9%) */}
                            <div className="absolute left-[68%] -translate-x-1/2 flex flex-col items-center">
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[8px] font-bold whitespace-nowrap">
                                2019 Easing: -3.9% ({easing2019Spot})
                              </span>
                              <span className="h-2 w-0.5 bg-amber-500/60 mt-0.5" />
                            </div>

                            {/* Baseline Spot (0%) */}
                            <div className="absolute left-[94%] -translate-x-1/2 flex flex-col items-center">
                              <span className="px-1.5 py-0.2 rounded bg-[var(--surface-2)] text-[var(--text-primary)] border border-[var(--line)] text-[8px] font-bold whitespace-nowrap">
                                Spot: {canonicalSpot.toFixed(2)}
                              </span>
                              <span className="h-2 w-0.5 bg-slate-400/60 mt-0.5" />
                            </div>
                          </div>

                          {/* Middle Track: Recessed rail with interquartile gradient band */}
                          <div className="relative h-3 w-full bg-[var(--surface-3)]/90 rounded-full border border-[var(--line)]/50 overflow-hidden shadow-inner flex items-center">
                            {/* Dispersion Corridor */}
                            <div className="absolute left-[18%] right-[32%] h-full bg-gradient-to-r from-rose-500/30 via-emerald-500/40 to-amber-500/30 border-l-2 border-r-2 border-emerald-500/80" />
                            {/* Median Vertical Needle */}
                            <div className="absolute left-[38%] -translate-x-1/2 h-full w-1 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,1)]" />
                          </div>

                          {/* Bottom Axis Labels */}
                          <div className="flex items-center justify-between text-[8px] text-[var(--text-muted)] pt-0.5 font-mono">
                            <span>-8.5% (Min)</span>
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">-6.4% (P25)</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-black text-[8.5px]">
                              Empirical Median: {medianDriftPct}% (N={distStats?.populationSampleSize ?? 14})
                            </span>
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">-3.8% (P75)</span>
                            <span>-1.2% (Max)</span>
                          </div>

                          {/* Canonical Lineage Stamp & Underlying Distribution Disclosure */}
                          <div className="space-y-1 pt-1 border-t border-[var(--line)]/40 font-mono text-[8px] text-[var(--text-muted)]">
                            <div className="flex flex-wrap items-center justify-between">
                              <span>CANONICAL MARKET OBSERVATION: USD/JPY = <strong className="text-[var(--text-primary)]">{canonicalSpot.toFixed(2)}</strong></span>
                              <span>SOURCE: {telemetry.provenance?.canonicalUsdJpy?.source || "FRED / EBS"}</span>
                              <span>OBSERVED: {telemetry.provenance?.canonicalUsdJpy?.observedAt ? new Date(telemetry.provenance.canonicalUsdJpy.observedAt).toLocaleTimeString() : "Live Snapshot"}</span>
                            </div>
                            <div className="opacity-80">
                              Underlying empirical dataset: N={distStats?.populationSampleSize ?? 14} episodes (FRED H.15 / BoJ 1990–2024, P25={distStats?.p25UsdJpyDriftPct ?? -6.4}%, P75={distStats?.p75UsdJpyDriftPct ?? -3.8}%) • Displaying {telemetry.historicalAnalogs.episodes.length} most comparable episodes below
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Dense Episode Table with Institutional Similarity & Policy Distinctions */}
                    <div className="border border-[var(--line)] rounded-lg overflow-x-auto w-full select-text shadow-xs">
                      <table className="w-full min-w-[640px] text-left text-xs font-mono">
                        <thead className="bg-[var(--surface-2)] text-[9px] font-bold text-[var(--text-muted)] uppercase border-b border-[var(--line)]">
                          <tr>
                            <th className="p-2 sm:p-2.5">Historical Episode &amp; Similarity</th>
                            <th className="p-2 sm:p-2.5">Shock Type &amp; Initial Regime</th>
                            <th className="p-2 sm:p-2.5">Statutory vs Market-Priced Policy Change</th>
                            <th className="p-2 sm:p-2.5">Observed Asset Outcomes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line)]">
                          {telemetry.historicalAnalogs.episodes.map((ep, idx) => {
                            const isPrimary = ep.similarityRating === "HIGH SIMILARITY (PRIMARY)";
                            const isModerate = ep.similarityRating === "MODERATE SIMILARITY";

                            return (
                              <tr key={idx} className={`hover:bg-[var(--surface-2)]/40 transition-colors ${isPrimary ? "bg-emerald-500/5" : ""}`}>
                                {/* Episode & Similarity Badge */}
                                <td className="p-2.5 align-top min-w-[170px]">
                                  <div className="space-y-1">
                                    <div className="font-bold text-[var(--text-primary)] font-sans text-xs">
                                      {ep.episode}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold border ${
                                          isPrimary
                                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                            : isModerate
                                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                            : "bg-[var(--surface-3)] text-[var(--text-muted)] border-[var(--line)]"
                                        }`}
                                      >
                                        {ep.similarityRating}
                                      </span>
                                      <span className="px-1 py-0.5 rounded bg-[var(--surface-2)] text-[8px] font-mono text-[var(--text-secondary)] border border-[var(--line)]">
                                        {ep.similarityScore}% Fit
                                      </span>
                                    </div>
                                    <div className="text-[9px] text-[var(--text-muted)] font-mono">
                                      {ep.observationDates ? `${ep.observationDates.start} → ${ep.observationDates.end}` : ep.period}
                                    </div>
                                  </div>
                                </td>

                                {/* Shock Type & Regime */}
                                <td className="p-2.5 align-top font-sans text-[10px] space-y-1 max-w-[210px]">
                                  <div className="font-bold text-[var(--text-primary)] leading-snug">
                                    {ep.shockType}
                                  </div>
                                  <div className="text-[9px] text-[var(--text-muted)] leading-tight">
                                    <strong className="text-[var(--text-secondary)]">Starting Regime:</strong> {ep.startingRegime}
                                  </div>
                                </td>

                                {/* Actual vs Priced Policy */}
                                <td className="p-2.5 align-top font-sans text-[10px] space-y-1 max-w-[220px]">
                                  <div className="text-[9.5px] leading-snug">
                                    <span className="font-bold font-mono text-[8px] uppercase text-emerald-600 dark:text-emerald-400 block">
                                      Statutory Action:
                                    </span>
                                    <span className="text-[var(--text-secondary)]">{ep.policyChangeActual}</span>
                                  </div>
                                  <div className="text-[9.5px] leading-snug pt-1 border-t border-[var(--line)]/50">
                                    <span className="font-bold font-mono text-[8px] uppercase text-amber-600 dark:text-amber-400 block">
                                      Market Expectation / Pricing:
                                    </span>
                                    <span className="text-[var(--text-muted)]">{ep.policyChangePriced}</span>
                                  </div>
                                </td>

                                {/* Asset Outcomes */}
                                <td className="p-2.5 align-top min-w-[150px]">
                                  <div className="flex flex-wrap gap-1">
                                    {ep.assetOutcomes.map((ao, i) => (
                                      <span
                                        key={i}
                                        className={`px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold border ${
                                          ao.direction === "up"
                                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                            : ao.direction === "down"
                                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                                            : "bg-[var(--surface-2)] text-[var(--text-muted)] border-[var(--line)]"
                                        }`}
                                      >
                                        {ao.asset}: {ao.change}
                                      </span>
                                    ))}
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
              })()}

              {/* ─────────────────────────────────────────────────────
                  VIEW C: WATCHLIST & SCENARIO SENSITIVITY MATRIX
                  ───────────────────────────────────────────────────── */}
              {activeTab === "sensitivity" && (() => {
                const renderTransmissionFlow = (rationale: string) => {
                  const arrowRegex = /\s*(?:→|->)\s*/;
                  if (!arrowRegex.test(rationale)) {
                    return (
                      <p className="text-[10px] font-sans text-[var(--text-secondary)] leading-snug">
                        {rationale}
                      </p>
                    );
                  }

                  const steps = rationale.split(arrowRegex).filter(Boolean);
                  return (
                    <div className="flex flex-wrap items-center gap-1 py-0.5">
                      {steps.map((step, sIdx) => (
                        <span key={sIdx} className="inline-flex items-center gap-0.5">
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-sans font-medium bg-[var(--surface-2)] text-[var(--text-primary)] border border-[var(--line)] shadow-2xs">
                            <span className="text-[7.5px] font-mono font-bold text-amber-500 mr-1 opacity-90">
                              0{sIdx + 1}
                            </span>
                            <span>{step}</span>
                          </span>
                          {sIdx < steps.length - 1 && (
                            <ArrowRight className="h-2.5 w-2.5 text-amber-500/70 shrink-0 inline-block" />
                          )}
                        </span>
                      ))}
                    </div>
                  );
                };

                return (
                  <div className="p-2.5 sm:p-3 space-y-2.5 sm:space-y-3 font-mono text-xs w-full">
                    {/* Compact Filter Toolbar with Counts & View Switcher */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--surface-2)]/30 p-2 sm:px-2 sm:py-1.5 rounded-lg border border-[var(--line)] w-full">
                      {/* Filter category pills with count badges */}
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar w-full sm:w-auto pb-1 sm:pb-0">
                        {(["ALL", "WATCHLIST", "POSITIVE", "NEGATIVE", "MIXED"] as const).map((tab) => {
                          const count = telemetry?.instrumentSensitivities?.filter((item) => {
                            if (tab === "WATCHLIST") return item.isWatchlistItem;
                            if (tab === "POSITIVE") return item.direction === "POSITIVE" || item.sensitivity === "POSITIVE";
                            if (tab === "NEGATIVE") return item.direction === "NEGATIVE" || item.sensitivity === "NEGATIVE";
                            if (tab === "MIXED") return item.direction === "MIXED" || item.sensitivity === "MIXED";
                            return true;
                          }).length ?? 0;

                          return (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setSensitivityFilter(tab)}
                              className={`px-2 py-0.5 rounded text-[8.5px] font-mono transition-colors cursor-pointer border flex items-center gap-1 shrink-0 ${
                                sensitivityFilter === tab
                                  ? "bg-amber-500 text-slate-950 font-bold border-amber-500 shadow-xs"
                                  : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-[var(--line)]"
                              }`}
                            >
                              <span>{tab}</span>
                              <span
                                className={`text-[7.5px] px-1 py-0.1 rounded font-mono ${
                                  sensitivityFilter === tab
                                    ? "bg-slate-950/20 text-slate-950 font-black"
                                    : "bg-[var(--surface-3)] text-[var(--text-secondary)]"
                                }`}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Search & View Switcher */}
                      <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <div className="relative flex-1 sm:w-44">
                          <Search className="absolute left-2 top-1.5 h-3 w-3 text-[var(--text-muted)]" />
                          <input
                            type="text"
                            value={instrumentSearch}
                            onChange={(e) => setInstrumentSearch(e.target.value)}
                            placeholder="Search ticker, channel..."
                            className="w-full pl-6 pr-2 py-1 sm:py-0.5 text-[9px] font-mono rounded border border-[var(--line)] bg-[var(--surface-2)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-amber-500"
                          />
                        </div>

                        {/* View Switcher: Table vs Cards */}
                        <div className="flex items-center neu-inset-sm p-0.5 rounded border border-[var(--line)]">
                          <button
                            type="button"
                            onClick={() => setSensitivityViewMode("table")}
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-mono transition-colors cursor-pointer ${
                              sensitivityViewMode === "table"
                                ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
                                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                            title="Table Matrix View"
                          >
                            <List className="h-3 w-3" />
                            <span className="hidden sm:inline">Table</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSensitivityViewMode("cards")}
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-mono transition-colors cursor-pointer ${
                              sensitivityViewMode === "cards"
                                ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
                                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                            title="Causal Cards View"
                          >
                            <LayoutGrid className="h-3 w-3" />
                            <span className="hidden sm:inline">Cards</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {filteredInstruments.length === 0 ? (
                      <div className="py-8 text-center border border-[var(--line)] rounded-lg bg-[var(--surface-2)]/20">
                        <p className="text-xs font-mono text-[var(--text-muted)]">
                          No instruments match filter &ldquo;{sensitivityFilter}&rdquo; {instrumentSearch ? `and query "${instrumentSearch}"` : ""}
                        </p>
                      </div>
                    ) : sensitivityViewMode === "table" ? (
                      /* Table Matrix View: Compact, Box Height Limit, Scrollable Container with Sticky Thead */
                      <div className="border border-[var(--line)] rounded-lg overflow-x-auto overflow-y-auto max-h-[460px] sm:max-h-[500px] shadow-xs bg-[var(--surface-1)] select-text">
                        <table className="w-full text-left text-xs font-mono min-w-[1020px] border-separate border-spacing-0">
                          <thead className="sticky top-0 z-20 bg-[var(--surface-2)] text-[8.5px] font-bold text-[var(--text-muted)] uppercase tracking-wider shadow-2xs backdrop-blur-md">
                            <tr>
                              <th className="py-2 px-2.5 w-[150px] min-w-[140px] border-b border-[var(--line)] bg-[var(--surface-2)]">Instrument</th>
                              <th className="py-2 px-2.5 w-[210px] min-w-[190px] border-b border-[var(--line)] bg-[var(--surface-2)]">Exposure Channel</th>
                              <th className="py-2 px-2.5 w-[190px] min-w-[180px] border-b border-[var(--line)] bg-[var(--surface-2)]">Impact &amp; Sensitivity</th>
                              <th className="py-2 px-2.5 w-[110px] min-w-[100px] border-b border-[var(--line)] bg-[var(--surface-2)]">Confidence</th>
                              <th className="py-2 px-2.5 min-w-[420px] border-b border-[var(--line)] bg-[var(--surface-2)]">Fundamental Rationale &amp; Transmission</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--line)]/50">
                            {filteredInstruments.map((item, idx) => {
                              const isPositive = item.direction === "POSITIVE" || item.sensitivity === "POSITIVE";
                              const isNegative = item.direction === "NEGATIVE" || item.sensitivity === "NEGATIVE";

                              const channelText = item.exposureChannel || item.exposureFactor || "";
                              const factorLower = channelText.toLowerCase();
                              let factorBadgeStyle = "bg-[var(--surface-2)] text-[var(--text-primary)] border-[var(--line)]";
                              if (factorLower.includes("liquidity") || factorLower.includes("crypto") || factorLower.includes("appetite")) {
                                factorBadgeStyle = "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25";
                              } else if (factorLower.includes("duration") || factorLower.includes("cloud") || factorLower.includes("tech") || factorLower.includes("capex")) {
                                factorBadgeStyle = "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25";
                              } else if (factorLower.includes("yield") || factorLower.includes("curve") || factorLower.includes("bank") || factorLower.includes("lender") || factorLower.includes("nim")) {
                                factorBadgeStyle = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25";
                              } else if (factorLower.includes("fx") || factorLower.includes("export") || factorLower.includes("auto")) {
                                factorBadgeStyle = "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25";
                              } else if (factorLower.includes("beta") || factorLower.includes("multiple") || factorLower.includes("equity")) {
                                factorBadgeStyle = "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25";
                              }

                              const symUpper = item.symbol.toUpperCase();
                              let intensityScore = item.sensitivityScore || 3;
                              if (!item.sensitivityScore) {
                                if (["BTC", "ETH", "SOL", "BNB", "TRX", "FXY", "7203", "7203.T"].some((k) => symUpper.includes(k))) {
                                  intensityScore = 5;
                                } else if (["NVDA", "AAPL", "MSFT", "ADBE", "CRM", "ORCL", "8035", "8035.T", "8306", "8306.T"].some((k) => symUpper.includes(k))) {
                                  intensityScore = 4;
                                }
                              }

                              const sensLabel =
                                item.sensitivityLevel ||
                                (item.sensitivityDisplay && !item.sensitivityDisplay.includes("/")
                                  ? item.sensitivityDisplay
                                  : intensityScore >= 5
                                  ? "Very High"
                                  : intensityScore === 4
                                  ? "High"
                                  : intensityScore === 3
                                  ? "Moderate"
                                  : "Low");

                              return (
                                <tr key={idx} className="hover:bg-[var(--surface-2)]/50 transition-colors">
                                  {/* Instrument Symbol & Watchlist Badge */}
                                  <td className="py-2 px-2.5 align-middle whitespace-nowrap border-b border-[var(--line)]/50">
                                    <div className="flex items-center gap-1.5">
                                      <Link
                                        href={`/stock/${item.symbol.replace(/\.T$/, "")}`}
                                        className="font-bold text-xs text-[var(--text-primary)] hover:text-amber-500 transition-colors font-mono"
                                      >
                                        {item.symbol}
                                      </Link>
                                      {item.isWatchlistItem && (
                                        <span className="px-1 py-0.2 rounded text-[7px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                          ★ WL
                                        </span>
                                      )}
                                    </div>
                                    {item.name && item.name !== item.symbol && (
                                      <div className="text-[9px] text-[var(--text-muted)] font-sans truncate max-w-[130px] mt-0.5">
                                        {item.name}
                                      </div>
                                    )}
                                  </td>

                                  {/* Exposure Channel Badge */}
                                  <td className="py-2 px-2.5 align-middle border-b border-[var(--line)]/50">
                                    <span className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-mono font-medium border leading-tight ${factorBadgeStyle}`}>
                                      {channelText}
                                    </span>
                                  </td>

                                  {/* Merged Impact Direction & Sensitivity (Unstacked, Precision Heatmap Meter) */}
                                  <td className="py-2 px-2.5 align-middle whitespace-nowrap border-b border-[var(--line)]/50">
                                    <div className="flex items-center gap-2">
                                      {/* Direction & Impact Level Pill */}
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border transition-colors ${
                                          isPositive
                                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                            : isNegative
                                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                        }`}
                                      >
                                        <span className="text-[8.5px] font-black">{item.directionIcon}</span>
                                        <span>{sensLabel}</span>
                                      </span>

                                      {/* Precision Heatmap Micro-Meter Chip */}
                                      <div
                                        className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[var(--surface-2)]/90 border border-[var(--line)]/80 shadow-2xs"
                                        title={`Sensitivity Intensity: ${intensityScore}/5`}
                                      >
                                        <div className="flex items-center gap-0.5">
                                          {[1, 2, 3, 4, 5].map((b) => (
                                            <span
                                              key={b}
                                              className={`h-2.5 w-1 rounded-[1px] transition-all ${
                                                b <= intensityScore
                                                  ? isPositive
                                                    ? "bg-emerald-500 shadow-[0_0_3px_rgba(16,185,129,0.45)]"
                                                    : isNegative
                                                    ? "bg-rose-500 shadow-[0_0_3px_rgba(244,63,94,0.45)]"
                                                    : "bg-amber-500 shadow-[0_0_3px_rgba(245,158,11,0.45)]"
                                                  : "bg-[var(--surface-3)] dark:bg-white/10 opacity-35"
                                              }`}
                                            />
                                          ))}
                                        </div>
                                        <span className="text-[8px] font-mono font-bold text-[var(--text-muted)] tracking-tighter">
                                          {intensityScore}/5
                                        </span>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Confidence Badge */}
                                  <td className="py-2 px-2.5 align-middle whitespace-nowrap border-b border-[var(--line)]/50">
                                    {item.confidence === "CONDITIONAL" ? (
                                      <span className="px-1.5 py-0.5 rounded text-[7.5px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1 w-fit">
                                        <AlertCircle className="h-2.5 w-2.5 shrink-0" />
                                        <span>CONDITIONAL</span>
                                      </span>
                                    ) : item.confidence === "HIGH" ? (
                                      <span className="px-1.5 py-0.5 rounded text-[7.5px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 w-fit">
                                        HIGH
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded text-[7.5px] font-mono font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 w-fit">
                                        MODERATE
                                      </span>
                                    )}
                                  </td>

                                  {/* Fundamental Rationale & Transmission (Compact & Legible) */}
                                  <td className="py-2 px-2.5 align-middle min-w-[420px] border-b border-[var(--line)]/50">
                                    {renderTransmissionFlow(item.rationale)}
                                    {(item.estimationBasis || (item.conditionality && !item.conditionality.includes("Watchlist Position"))) && (
                                      <div className="mt-1 flex flex-wrap items-center gap-2">
                                        {item.estimationBasis && (
                                          <div className="inline-flex items-center gap-1 text-[8px] font-mono text-[var(--text-secondary)]">
                                            <span className="px-1 py-0.2 rounded bg-[var(--surface-3)] text-amber-500 font-semibold text-[7px] uppercase shrink-0">
                                              Basis
                                            </span>
                                            <span className="text-[var(--text-muted)] truncate max-w-[420px]">{item.estimationBasis}</span>
                                          </div>
                                        )}
                                        {item.conditionality && !item.conditionality.includes("Watchlist Position") && (
                                          <div className="inline-flex items-center gap-1 text-[8px] font-sans text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1 py-0.2 rounded leading-tight">
                                            <AlertCircle className="h-2 w-2 text-amber-500 shrink-0" />
                                            <span className="truncate max-w-[380px]">{item.conditionality.replace(/^⚠\s*CONDITIONAL:\s*/i, "")}</span>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      /* Causal Cards View: Compact & Box Height Limit */
                      <div className="max-h-[460px] sm:max-h-[500px] overflow-y-auto pr-0 sm:pr-1">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-2.5">
                          {filteredInstruments.map((item, idx) => {
                            const isPositive = item.direction === "POSITIVE" || item.sensitivity === "POSITIVE";
                            const isNegative = item.direction === "NEGATIVE" || item.sensitivity === "NEGATIVE";

                            const channelText = item.exposureChannel || item.exposureFactor || "";
                            const factorLower = channelText.toLowerCase();
                            let factorBadgeStyle = "bg-[var(--surface-2)] text-[var(--text-primary)] border-[var(--line)]";
                            if (factorLower.includes("liquidity") || factorLower.includes("crypto") || factorLower.includes("appetite")) {
                              factorBadgeStyle = "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25";
                            } else if (factorLower.includes("duration") || factorLower.includes("cloud") || factorLower.includes("tech") || factorLower.includes("capex")) {
                              factorBadgeStyle = "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25";
                            } else if (factorLower.includes("yield") || factorLower.includes("curve") || factorLower.includes("bank") || factorLower.includes("lender") || factorLower.includes("nim")) {
                              factorBadgeStyle = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25";
                            } else if (factorLower.includes("fx") || factorLower.includes("export") || factorLower.includes("auto")) {
                              factorBadgeStyle = "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25";
                            } else if (factorLower.includes("beta") || factorLower.includes("multiple") || factorLower.includes("equity")) {
                              factorBadgeStyle = "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25";
                            }

                            const symUpper = item.symbol.toUpperCase();
                            let intensityScore = item.sensitivityScore || 3;
                            if (!item.sensitivityScore) {
                              if (["BTC", "ETH", "SOL", "BNB", "TRX", "FXY", "7203", "7203.T"].some((k) => symUpper.includes(k))) {
                                intensityScore = 5;
                              } else if (["NVDA", "AAPL", "MSFT", "ADBE", "CRM", "ORCL", "8035", "8035.T", "8306", "8306.T"].some((k) => symUpper.includes(k))) {
                                intensityScore = 4;
                              }
                            }

                            const sensLabel =
                              item.sensitivityLevel ||
                              (item.sensitivityDisplay && !item.sensitivityDisplay.includes("/")
                                ? item.sensitivityDisplay
                                : intensityScore >= 5
                                ? "Very High"
                                : intensityScore === 4
                                ? "High"
                                : intensityScore === 3
                                ? "Moderate"
                                : "Low");

                            return (
                              <div
                                key={idx}
                                className="p-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/30 hover:border-amber-500/40 transition-all flex flex-col justify-between space-y-2 text-xs"
                              >
                                {/* Card Header */}
                                <div className="space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <div className="flex items-center gap-1.5">
                                        <Link
                                          href={`/stock/${item.symbol.replace(/\.T$/, "")}`}
                                          className="font-bold text-xs text-[var(--text-primary)] hover:text-amber-500 transition-colors font-mono"
                                        >
                                          {item.symbol}
                                        </Link>
                                        {item.isWatchlistItem && (
                                          <span className="px-1 py-0.2 rounded text-[7px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                            ★ WL
                                          </span>
                                        )}
                                      </div>
                                      {item.name && item.name !== item.symbol && (
                                        <div className="text-[9px] text-[var(--text-muted)] font-sans mt-0.5 truncate max-w-[160px]">
                                          {item.name}
                                        </div>
                                      )}
                                    </div>

                                    {/* Direction & Sensitivity + Confidence */}
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold border ${
                                          isPositive
                                            ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                                            : isNegative
                                            ? "bg-rose-500/10 text-rose-500 border-rose-500/30"
                                            : "bg-amber-500/10 text-amber-500 border-amber-500/30"
                                        }`}
                                      >
                                        <span>{item.directionIcon}</span>
                                        <span>{sensLabel}</span>
                                      </span>

                                      <div
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-2)]/90 border border-[var(--line)]/70 shadow-2xs"
                                        title={`Sensitivity: ${intensityScore}/5`}
                                      >
                                        <div className="flex items-center gap-0.5">
                                          {[1, 2, 3, 4, 5].map((b) => (
                                            <span
                                              key={b}
                                              className={`h-2.5 w-1 rounded-[1px] ${
                                                b <= intensityScore
                                                  ? isPositive
                                                    ? "bg-emerald-500 shadow-[0_0_3px_rgba(16,185,129,0.4)]"
                                                    : isNegative
                                                    ? "bg-rose-500 shadow-[0_0_3px_rgba(244,63,94,0.4)]"
                                                    : "bg-amber-500 shadow-[0_0_3px_rgba(245,158,11,0.4)]"
                                                  : "bg-[var(--surface-3)] dark:bg-white/10 opacity-30"
                                              }`}
                                            />
                                          ))}
                                        </div>
                                        <span className="text-[7.5px] font-mono font-bold text-[var(--text-muted)] tracking-tighter">
                                          {intensityScore}/5
                                        </span>
                                      </div>

                                      {item.confidence === "CONDITIONAL" ? (
                                        <span className="px-1 py-0.2 rounded text-[7.5px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                          COND
                                        </span>
                                      ) : item.confidence === "HIGH" ? (
                                        <span className="px-1 py-0.2 rounded text-[7.5px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                          HIGH
                                        </span>
                                      ) : (
                                        <span className="px-1 py-0.2 rounded text-[7.5px] font-mono font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                                          MOD
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Exposure Channel Badge */}
                                  <div>
                                    <span className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-mono font-medium border leading-tight ${factorBadgeStyle}`}>
                                      {channelText}
                                    </span>
                                  </div>
                                </div>

                                {/* Card Body: Fundamental Transmission */}
                                <div className="space-y-1">
                                  {renderTransmissionFlow(item.rationale)}
                                </div>

                                {/* Card Footer: Basis & Conditionality */}
                                {(item.estimationBasis || (item.conditionality && !item.conditionality.includes("Watchlist Position"))) && (
                                  <div className="space-y-1 pt-1.5 border-t border-[var(--line)]/50">
                                    {item.estimationBasis && (
                                      <div className="flex items-center gap-1.5 text-[8.5px] font-mono text-[var(--text-muted)]">
                                        <span className="font-bold text-amber-500 uppercase text-[7.5px] shrink-0">
                                          Basis:
                                        </span>
                                        <span className="truncate leading-tight">{item.estimationBasis}</span>
                                      </div>
                                    )}
                                    {item.conditionality && !item.conditionality.includes("Watchlist Position") && (
                                      <div className="flex items-start gap-1 text-[8.5px] font-sans text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded leading-tight">
                                        <AlertCircle className="h-2.5 w-2.5 text-amber-500 shrink-0 mt-0.5" />
                                        <span>{item.conditionality.replace(/^⚠\s*CONDITIONAL:\s*/i, "")}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Status Bar Indicator */}
                    <div className="flex items-center justify-between text-[8px] font-mono text-[var(--text-muted)] px-1 pt-0.5">
                      <span className="tracking-wide">
                        SENSITIVITY MATRIX: {filteredInstruments.length} OF {telemetry.instrumentSensitivities.length} INSTRUMENTS SHOWN
                      </span>
                      <span className="opacity-75">
                        SCROLL INSIDE BOX TO VIEW ALL ASSETS
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* ─────────────────────────────────────────────────────
                  VIEW D: STATUTORY CATALYSTS RADAR
                  ───────────────────────────────────────────────────── */}
              {activeTab === "catalysts" && (
                <div className="p-2.5 sm:p-3 space-y-2 font-mono text-xs w-full">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {telemetry.scheduledCatalysts.map((cat, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg sm:rounded border border-[var(--line)] bg-[var(--surface-2)]/20 space-y-1 w-full">
                        <div className="flex items-center justify-between text-[9.5px]">
                          <div className="flex items-center gap-1">
                            <span>{cat.flag}</span>
                            <span className="font-bold text-[var(--text-primary)]">{cat.country}</span>
                          </div>
                          <span className="px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold border border-rose-500/20 text-[8.5px]">
                            {cat.impact}
                          </span>
                        </div>
                        <div className="font-bold text-[var(--text-primary)] text-xs font-sans truncate">
                          {cat.event}
                        </div>
                        <div className="text-[9.5px] text-[var(--text-muted)] flex items-center justify-between">
                          <span>{cat.date}</span>
                          {cat.consensus && <span className="font-bold text-[var(--text-primary)]">Exp: {cat.consensus}</span>}
                        </div>
                        <p className="text-[9.5px] text-[var(--text-muted)] font-sans pt-1 border-t border-[var(--line)] leading-tight">
                          {cat.whyItMatters}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </div>

            {/* ───────────────────────────────────────────────────────
                RIGHT / EXECUTIVE MACRO STRATEGIST MEMO (5 of 12 cols in split mode)
                Permanently docked beside data on desktop — zero wasted air!
                ─────────────────────────────────────────────────────── */}
            {aiBrief && (
              <div
                className={`${
                  layoutMode === "split" ? "lg:col-span-5 flex flex-col bg-[var(--surface-2)]/20" : "w-full flex flex-col border-t border-[var(--line)]"
                }`}
              >
                {/* Memorandum Top Ribbon */}
                <div className="h-8 px-3 border-b border-[var(--line)] bg-[var(--surface-2)]/60 flex items-center justify-between text-[10px] font-mono">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)] uppercase">
                    <Brain className="h-3.5 w-3.5 text-amber-500" />
                    <span>Chief Macro Strategist Memorandum</span>
                  </div>
                  <span className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    {aiBrief.latencyMs ? `${aiBrief.latencyMs}ms` : "Live"}
                  </span>
                </div>

                <div className="p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3 font-sans text-xs w-full">
                  {/* Dispatch Reference Bar */}
                  <div className="flex items-center justify-between text-[9px] font-mono text-[var(--text-muted)] border-b border-[var(--line)] pb-1.5">
                    <span>REF: <strong className="text-[var(--text-primary)]">SCEN-{telemetry.scenarioId.toUpperCase()}</strong></span>
                    <span>DISTRIBUTION: <strong className="text-amber-500">INTERNAL DESK</strong></span>
                  </div>

                  {/* Executive Regime Thesis */}
                  <div className="p-2.5 rounded border border-[var(--line)] bg-[var(--surface-1)] space-y-1">
                    <span className="text-[9px] font-mono font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                      EXECUTIVE REGIME SYNTHESIS:
                    </span>
                    <p className="text-xs text-[var(--text-primary)] leading-relaxed font-sans">
                      {aiBrief.executiveThesis}
                    </p>
                  </div>

                  {/* Scenario Regime Branching (Bug 10: Disinflationary vs Recessionary Easing) */}
                  {aiBrief.scenarioBranching && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-1">
                          <GitBranch className="h-3 w-3 text-amber-500" />
                          <span>SCENARIO REGIME BRANCHING:</span>
                        </span>
                        {aiBrief.scenarioBranching.dominantRegimeAssessment && (
                          <span className="text-[8px] font-mono text-amber-600 dark:text-amber-400 font-bold uppercase">
                            DIAGNOSTIC PATH
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        {/* Branch A: Disinflationary Easing */}
                        <div className="p-2.5 rounded border border-emerald-500/30 bg-emerald-500/5 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-mono">
                            <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                              Branch A: {aiBrief.scenarioBranching.disinflationaryEasing.regime || "Disinflationary Easing"}
                            </span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[8px] border border-emerald-500/30 px-1 rounded">
                              Multiple Support
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--text-primary)] leading-relaxed font-sans">
                            {aiBrief.scenarioBranching.disinflationaryEasing.mechanism}
                          </p>
                          <div className="text-[9.5px] text-[var(--text-muted)] pt-1 border-t border-emerald-500/20 font-sans">
                            <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-[8.5px]">EQUITY IMPACT: </strong>
                            {aiBrief.scenarioBranching.disinflationaryEasing.equityImplication}
                          </div>
                        </div>

                        {/* Branch B: Recessionary Easing */}
                        <div className="p-2.5 rounded border border-rose-500/30 bg-rose-500/5 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-mono">
                            <span className="font-bold text-rose-600 dark:text-rose-400 uppercase">
                              Branch B: {aiBrief.scenarioBranching.recessionaryEasing.regime || "Recessionary Easing"}
                            </span>
                            <span className="text-rose-600 dark:text-rose-400 font-semibold text-[8px] border border-rose-500/30 px-1 rounded">
                              Earnings Downgrades
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--text-primary)] leading-relaxed font-sans">
                            {aiBrief.scenarioBranching.recessionaryEasing.mechanism}
                          </p>
                          <div className="text-[9.5px] text-[var(--text-muted)] pt-1 border-t border-rose-500/20 font-sans">
                            <strong className="text-rose-600 dark:text-rose-400 font-mono text-[8.5px]">EQUITY IMPACT: </strong>
                            {aiBrief.scenarioBranching.recessionaryEasing.equityImplication}
                          </div>
                        </div>

                        {/* Desk Regime Diagnostic */}
                        {aiBrief.scenarioBranching.dominantRegimeAssessment && (
                          <div className="p-2 rounded border border-[var(--line)] bg-[var(--surface-1)] text-[9.5px] font-sans text-[var(--text-secondary)] leading-relaxed">
                            <strong className="text-amber-600 dark:text-amber-400 font-mono text-[8.5px] uppercase block mb-0.5">
                              DESK REGIME DIAGNOSTIC:
                            </strong>
                            {aiBrief.scenarioBranching.dominantRegimeAssessment}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Key Caveats Matrix */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider block">
                      CRITICAL SCENARIO CAVEATS:
                    </span>
                    <div className="space-y-1">
                      {aiBrief.keyRisksAndCaveats.map((risk, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded border border-[var(--line)] bg-[var(--surface-1)] text-[var(--text-muted)] leading-tight text-[10.5px]"
                        >
                          <span className="font-bold text-[var(--text-primary)] font-mono text-[9px] mr-1">
                            [0{idx + 1}]
                          </span>
                          {risk}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Decisive Catalyst Significance */}
                  {aiBrief.catalystSignificance && (
                    <div className="p-2 rounded border border-[var(--line)] bg-[var(--surface-1)] text-[10px] space-y-0.5">
                      <span className="text-[8.5px] font-mono font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                        DECISIVE TEST CATALYST:
                      </span>
                      <p className="text-[var(--text-muted)] leading-tight">
                        {aiBrief.catalystSignificance}
                      </p>
                    </div>
                  )}

                  {/* Action Link to Schema AI */}
                  <div className="pt-2 border-t border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
                    <span className="text-[9px] font-mono text-[var(--text-muted)]">
                      Cross-examine with personal portfolio:
                    </span>
                    <Link
                      href={`/ai-analyst?prompt=${encodeURIComponent(
                        `Macro Scenario Evaluation: "${telemetry.title}". Trigger: ${telemetry.triggerStatement}. Executive Thesis: ${aiBrief.executiveThesis}. Assess impacts on my holdings.`
                      )}`}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 sm:py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold text-[10.5px] transition-colors cursor-pointer w-full sm:w-auto shrink-0 shadow-xs"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Schema AI Cross-Exam</span>
                      <ChevronRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
