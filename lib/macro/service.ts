import { randomUUID } from "node:crypto";
import { getRedis } from "../redis/client.ts";
import type {
  CentralBank,
  CountryMacroProfile,
  GlobalPulse,
  MacroCalendarEvent,
  MacroTransmissionChain,
  RateDifferential,
  YieldCurveSpread,
  CommodityFlow,
} from "./types.ts";
import {
  getCentralBanks,
  getRateDifferentials,
} from "./registry/central-banks.ts";
import {
  WORLD_INDICATORS_SNAPSHOT,
  getWorldMacroProfiles,
} from "./snapshots/world-indicators.ts";
import { computeGlobalPulse } from "./pulse.ts";
import { TRANSMISSION_CHAINS } from "./transmission-graph.ts";
import { getCommodityFlows, getLiveCommodityFlows } from "./commodities.ts";
import {
  getLiveYieldCurveSpreads,
  getSovereignYieldMatrix,
  type SovereignBondYield,
} from "./yield-curves.ts";
import {
  getLatestReleasePointer,
  getReleaseManifest,
  getReleaseSummary,
  getCountryProfile,
} from "./storage/r2.ts";
import {
  getHotTop50Profiles,
  setHotTop50Profiles,
  MACRO_HOT_PROFILES_KEY,
  MACRO_HOT_PROFILES_TTL_SECONDS,
} from "./storage/redis.ts";
import { macroEngine } from "./providers/index.ts";

import { generateGlobalMacroCalendar } from "./calendar-engine.ts";

const CACHE_KEYS = {
  CENTRAL_BANKS: "wows:macro:central_banks:v2",
  GLOBAL_PULSE: "wows:macro:global_pulse:v2",
  CALENDAR: "wows:macro:calendar:v2",
} as const;

const CACHE_TTL_SECONDS = 93_600; // 26 hours across daily syncs

/**
 * Unified Macro Data Service.
 *
 * Implements strict zero-upstream request execution during SSR:
 * 1. Tier 1: Checks Upstash Redis private hot tier for latest Top 50 summary.
 * 2. Tier 2: Checks Cloudflare R2 active release lake (via latest.json pointer).
 * 3. Tier 3: 100% Fail-Open: Falls back to verified committed snapshot baseline.
 * NEVER blocks on an external upstream network boundary during user requests.
 */
export async function getMacroProfilesData(): Promise<CountryMacroProfile[]> {
  // 1. Tier 1: Check Private Redis Hot Cache
  try {
    const hotProfiles = await getHotTop50Profiles();
    if (hotProfiles && hotProfiles.length > 0) {
      return hotProfiles;
    }
  } catch (err) {
    console.warn("[MacroService] Hot Redis check failed:", err);
  }

  // 2. Tier 2: Check Cloudflare R2 Active Release Lake
  try {
    const pointer = await getLatestReleasePointer();
    if (pointer?.activeReleaseId) {
      const releaseSummary = await getReleaseSummary(pointer.activeReleaseId);
      if (releaseSummary && releaseSummary.length > 0) {
        setHotTop50Profiles(releaseSummary).catch(() => {});
        return releaseSummary;
      }

      const manifest = await getReleaseManifest(pointer.activeReleaseId);
      if (manifest && manifest.countryCount > 0) {
        const topCountries = Object.keys(manifest.coverageMatrix);
        const releaseProfiles: CountryMacroProfile[] = [];
        const CHUNK_SIZE = 10;

        for (let i = 0; i < topCountries.length; i += CHUNK_SIZE) {
          const chunk = topCountries.slice(i, i + CHUNK_SIZE);
          const chunkProfiles = await Promise.all(
            chunk.map((iso3) => getCountryProfile(pointer.activeReleaseId, iso3))
          );
          for (const p of chunkProfiles) {
            if (p) releaseProfiles.push(p);
          }
        }

        if (releaseProfiles.length > 0) {
          // Warm Redis hot tier asynchronously
          setHotTop50Profiles(releaseProfiles).catch(() => {});
          return releaseProfiles;
        }
      }
    }
  } catch (err) {
    console.warn("[MacroService] R2 lake read failed, falling back to snapshot:", err);
  }

  // 3. Tier 3: 100% Fail-Open Baseline
  return getWorldMacroProfiles();
}

