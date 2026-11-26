import { NextResponse } from "next/server";
import { getCommodityFlows, getLiveCommodityFlows } from "@/lib/macro/commodities";
import {
  getCentralBanksData,
  getMacroCalendarData,
  getMacroProfilesData,
  getRateDifferentialsData,
  getSovereignBondsData,
  getWorldEconomyDashboardData,
} from "@/lib/macro/service";
import { MACRO_CALENDAR_PREVIEW_LIMIT } from "@/lib/macro/types";
import { getLiveYieldCurveSpreads } from "@/lib/macro/yield-curves";
import {
  WORKSTATION_MACRO_SECTIONS,
  type WorkstationMacroData,
  type WorkstationMacroSection,
} from "@/lib/workstation/macro-data";

export const revalidate = 300;

export async function GET(request: Request) {
  const selection = new URL(request.url).searchParams.get("sections");
  const requested = selection?.split(",");
  const sections = WORKSTATION_MACRO_SECTIONS.filter((section) => requested?.includes(section));
  if (requested && (!sections.length || sections.join(",") !== selection)) {
    return NextResponse.json({ error: "Invalid workstation economy sections" }, { status: 400 });
  }

  try {
    const data = selection === null ? await getWorldEconomyDashboardData() : await loadSections(sections);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    console.error("[workstation/economy]", error);
    return NextResponse.json({ error: "World economy is temporarily unavailable" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

async function loadSections(sections: WorkstationMacroSection[]): Promise<WorkstationMacroData> {
  let profilesRequest: ReturnType<typeof getMacroProfilesData> | undefined;
  const profiles = () => profilesRequest ??= getMacroProfilesData();

  const loaders: Record<WorkstationMacroSection, () => Promise<WorkstationMacroData>> = {
    banks: async () => ({ centralBanks: await getCentralBanksData(), differentials: getRateDifferentialsData() }),
    calendar: async () => ({ calendar: (await getMacroCalendarData(profiles)).slice(0, MACRO_CALENDAR_PREVIEW_LIMIT) }),
    commodities: async () => ({ commodityFlows: await getLiveCommodityFlows().catch(getCommodityFlows) }),
    profiles: async () => ({ profiles: await profiles() }),
    yields: async () => {
      const [countryProfiles, yieldSpreads] = await Promise.all([profiles(), getLiveYieldCurveSpreads()]);
      return { yieldSpreads, sovereignBonds: getSovereignBondsData(countryProfiles) };
    },
  };
  return Object.assign({}, ...await Promise.all(sections.map((section) => loaders[section]())));
}
