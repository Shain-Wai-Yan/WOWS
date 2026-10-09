"use client";

import React, { useState, useEffect } from "react";
import {
  CountryMacroProfile,
  CentralBank,
  GlobalPulse,
  RateDifferential,
  MacroTransmissionChain,
  MacroCalendarEvent,
  YieldCurveSpread,
  CommodityFlow,
} from "@/lib/macro/types";
import { SovereignBondYield } from "@/lib/macro/yield-curves";

import MacroTickerStrip from "./MacroTickerStrip";
import GlobalMacroTable from "./GlobalMacroTable";
import MacroWorldMap from "./MacroWorldMap";
import YieldCurveMonitor from "./YieldCurveMonitor";
import CentralBankWatch from "./CentralBankWatch";
import MacroTransmissionCard from "./MacroTransmissionCard";
import GlobalCommodityFlows from "./GlobalCommodityFlows";
import WorldEconomyAIExplorer from "./WorldEconomyAIExplorer";
import HighImpactCalendarStrip from "./HighImpactCalendarStrip";
import LiveSyncButton from "./LiveSyncButton";

import {
  Table2,
  Globe2,
  TrendingUp,
  Landmark,
  Zap,
  Flame,
  Brain,
  Calendar,
  Columns,
  LayoutGrid,
  Maximize2,
  ChevronDown,
  ChevronUp,
  Activity,
  Terminal,
  Clock,
} from "lucide-react";

