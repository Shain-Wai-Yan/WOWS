"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { usePolledJson } from "@/hooks/usePolledJson";
import { WORKSTATION_MACRO_PANEL_SECTIONS, WORKSTATION_MACRO_SECTIONS, type WorkstationMacroData } from "@/lib/workstation/macro-data";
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

const MacroContext = createContext<{ data: WorkstationMacroData; error: string | null }>({ data: {}, error: null });

/** One request and polling cycle for every macro panel on the desktop. */
export function WorkspaceMacroProvider({ panels, children }: { panels: WorkspacePanelType[]; children: ReactNode }) {
  const activeSections = new Set(panels.map((panel) => WORKSTATION_MACRO_PANEL_SECTIONS[panel]));
  const sections = WORKSTATION_MACRO_SECTIONS.filter((section) => activeSections.has(section)).join(",");
  const { data, error } = usePolledJson<WorkstationMacroData>(`/api/workstation/economy?sections=${sections}`, 300_000, Boolean(sections));
  const [snapshot, setSnapshot] = useState<{ latest: WorkstationMacroData | null; sections: WorkstationMacroData }>({ latest: null, sections: {} });
  // Keep loaded panels visible while a new layout's sections are fetched.
  if (data && data !== snapshot.latest) {
    setSnapshot({ latest: data, sections: { ...snapshot.sections, ...data } });
  }
  return <MacroContext.Provider value={{ data: snapshot.sections, error }}>{children}</MacroContext.Provider>;
}

export default function WorkstationMacroPanel({ type }: { type: WorkspacePanelType }) {
  const { data, error } = useContext(MacroContext);
  const [country, setCountry] = useState<string | null>(null);
  if (type === "macro-pulse" && data.profiles) return <Conditions profiles={data.profiles} refreshFailed={Boolean(error)} />;
  if (type === "central-banks" && data.centralBanks && data.differentials) return <Banks centralBanks={data.centralBanks} differentials={data.differentials} refreshFailed={Boolean(error)} />;
  if (type === "commodities" && data.commodityFlows) return <Commodities commodities={data.commodityFlows} refreshFailed={Boolean(error)} />;

  let content: ReactNode;
  if (type === "economy" && data.profiles) {
    const selected = data.profiles.find((profile) => profile.iso3 === country);
    content = <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1"><WorldMap profiles={data.profiles} embedded onCountrySelect={setCountry} /></div>
      {selected && <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline bg-surface-1 px-3 py-2 text-[10px]">
        <strong>{selected.flag} {selected.name}</strong>
        <span>Growth {selected.gdpGrowthYoY.status === "not_available" ? "N/A" : `${selected.gdpGrowthYoY.value}%`}</span>
        <span>CPI {selected.inflationCPI.status === "not_available" ? "N/A" : `${selected.inflationCPI.value}%`}</span>
        <Link href={`/economy/${selected.iso3.toLowerCase()}`} prefetch={false} target="_blank" rel="noopener noreferrer" className="ml-auto text-blue-500">Country details ↗</Link>
        <button type="button" aria-label="Dismiss country details" className="px-1 text-text-muted" onClick={() => setCountry(null)}>×</button>
      </div>}
    </div>;
  } else if (type === "macro-matrix" && data.profiles) {
    content = <Matrix profiles={data.profiles} />;
  } else if (type === "economic-calendar" && data.calendar) {
    content = <Calendar events={data.calendar} />;
  } else if (type === "yield-curves" && data.yieldSpreads && data.sovereignBonds) {
    content = <Yields yieldSpreads={data.yieldSpreads} sovereignBonds={data.sovereignBonds} />;
  } else {
    return error
      ? <div role="alert" className="p-5 text-xs text-text-muted">Macro data is temporarily unavailable. <Link href="/economy" className="text-blue-500 underline">Open economy desk</Link></div>
      : pending();
  }
  return <div className={`${styles.macro} ${type === "economy" ? styles.map : ""}`}>
    {error && <p role="status" className="px-3 py-1 text-[10px] text-amber-500">Refresh unavailable. Showing the last received data.</p>}
    {content}
  </div>;
}