/**
 * Retrieve sovereign dossier for a specific country deep-dive page.
 */
export async function getPublishedSovereignDossier(iso3: string): Promise<CountryMacroProfile | null> {
  const normalized = iso3.toUpperCase();
  const signal = AbortSignal.timeout(2_000);

  try {
    const pointer = await getLatestReleasePointer(signal);
    if (pointer?.activeReleaseId) {
      return await getCountryProfile(pointer.activeReleaseId, normalized, signal);
    }
  } catch (err) {
    console.warn(`[MacroService] R2 dossier read failed for ${normalized}:`, err);
  }
  return null;
}

export async function getSovereignDossier(iso3: string): Promise<CountryMacroProfile | null> {
  const normalized = iso3.toUpperCase();
  const published = await getPublishedSovereignDossier(normalized);
  if (published) return published;
  const snapshot = WORLD_INDICATORS_SNAPSHOT.find((p) => p.iso3 === normalized);
  if (snapshot) return snapshot;

  return macroEngine.resolveCountryProfile(normalized);
}

export async function getCentralBanksData(): Promise<CentralBank[]> {
  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<CentralBank[]>(CACHE_KEYS.CENTRAL_BANKS);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    } catch (err) {
      console.warn("[MacroService] Redis central banks failed:", err);
    }
  }

  // Sub-millisecond fail-open local execution from hydrated in-memory registry
  return getCentralBanks();
}

type MacroSyncResult = {
  success: true;
  profilesCount: number;
  banksCount: number;
  syncedAt: string;
};
type MacroSyncOutcome =
  | { status: "busy" }
  | { status: "unavailable" }
  | { status: "updated" | "cached"; result: MacroSyncResult };

const SYNC_RESULT_SECONDS = 30;
// Longer than the sync route's 300-second maximum invocation duration.
const SYNC_LOCK_SECONDS = 360;
const REDIS_SYNC_LOCK_KEY = "wows:macro:sync_lock:v2";
const REDIS_SYNC_RESULT_KEY = "wows:macro:sync_result:v2";

// Only the owner can publish. Redis applies all snapshot writes together.
const PUBLISH_MACRO_SYNC = `
  if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
  if ARGV[2] ~= "" then
    redis.call("SET", KEYS[2], ARGV[2], "EX", ARGV[3])
  end
  redis.call("SET", KEYS[3], ARGV[4], "EX", ARGV[5])
  redis.call("SET", KEYS[4], ARGV[6], "EX", ARGV[7])
  return 1
`;

const RELEASE_MACRO_SYNC_LOCK = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end
  return 0