interface EconomyTerminalWorkstationProps {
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

type TerminalTabId =
  | "matrix"
  | "map"
  | "curves"
  | "banks"
  | "transmission"
  | "commodities"
  | "ai"
  | "calendar";

type LayoutMode = "single" | "split" | "quad";

export default function EconomyTerminalWorkstation({
  profiles,
  centralBanks,
  pulse,
  differentials,
  transmissions,
  calendar,
  yieldSpreads,
  sovereignBonds,
  commodityFlows,
}: EconomyTerminalWorkstationProps) {
  const [activeTab, setActiveTab] = useState<TerminalTabId>("matrix");
  const [secondaryTab, setSecondaryTab] = useState<TerminalTabId>("curves");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("single");
  const [showNarrative, setShowNarrative] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toUTCString().slice(17, 25) + " UTC"
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Keyboard navigation shortcuts [1-8]
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      const tabMap: Record<string, TerminalTabId> = {
        "1": "matrix",
        "2": "map",
        "3": "curves",
        "4": "banks",
        "5": "transmission",
        "6": "commodities",
        "7": "ai",
        "8": "calendar",
      };
      if (tabMap[e.key]) {
        setActiveTab(tabMap[e.key]);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const TABS: Array<{
    id: TerminalTabId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    hotkey: string;
  }> = [
    { id: "matrix", label: "Sovereign Matrix", shortLabel: "Matrix", icon: Table2, hotkey: "1" },
    { id: "map", label: "Geo Radar & Map", shortLabel: "Map", icon: Globe2, hotkey: "2" },
    { id: "curves", label: "Yield Curves & Debt", shortLabel: "Curves", icon: TrendingUp, hotkey: "3" },
    { id: "banks", label: "Central Banks & Carry", shortLabel: "Banks", icon: Landmark, hotkey: "4" },
    { id: "transmission", label: "Transmission Engine", shortLabel: "Transmission", icon: Zap, hotkey: "5" },
    { id: "commodities", label: "Commodities & Chokepoints", shortLabel: "Commodities", icon: Flame, hotkey: "6" },
    { id: "ai", label: "Macro AI Simulator", shortLabel: "AI Simulator", icon: Brain, hotkey: "7" },
    { id: "calendar", label: "Economic Calendar", shortLabel: "Calendar", icon: Calendar, hotkey: "8" },
  ];

  const renderPanel = (tabId: TerminalTabId) => {
    switch (tabId) {
      case "matrix":
        return <GlobalMacroTable profiles={profiles} />;
      case "map":
        return <MacroWorldMap profiles={profiles} />;
      case "curves":
        return (
          <YieldCurveMonitor
            yieldSpreads={yieldSpreads}
            sovereignBonds={sovereignBonds}
          />
        );
      case "banks":
        return (
          <CentralBankWatch
            centralBanks={centralBanks}
            differentials={differentials}
          />
        );
      case "transmission":
        return <MacroTransmissionCard transmissions={transmissions} />;
      case "commodities":
        return <GlobalCommodityFlows commodities={commodityFlows} />;
      case "ai":
        return <WorldEconomyAIExplorer />;
      case "calendar":
        return <HighImpactCalendarStrip events={calendar} />;
      default:
        return <GlobalMacroTable profiles={profiles} />;
    }
  };

  const getMetricBadgeColor = (score: number) => {
    if (score >= 65) return "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30";
    if (score >= 45) return "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/30";
    if (score >= 30) return "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30";
    return "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30";
  };

  const activeSpread = yieldSpreads[0] || {
    spreadPercent: 0.47,
    status: "normal" as const,
  };

  return (
    <div className="w-full max-w-[1720px] mx-auto px-2 sm:px-4 py-2 space-y-2.5">
      {/* ─────────────────────────────────────────────────────────────
          1. TERMINAL COCKPIT HUD BAR (THEME-ADAPTIVE & COMPACT)
          ───────────────────────────────────────────────────────────── */}
      <div className="neu-card rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-2.5 sm:px-4 sm:py-3 shadow-sm transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Terminal Identity & Status */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,1)]" />
              </span>
              <div className="flex items-center gap-1.5">
                <Terminal className="h-4 w-4 text-brand-500 dark:text-brand-400 hidden sm:block" />
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-text-primary uppercase font-mono">
                  WOWS <span className="text-brand-500 dark:text-brand-400">Macro Terminal</span>
                </h1>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-text-muted border-l border-[var(--neu-rim-dark)] pl-3">
              <Clock className="h-3 w-3 text-text-muted" />
              <span>{currentTime || "LIVE"}</span>
            </div>

            <div className="hidden lg:flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md neu-pill-inset text-text-muted border border-[var(--neu-rim-dark)]">
              <span>FRED</span>
              <span className="text-text-muted/60">•</span>
              <span>World Bank</span>
              <span className="text-text-muted/60">•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">12h Redis</span>
            </div>
          </div>

          {/* Center: Global Pulse 5-Dials HUD */}
          <div className="hidden xl:flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[10px] font-mono">
              <span className="text-text-muted font-semibold uppercase">GROWTH</span>
              <span className={`px-1.5 py-0.2 rounded font-bold border ${getMetricBadgeColor(pulse.growth.score)}`}>
                {pulse.growth.score}%
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[10px] font-mono">
              <span className="text-text-muted font-semibold uppercase">INFLATION</span>
              <span className={`px-1.5 py-0.2 rounded font-bold border ${getMetricBadgeColor(100 - pulse.inflation.score)}`}>
                {pulse.inflation.score}%
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[10px] font-mono">
              <span className="text-text-muted font-semibold uppercase">RATES</span>
              <span className={`px-1.5 py-0.2 rounded font-bold border ${getMetricBadgeColor(pulse.policy.score)}`}>
                {pulse.policy.score}%
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[10px] font-mono">
              <span className="text-text-muted font-semibold uppercase">LIQUIDITY</span>
              <span className={`px-1.5 py-0.2 rounded font-bold border ${getMetricBadgeColor(pulse.liquidity.score)}`}>
                {pulse.liquidity.score}%
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[10px] font-mono">
              <span className="text-text-muted font-semibold uppercase">RISK</span>
              <span className={`px-1.5 py-0.2 rounded font-bold border ${getMetricBadgeColor(pulse.risk.score)}`}>
                {pulse.risk.score}%
              </span>
            </div>
          </div>

          {/* Right: Yield Spread & Actions */}
          <div className="flex items-center gap-2">
            {/* Quick 10Y-2Y Spread Pill */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] text-[11px] font-mono">
              <span className="text-text-muted">10Y-2Y:</span>
              <span
                className={`font-bold ${
                  activeSpread.spreadPercent < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {activeSpread.spreadPercent > 0 ? "+" : ""}
                {activeSpread.spreadPercent.toFixed(2)}%
              </span>
              <span className="text-[9px] uppercase tracking-wider text-text-muted hidden sm:inline">
                ({activeSpread.status})
              </span>
            </div>

            {/* Global Narrative Toggle */}
            <button
              onClick={() => setShowNarrative((prev) => !prev)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono transition-all border ${
                showNarrative
                  ? "neu-pressed font-bold text-brand-600 dark:text-brand-400 border-brand-500/40"
                  : "neu-pill-inset text-text-muted hover:text-text-primary border-[var(--neu-rim-dark)]"
              }`}
              title="Toggle Institutional Macro Narrative"
            >
              <Activity className="h-3 w-3" />
              <span className="hidden sm:inline">Pulse</span>
              {showNarrative ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            <LiveSyncButton />
          </div>
        </div>

        {/* Expandable Analytical Narrative Drawer */}
        {showNarrative && (
          <div className="mt-2.5 pt-2.5 border-t border-[var(--neu-rim-dark)] flex items-start gap-3 text-xs leading-relaxed text-text-muted neu-inset-sm p-3 rounded-xl animate-in fade-in slide-in-from-top-1">
            <Activity className="h-4 w-4 text-brand-500 dark:text-brand-400 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="font-bold text-text-primary font-mono text-xs flex items-center gap-2">
                <span>{pulse.headline}</span>
                <span className="text-[10px] text-text-muted font-normal">
                  Updated {new Date(pulse.asOf).toLocaleDateString()}
                </span>
              </div>
              <p className="text-text-muted text-[11px]">{pulse.narrative}</p>
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. STREAMING TICKER TAPE
          ───────────────────────────────────────────────────────────── */}
      <MacroTickerStrip />

      {/* ─────────────────────────────────────────────────────────────
          3. WORKSTATION COMMAND BAR & LAYOUT SWITCHER
          ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--neu-rim-dark)] pb-2">
        {/* Navigation Tabs [1 - 8] */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-medium transition-all shrink-0 border ${
                  isActive
                    ? "neu-pressed font-bold text-brand-600 dark:text-brand-400 border-brand-500/40 shadow-xs"
                    : "neu-inset-sm text-text-muted hover:text-text-primary border-[var(--neu-rim-dark)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="text-[9px] opacity-60 font-mono hidden md:inline ml-0.5">
                  [{tab.hotkey}]
                </span>
              </button>
            );
          })}
        </div>

        {/* Layout Mode Toggles (Single / Split / Quad) */}
        <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] text-xs font-mono">
          <button
            onClick={() => setLayoutMode("single")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
              layoutMode === "single"
                ? "neu-pressed text-text-primary font-bold shadow-xs"
                : "text-text-muted hover:text-text-primary"
            }`}
            title="Focused Single Window"
          >
            <Maximize2 className="h-3 w-3" />
            <span>Single</span>
          </button>
          <button
            onClick={() => setLayoutMode("split")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
              layoutMode === "split"
                ? "neu-pressed text-text-primary font-bold shadow-xs"
                : "text-text-muted hover:text-text-primary"
            }`}
            title="Side-by-Side Dual Terminal"
          >
            <Columns className="h-3 w-3" />
            <span>Dual Split</span>
          </button>
          <button
            onClick={() => setLayoutMode("quad")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
              layoutMode === "quad"
                ? "neu-pressed text-text-primary font-bold shadow-xs"
                : "text-text-muted hover:text-text-primary"
            }`}
            title="4-Quadrant Institutional Dashboard"
          >
            <LayoutGrid className="h-3 w-3" />
            <span>Quad (4)</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. WORKSTATION VIEWPORT
          ───────────────────────────────────────────────────────────── */}
      {layoutMode === "single" && (
        <div className="w-full transition-all duration-200">
          {renderPanel(activeTab)}
        </div>
      )}

      {layoutMode === "split" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 transition-all duration-200">
          {/* Primary View */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-3 py-1.5 neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] text-[11px] font-mono text-text-muted">
              <span className="font-bold text-text-primary uppercase">
                Panel 1: {TABS.find((t) => t.id === activeTab)?.label}
              </span>
              <div className="flex items-center gap-1">
                {TABS.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                      activeTab === t.id
                        ? "neu-pressed font-bold text-brand-600 dark:text-brand-400"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {t.shortLabel}
                  </button>
                ))}
              </div>
            </div>
            {renderPanel(activeTab)}
          </div>

          {/* Secondary View */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-3 py-1.5 neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] text-[11px] font-mono text-text-muted">
              <span className="font-bold text-text-primary uppercase">
                Panel 2: {TABS.find((t) => t.id === secondaryTab)?.label}
              </span>
              <div className="flex items-center gap-1">
                {TABS.slice(2, 6).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSecondaryTab(t.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                      secondaryTab === t.id
                        ? "neu-pressed font-bold text-cyan-600 dark:text-cyan-400"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {t.shortLabel}
                  </button>
                ))}
              </div>
            </div>
            {renderPanel(secondaryTab)}
          </div>
        </div>
      )}

      {layoutMode === "quad" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 transition-all duration-200">
          <div className="space-y-1.5">
            <div className="px-3 py-1.5 neu-inset-sm rounded-xl text-[11px] font-mono text-text-muted uppercase font-bold border border-[var(--neu-rim-dark)] flex items-center justify-between">
              <span className="text-text-primary">1. Sovereign Matrix Heatmap</span>
              <span className="text-[10px] font-normal text-text-muted">12 Sovereign Entities</span>
            </div>
            <GlobalMacroTable profiles={profiles} />
          </div>

          <div className="space-y-1.5">
            <div className="px-3 py-1.5 neu-inset-sm rounded-xl text-[11px] font-mono text-text-muted uppercase font-bold border border-[var(--neu-rim-dark)] flex items-center justify-between">
              <span className="text-text-primary">2. Yield Curve &amp; Sovereign Debt Monitor</span>
              <span className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">FRED Live</span>
            </div>
            <YieldCurveMonitor
              yieldSpreads={yieldSpreads}
              sovereignBonds={sovereignBonds}
            />
          </div>

          <div className="space-y-1.5">
            <div className="px-3 py-1.5 neu-inset-sm rounded-xl text-[11px] font-mono text-text-muted uppercase font-bold border border-[var(--neu-rim-dark)] flex items-center justify-between">
              <span className="text-text-primary">3. Central Bank Desk &amp; FX Carry Spreads</span>
              <span className="text-[10px] font-normal text-amber-600 dark:text-amber-400">Policy Rates</span>
            </div>
            <CentralBankWatch
              centralBanks={centralBanks}
              differentials={differentials}
            />
          </div>

          <div className="space-y-1.5">
            <div className="px-3 py-1.5 neu-inset-sm rounded-xl text-[11px] font-mono text-text-muted uppercase font-bold border border-[var(--neu-rim-dark)] flex items-center justify-between">
              <span className="text-text-primary">4. Macro Transmission Engine</span>
              <span className="text-[10px] font-normal text-purple-600 dark:text-purple-400">Causal Trees</span>
            </div>
            <MacroTransmissionCard transmissions={transmissions} />
          </div>
        </div>
      )}
    </div>
  );
}
