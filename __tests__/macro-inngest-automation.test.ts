import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CountryMacroProfile } from "../lib/macro/types";

const {
  hydrateAllCentralBanks,
  resolveCountryProfile,
  getHotTop50Profiles,
  setHotTop50Profiles,
  setHotCentralBanks,
  setHotGlobalPulse,
  setHotReleasePointer,
  putCountryProfile,
  getCountryProfile,
  putIndicatorSummary,
  putReleaseManifest,
  putReleaseSummary,
  putLatestReleasePointer,
  refreshYieldCurveSpreads,
  refreshCommodityFlows,
} = vi.hoisted(() => ({
  hydrateAllCentralBanks: vi.fn(),
  resolveCountryProfile: vi.fn(),
  getHotTop50Profiles: vi.fn(),
  setHotTop50Profiles: vi.fn(),
  setHotCentralBanks: vi.fn(),
  setHotGlobalPulse: vi.fn(),
  setHotReleasePointer: vi.fn(),
  putCountryProfile: vi.fn(),
  getCountryProfile: vi.fn(),
  putIndicatorSummary: vi.fn(),
  putReleaseManifest: vi.fn(),
  putReleaseSummary: vi.fn(),
  putLatestReleasePointer: vi.fn(),
  refreshYieldCurveSpreads: vi.fn(),
  refreshCommodityFlows: vi.fn(),
}));

vi.mock("../lib/macro/providers/index.ts", () => ({
  macroEngine: {
    resolveCountryProfile,
    getProvider: (id: string) => (id === "central_banks" ? { hydrateAllCentralBanks } : undefined),
  },
}));

vi.mock("../lib/macro/storage/redis.ts", () => ({
  getHotTop50Profiles,
  setHotTop50Profiles,
  setHotCentralBanks,
  setHotGlobalPulse,
  setHotReleasePointer,
}));

vi.mock("../lib/macro/storage/r2.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/macro/storage/r2.ts")>();
  return {
    ...actual,
    putCountryProfile,
    getCountryProfile,
    putIndicatorSummary,
    putReleaseManifest,
    putReleaseSummary,
    putLatestReleasePointer,
  };
});

vi.mock("../lib/macro/yield-curves.ts", () => ({
  refreshYieldCurveSpreads,
}));

vi.mock("../lib/macro/commodities.ts", () => ({
  refreshCommodityFlows,
}));

import { resolveMacroSyncConfig } from "../lib/macro/sync-policy";
import {
  runDailyRatesSync,
  resolveMacroCountryBatch,
  finalizeGlobalRelease,
} from "../lib/macro/worker-jobs";
import { getR2Client } from "../lib/macro/storage/r2";

