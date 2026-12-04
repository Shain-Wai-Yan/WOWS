import { beforeEach, expect, test, vi } from "vitest";
import type { CountryMacroProfile } from "../lib/macro/types";

const {
  getHotTop50Profiles,
  setHotTop50Profiles,
  setHotCentralBanks,
  setHotGlobalPulse,
  setHotReleasePointer,
  getLatestReleasePointer,
  getReleaseSummary,
  getReleaseManifest,
  getCountryProfile,
  putCountryProfile,
  putIndicatorSummary,
  putReleaseManifest,
  putReleaseSummary,
  putLatestReleasePointer,
  resolveCountryProfile,
  getRedis,
} = vi.hoisted(() => ({
  getHotTop50Profiles: vi.fn(),
  setHotTop50Profiles: vi.fn(),
  setHotCentralBanks: vi.fn(),
  setHotGlobalPulse: vi.fn(),
  setHotReleasePointer: vi.fn(),
  getLatestReleasePointer: vi.fn(),
  getReleaseSummary: vi.fn(),
  getReleaseManifest: vi.fn(),
  getCountryProfile: vi.fn(),
  putCountryProfile: vi.fn(),
  putIndicatorSummary: vi.fn(),
  putReleaseManifest: vi.fn(),
  putReleaseSummary: vi.fn(),
  putLatestReleasePointer: vi.fn(),
  resolveCountryProfile: vi.fn(),
  getRedis: vi.fn(),
}));

vi.mock("../lib/redis/client.ts", () => ({ getRedis }));
vi.mock("../lib/macro/storage/redis.ts", () => ({
  getHotTop50Profiles,
  setHotTop50Profiles,
  setHotCentralBanks,
  setHotGlobalPulse,
  setHotReleasePointer,
  MACRO_HOT_PROFILES_KEY: "wows:macro:hot:top50:v1",
  MACRO_HOT_PROFILES_TTL_SECONDS: 86400,
}));
vi.mock("../lib/macro/storage/r2.ts", () => ({
  getLatestReleasePointer,
  getReleaseSummary,
  getReleaseManifest,
  getCountryProfile,
  putCountryProfile,
  putIndicatorSummary,
  putReleaseManifest,
  putReleaseSummary,
  putLatestReleasePointer,
}));
vi.mock("../lib/macro/providers/index.ts", () => ({
  macroEngine: {
    resolveCountryProfile,
    getProvider: () => undefined,
  },
}));
vi.mock("../lib/macro/registry/sovereigns.ts", () => ({
  SOVEREIGN_REGISTRY: [
    {
      iso3: "USA",
      iso2: "US",
      name: "United States",
      flag: "US",
      region: "North America",
      tier: "Tier 1",
    },
  ],
}));
vi.mock("../lib/macro/registry/central-banks.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/macro/registry/central-banks.ts")>();
  return {
    ...actual,
    CENTRAL_BANKS_REGISTRY: [],
    getCentralBanks: () => [],
    getRateDifferentials: () => [],
  };
});
vi.mock("../lib/macro/yield-curves.ts", () => ({
  refreshYieldCurveSpreads: vi.fn().mockResolvedValue([]),
  getLiveYieldCurveSpreads: vi.fn().mockResolvedValue([]),
  getSovereignYieldMatrix: vi.fn().mockResolvedValue([]),
}));
vi.mock("../lib/macro/commodities.ts", () => ({
  refreshCommodityFlows: vi.fn().mockResolvedValue([]),
  getCommodityFlows: () => [],
  getLiveCommodityFlows: vi.fn().mockResolvedValue([]),
}));
vi.mock("../lib/macro/pulse.ts", () => ({
  computeGlobalPulse: vi.fn().mockReturnValue({ updatedAt: "2026-12-03T00:00:00.000Z" }),
}));

import { getMacroProfilesData } from "../lib/macro/service";
import { runGlobalReleaseEtl } from "../services/macro-engine-worker/src/index";

function sampleProfile(iso3 = "USA"): CountryMacroProfile {
  const pt = (value: number, unit: string) => ({
    value,
    status: "official_reported" as const,
    unit,
    period: "2026",
    publishedAt: "2026-12-01T00:00:00.000Z",
    retrievedAt: "2026-12-03T00:00:00.000Z",
    source: "IMF",
  });
  return {
    iso3,
    iso2: iso3.slice(0, 2),
    name: "United States",
    flag: "US",
    region: "Americas",
    currency: "USD",
    gdpNominal: pt(28, "T USD"),
    gdpGrowthYoY: pt(2.4, "%"),
    inflationCPI: pt(2.5, "%"),
    policyRate: pt(4.5, "%"),
    sovereign10YYield: pt(4.2, "%"),
    unemploymentRate: pt(4.1, "%"),
    debtToGDP: pt(120, "%"),
    tradeBalance: pt(-65, "B USD"),
    benchmarkIndex: { symbol: "SPX", name: "S&P 500" },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getRedis.mockReturnValue(null);
  getHotTop50Profiles.mockResolvedValue(null);
  setHotTop50Profiles.mockResolvedValue(true);
  setHotGlobalPulse.mockResolvedValue(true);
  setHotReleasePointer.mockResolvedValue(true);
  putCountryProfile.mockResolvedValue(true);
  putIndicatorSummary.mockResolvedValue(true);
  putReleaseManifest.mockResolvedValue(true);
  putReleaseSummary.mockResolvedValue(true);
  putLatestReleasePointer.mockResolvedValue(true);
  resolveCountryProfile.mockResolvedValue(sampleProfile("USA"));
});

