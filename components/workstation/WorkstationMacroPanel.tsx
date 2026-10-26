"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { usePolledJson } from "@/hooks/usePolledJson";
import type { WorldEconomyDashboardData } from "@/lib/macro/service";
import type { WorkspacePanelType } from "@/lib/workstation/panel-layout";
import styles from "./WorkstationPanels.module.css";

const pending = () => <div role="status" className="grid h-full place-items-center p-4 text-xs text-text-muted">Loading macro data…</div>;
const WorldMap = dynamic(() => import("@/components/economy/MacroWorldMap"), { loading: pending });
const Matrix = dynamic(() => import("@/components/economy/GlobalMacroHeatmapMatrix"), { loading: pending });
const Calendar = dynamic(() => import("@/components/economy/HighImpactCalendarStrip"), { loading: pending });
const Yields = dynamic(() => import("@/components/economy/YieldCurveMonitor"), { loading: pending });
const Banks = dynamic(() => import("./CompactMacroMonitors").then((module) => module.CompactCentralBanks), { loading: pending });
const Commodities = dynamic(() => import("./CompactMacroMonitors").then((module) => module.CompactCommodityFlows), { loading: pending });
const Conditions = dynamic(() => import("./MacroConditionsPanel"), { loading: pending });

type MacroState = ReturnType<typeof usePolledJson<WorldEconomyDashboardData>>;
const MacroContext = createContext<MacroState | null>(null);

/** One request and polling cycle for every macro panel on the desktop. */
export function WorkspaceMacroProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const state = usePolledJson<WorldEconomyDashboardData>("/api/workstation/economy", 300_000, enabled);
  return <MacroContext.Provider value={state}>{children}</MacroContext.Provider>;
}

export default function WorkstationMacroPanel({ type }: { type: WorkspacePanelType }) {
  const state = useContext(MacroContext);
  const [country, setCountry] = useState<string | null>(null);
  if (!state?.data) return state?.error
    ? <div role="alert" className="p-5 text-xs text-text-muted">Macro data is temporarily unavailable. <Link href="/economy" className="text-blue-500 underline">Open economy desk</Link></div>
    : pending();
  const data = state.data;
  if (type === "macro-pulse") return <Conditions profiles={data.profiles} refreshFailed={Boolean(state.error)} />;
  if (type === "central-banks") return <Banks centralBanks={data.centralBanks} differentials={data.differentials} refreshFailed={Boolean(state.error)} />;
  if (type === "commodities") return <Commodities commodities={data.commodityFlows} refreshFailed={Boolean(state.error)} />;
  const selected = data.profiles.find((profile) => profile.iso3 === country);
  return <div className={`${styles.macro} ${type === "economy" ? styles.map : ""}`}>
    {state.error && <p role="status" className="px-3 py-1 text-[10px] text-amber-500">Refresh unavailable. Showing the last received data.</p>}
    {type === "economy" && <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1"><WorldMap profiles={data.profiles} embedded onCountrySelect={setCountry} /></div>
      {selected && <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline bg-surface-1 px-3 py-2 text-[10px]">
        <strong>{selected.flag} {selected.name}</strong>
        <span>Growth {selected.gdpGrowthYoY.status === "not_available" ? "N/A" : `${selected.gdpGrowthYoY.value}%`}</span>
        <span>CPI {selected.inflationCPI.status === "not_available" ? "N/A" : `${selected.inflationCPI.value}%`}</span>
        <Link href={`/economy/${selected.iso3.toLowerCase()}`} target="_blank" rel="noopener noreferrer" className="ml-auto text-blue-500">Country details ↗</Link>
        <button type="button" aria-label="Dismiss country details" className="px-1 text-text-muted" onClick={() => setCountry(null)}>×</button>
      </div>}
    </div>}
    {type === "macro-matrix" && <Matrix profiles={data.profiles} />}
    {type === "economic-calendar" && <Calendar events={data.calendar} />}
    {type === "yield-curves" && <Yields yieldSpreads={data.yieldSpreads} sovereignBonds={data.sovereignBonds} />}
  </div>;
}