function mockProfile(iso3: string): CountryMacroProfile {
  const pt = (value: number, unit: string) => ({
    value,
    status: "official_reported" as const,
    unit,
    period: "2026",
    publishedAt: "2026-12-01T00:00:00.000Z",
    retrievedAt: "2026-12-04T00:00:00.000Z",
    source: "IMF",
  });
  return {
    iso3,
    iso2: iso3.slice(0, 2),
    name: iso3,
    flag: "🏳️",
    region: "Global",
    currency: "USD",
    gdpNominal: pt(10, "T USD"),
    gdpGrowthYoY: pt(2.5, "%"),
    inflationCPI: pt(2.4, "%"),
    policyRate: pt(4.0, "%"),
    sovereign10YYield: pt(4.1, "%"),
    unemploymentRate: pt(4.0, "%"),
    debtToGDP: pt(65, "%"),
    tradeBalance: pt(10, "B USD"),
    benchmarkIndex: { symbol: `^${iso3}`, name: iso3 },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  hydrateAllCentralBanks.mockResolvedValue(32);
  getHotTop50Profiles.mockResolvedValue(null);
  setHotTop50Profiles.mockResolvedValue(true);
  setHotCentralBanks.mockResolvedValue(true);
  setHotGlobalPulse.mockResolvedValue(true);
  setHotReleasePointer.mockResolvedValue(true);
  putCountryProfile.mockResolvedValue(true);
  putIndicatorSummary.mockResolvedValue(true);
  putReleaseManifest.mockResolvedValue(true);
  putReleaseSummary.mockResolvedValue(true);
  putLatestReleasePointer.mockResolvedValue(true);
  refreshYieldCurveSpreads.mockResolvedValue([]);
  refreshCommodityFlows.mockResolvedValue([]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("resolveMacroSyncConfig enforces Cloud Run boundary, budget approval, and valid schedules", () => {
  expect(resolveMacroSyncConfig({})).toEqual({ marketCron: null, ratesCron: null, releaseCron: null });

  expect(() =>
    resolveMacroSyncConfig({
      K_SERVICE: "wows-inngest-worker",
      VERCEL: "1",
      MACRO_SYNC_BUDGET_APPROVED: "true",
      MACRO_MARKET_SYNC_SCHEDULE: "hourly",
    })
  ).toThrow(/Cloud Run/);

  expect(() =>
    resolveMacroSyncConfig({
      K_SERVICE: "wows-inngest-worker",
      MACRO_MARKET_SYNC_SCHEDULE: "hourly",
    })
  ).toThrow(/MACRO_SYNC_BUDGET_APPROVED/);

  expect(() =>
    resolveMacroSyncConfig({
      K_SERVICE: "wows-inngest-worker",
      MACRO_SYNC_BUDGET_APPROVED: "true",
      MACRO_MARKET_SYNC_SCHEDULE: "every-minute",
    })
  ).toThrow(/MACRO_MARKET_SYNC_SCHEDULE/);

  expect(
    resolveMacroSyncConfig({
      K_SERVICE: "wows-inngest-worker",
      MACRO_SYNC_BUDGET_APPROVED: "true",
      MACRO_MARKET_SYNC_SCHEDULE: "hourly",
      MACRO_RATES_SYNC_SCHEDULE: "daily",
      MACRO_RELEASE_SYNC_SCHEDULE: "weekly",
    })
  ).toEqual({
    marketCron: "0 * * * *",
    ratesCron: "0 6 * * *",
    releaseCron: "0 4 * * 0",
  });

  // Enforcement fails closed when evidence is missing
  expect(
    resolveMacroSyncConfig({
      K_SERVICE: "wows-inngest-worker",
      MACRO_SYNC_BUDGET_APPROVED: "true",
      MACRO_MARKET_SYNC_SCHEDULE: "hourly",
      COST_CONTROL_ENFORCEMENT: "true",
    })
  ).toEqual({ marketCron: null, ratesCron: null, releaseCron: null });
});

test("runDailyRatesSync hydrates central banks and persists both rates and global pulse to Redis", async () => {
  getHotTop50Profiles.mockResolvedValue([mockProfile("USA"), mockProfile("JPN")]);

  const res = await runDailyRatesSync();
  expect(res.success).toBe(true);
  expect(res.persistedToRedis).toBe(true);
  expect(hydrateAllCentralBanks).toHaveBeenCalledTimes(1);
  expect(setHotCentralBanks).toHaveBeenCalledTimes(1);
  expect(setHotGlobalPulse).toHaveBeenCalledTimes(1);
});

test("chunked release batching fails inside step on R2 write error and warms Redis with all resolved profiles", async () => {
  resolveCountryProfile.mockImplementation(async (iso3: string) => mockProfile(iso3));
  putCountryProfile.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

  await expect(resolveMacroCountryBatch("rel-test", ["USA", "JPN"])).rejects.toThrow(/JPN/);

  putCountryProfile.mockResolvedValue(true);
  const batch = await resolveMacroCountryBatch("rel-test", ["USA", "JPN", "DEU"]);
  expect(batch.resolvedIso3s).toEqual(["USA", "JPN", "DEU"]);

  getCountryProfile.mockImplementation(async (_rel: string, iso3: string) => mockProfile(iso3));
  const finalized = await finalizeGlobalRelease("rel-test", batch.resolvedIso3s, batch.coverageMatrix);
  expect(finalized.countryCount).toBe(3);
  expect(putReleaseSummary).toHaveBeenCalledTimes(1);
  expect(putLatestReleasePointer).toHaveBeenCalledTimes(1);
  expect(setHotTop50Profiles).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ iso3: "DEU" })]));
  expect(setHotTop50Profiles.mock.calls[0][0]).toHaveLength(3);
});

test("getR2Client does not mix MACRO_R2_BUCKET with BACKUP_R2 credentials", () => {
  vi.stubEnv("MACRO_R2_BUCKET", "wows-macro-prod");
  vi.stubEnv("MACRO_R2_ENDPOINT", "https://example.r2.cloudflarestorage.com");
  vi.stubEnv("MACRO_R2_ACCESS_KEY_ID", "");
  vi.stubEnv("MACRO_R2_SECRET_ACCESS_KEY", "");
  vi.stubEnv("BACKUP_R2_BUCKET", "wows-db-backups-prod");
  vi.stubEnv("BACKUP_R2_ENDPOINT", "https://backup.r2.cloudflarestorage.com");
  vi.stubEnv("BACKUP_R2_ACCESS_KEY_ID", "backup-key");
  vi.stubEnv("BACKUP_R2_SECRET_ACCESS_KEY", "backup-secret");

  expect(getR2Client()).toBeNull();
});

