import type { WorldEconomyDashboardData } from "@/lib/macro/service";
import type { WorkspacePanelType } from "./panel-layout";

export const WORKSTATION_MACRO_SECTIONS = ["banks", "calendar", "commodities", "profiles", "yields"] as const;
export type WorkstationMacroSection = typeof WORKSTATION_MACRO_SECTIONS[number];

export const WORKSTATION_MACRO_PANEL_SECTIONS: Partial<Record<WorkspacePanelType, WorkstationMacroSection>> = {
  "central-banks": "banks",
  "economic-calendar": "calendar",
  commodities: "commodities",
  economy: "profiles",
  "macro-matrix": "profiles",
  "macro-pulse": "profiles",
  "yield-curves": "yields",
};

export type WorkstationMacroData = Partial<Pick<WorldEconomyDashboardData,
  "centralBanks" | "differentials" | "calendar" | "commodityFlows" | "profiles" | "yieldSpreads" | "sovereignBonds"
>>;