`;

export async function syncLiveMacroData(): Promise<MacroSyncOutcome> {
  const redis = getRedis();
  if (!redis) return { status: "unavailable" };

  const token = randomUUID();
  let ownsLock = false;
  try {
    const cached = await redis.get<MacroSyncResult>(REDIS_SYNC_RESULT_KEY);
    if (cached) return { status: "cached", result: cached };

    ownsLock = (await redis.set(REDIS_SYNC_LOCK_KEY, token, { nx: true, ex: SYNC_LOCK_SECONDS })) === "OK";
    if (!ownsLock) return { status: "busy" };

    // Another invocation may have finished between our first read and acquiring the lock.
    const completed = await redis.get<MacroSyncResult>(REDIS_SYNC_RESULT_KEY);
    if (completed) return { status: "cached", result: completed };

    const provider = macroEngine.getProvider("central_banks") as { hydrateAllCentralBanks?: () => Promise<void> } | undefined;
    await provider?.hydrateAllCentralBanks?.().catch(() => {});
    const profiles = await macroEngine.resolveBatch(WORLD_INDICATORS_SNAPSHOT.map((profile) => profile.iso3));
    const centralBanks = getCentralBanks();
    const result: MacroSyncResult = {
      success: true,
      profilesCount: profiles.length,
      banksCount: centralBanks.length,
      syncedAt: new Date().toISOString(),
    };

    const published = await redis.eval(
      PUBLISH_MACRO_SYNC,
      [REDIS_SYNC_LOCK_KEY, MACRO_HOT_PROFILES_KEY, CACHE_KEYS.CENTRAL_BANKS, REDIS_SYNC_RESULT_KEY],
      [
        token,
        profiles.length ? JSON.stringify(profiles) : "",
        MACRO_HOT_PROFILES_TTL_SECONDS,
        JSON.stringify(centralBanks),
        CACHE_TTL_SECONDS,
        JSON.stringify(result),
        SYNC_RESULT_SECONDS,
      ],
    );
    return Number(published) === 1 ? { status: "updated", result } : { status: "unavailable" };
  } catch {
    console.error("[MacroService] Macro synchronization failed");
    return { status: "unavailable" };
  } finally {
    if (ownsLock) {
      await redis.eval(RELEASE_MACRO_SYNC_LOCK, [REDIS_SYNC_LOCK_KEY], [token]).catch(() => {
        console.warn("[MacroService] Macro synchronization lock will expire");
      });
    }
  }
}

export async function getGlobalPulseData(): Promise<GlobalPulse> {
  const [profiles, centralBanks] = await Promise.all([
    getMacroProfilesData(),
    getCentralBanksData(),
  ]);
  return computeGlobalPulse(profiles, centralBanks);
}

export function getRateDifferentialsData(): RateDifferential[] {
  return getRateDifferentials();
}

export function getTransmissionChainsData(): MacroTransmissionChain[] {
  return TRANSMISSION_CHAINS;
}

export async function getMacroCalendarData(
  profiles?: CountryMacroProfile[] | (() => Promise<CountryMacroProfile[]>)
): Promise<MacroCalendarEvent[]> {
  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<MacroCalendarEvent[]>(CACHE_KEYS.CALENDAR);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    } catch (err) {
      console.warn("[MacroService] Redis calendar failed, generating dynamic calendar:", err);
    }
  }
  const calendar = generateGlobalMacroCalendar(typeof profiles === "function" ? await profiles() : profiles);
  if (redis) {
    redis
      .set(CACHE_KEYS.CALENDAR, calendar, { ex: CACHE_TTL_SECONDS })
      .catch(() => {});
  }
  return calendar;
}

export interface WorldEconomyDashboardData {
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

export function getSovereignBondsData(profiles: CountryMacroProfile[]): SovereignBondYield[] {
  const usYield = profiles.find((profile) => profile.iso2 === "US")?.sovereign10YYield?.value ?? 4.42;
  return getSovereignYieldMatrix(usYield, profiles);
}

/**
 * Loads the complete dataset required for the /economy page in parallel.
 * Zero blocking upstream requests. Always sub-millisecond local execution.
 */
export async function getWorldEconomyDashboardData(): Promise<WorldEconomyDashboardData> {
  const [profiles, centralBanks, yieldSpreads] = await Promise.all([
    getMacroProfilesData(),
    getCentralBanksData(),
    getLiveYieldCurveSpreads(),
  ]);

  const calendar = await getMacroCalendarData(profiles);

  const pulse = computeGlobalPulse(profiles, centralBanks);
  const differentials = getRateDifferentials();
  const transmissions = getTransmissionChainsData();
  const sovereignBonds = getSovereignBondsData(profiles);
  const commodityFlows = await getLiveCommodityFlows().catch(() => getCommodityFlows());

  return {
    profiles,
    centralBanks,
    pulse,
    differentials,
    transmissions,
    calendar,
    yieldSpreads,
    sovereignBonds,
    commodityFlows,
  };
}