test("uses the compiled R2 release summary on Redis miss and tolerates cache warmup rejection", async () => {
  const usa = sampleProfile("USA");
  getLatestReleasePointer.mockResolvedValue({
    activeReleaseId: "rel-2026-12-03",
    timestamp: "2026-12-03T00:00:00.000Z",
    countryCount: 1,
    generatedBy: "worker",
  });
  getReleaseSummary.mockResolvedValue([usa]);
  setHotTop50Profiles.mockRejectedValue(new Error("Redis write failed"));

  const profiles = await getMacroProfilesData();

  expect(profiles).toEqual([usa]);
  expect(getLatestReleasePointer).toHaveBeenCalledTimes(1);
  expect(getReleaseSummary).toHaveBeenCalledWith("rel-2026-12-03");
  expect(getReleaseManifest).not.toHaveBeenCalled();
  expect(getCountryProfile).not.toHaveBeenCalled();
});

test("falls back to manifest + per-country R2 reads for older releases without summary.json", async () => {
  const usa = sampleProfile("USA");
  getLatestReleasePointer.mockResolvedValue({
    activeReleaseId: "rel-legacy",
    timestamp: "2026-11-01T00:00:00.000Z",
    countryCount: 1,
    generatedBy: "worker",
  });
  getReleaseSummary.mockResolvedValue(null);
  getReleaseManifest.mockResolvedValue({
    releaseId: "rel-legacy",
    timestamp: "2026-11-01T00:00:00.000Z",
    countryCount: 1,
    coverageMatrix: { USA: {} },
  });
  getCountryProfile.mockResolvedValue(usa);

  const profiles = await getMacroProfilesData();

  expect(profiles).toEqual([usa]);
  expect(getReleaseSummary).toHaveBeenCalledWith("rel-legacy");
  expect(getReleaseManifest).toHaveBeenCalledWith("rel-legacy");
  expect(getCountryProfile).toHaveBeenCalledWith("rel-legacy", "USA");
});

test("worker writes summary.json before updating latest.json and aborts pointer switch if summary upload fails", async () => {
  const callOrder: string[] = [];
  putReleaseSummary.mockImplementation(async () => {
    callOrder.push("summary");
    return true;
  });
  putLatestReleasePointer.mockImplementation(async () => {
    callOrder.push("pointer");
    return true;
  });

  await runGlobalReleaseEtl();
  expect(callOrder).toEqual(["summary", "pointer"]);

  vi.clearAllMocks();
  resolveCountryProfile.mockResolvedValue(sampleProfile("USA"));
  putCountryProfile.mockResolvedValue(true);
  putIndicatorSummary.mockResolvedValue(true);
  putReleaseManifest.mockResolvedValue(true);
  putReleaseSummary.mockResolvedValue(false);

  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(runGlobalReleaseEtl()).rejects.toThrow(/summary/i);
    expect(putLatestReleasePointer).not.toHaveBeenCalled();
    expect(setHotTop50Profiles).not.toHaveBeenCalled();
    expect(setHotReleasePointer).not.toHaveBeenCalled();
    expect(setHotGlobalPulse).not.toHaveBeenCalled();

    // Pointer write failure must also abort before updating Redis
    vi.clearAllMocks();
    resolveCountryProfile.mockResolvedValue(sampleProfile("USA"));
    putCountryProfile.mockResolvedValue(true);
    putIndicatorSummary.mockResolvedValue(true);
    putReleaseManifest.mockResolvedValue(true);
    putReleaseSummary.mockResolvedValue(true);
    putLatestReleasePointer.mockResolvedValue(false);

    await expect(runGlobalReleaseEtl()).rejects.toThrow(/pointer/i);
    expect(setHotTop50Profiles).not.toHaveBeenCalled();
    expect(setHotReleasePointer).not.toHaveBeenCalled();
    expect(setHotGlobalPulse).not.toHaveBeenCalled();
  } finally {
    errorSpy.mockRestore();
  }
});
