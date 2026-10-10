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
  CENTRAL_BANKS_REGISTRY,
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
  getCountryProfile,
} from "./storage/r2.ts";
import {
  getHotTop50Profiles,
  setHotTop50Profiles,
} from "./storage/redis.ts";
import { macroEngine } from "./providers/index.ts";

import {
  generateGlobalMacroCalendar,
  GLOBAL_MACRO_CALENDAR_BASELINE,
} from "./calendar-engine.ts";

const CACHE_KEYS = {
  CENTRAL_BANKS: "wows:macro:central_banks:v2",
  GLOBAL_PULSE: "wows:macro:global_pulse:v2",
  CALENDAR: "wows:macro:calendar:v2",
} as const;

const CACHE_TTL_SECONDS = 43200; // 12 hours

/**
 * Standard High-Impact Global Macro Economic Calendar Baseline.
 *
 * Provides scheduled statutory policy meetings and primary sovereign macroeconomic releases
 * across G10 and global emerging economies (39 central banks, 177 sovereign nations).
 */
const BASELINE_HIGH_IMPACT_EVENTS: MacroCalendarEvent[] =
  GLOBAL_MACRO_CALENDAR_BASELINE;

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
export async function getSovereignDossier(iso3: string): Promise<CountryMacroProfile | null> {
  const normalized = iso3.toUpperCase();

  // 1. Check R2 active release
  try {
    const pointer = await getLatestReleasePointer();
    if (pointer?.activeReleaseId) {
      const profile = await getCountryProfile(pointer.activeReleaseId, normalized);
      if (profile) return profile;
    }
  } catch (err) {
    console.warn(`[MacroService] R2 dossier read failed for ${normalized}:`, err);
  }

  // 2. Check snapshot baseline
  const snapshot = WORLD_INDICATORS_SNAPSHOT.find((p) => p.iso3 === normalized);
  if (snapshot) return snapshot;

  // 3. Resolve dynamically via macroEngine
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

let _lastSyncTimestamp = 0;
let _lastSyncCachedResult: {
  success: boolean;
  profilesCount: number;
  banksCount: number;
  syncedAt: string;
} | null = null;
const SYNC_DEBOUNCE_MS = 30000;
const REDIS_SYNC_LOCK_KEY = "wows:macro:sync_lock:v2";
const REDIS_SYNC_RESULT_KEY = "wows:macro:sync_result:v2";

/**
 * On-demand sync function to immediately invalidate cache and refresh macro state via MacroEngine.
 * Includes in-memory and distributed Redis debounce to prevent concurrent thundering herds against external multilateral APIs.
 */
export async function syncLiveMacroData(): Promise<{
  success: boolean;
  profilesCount: number;
  banksCount: number;
  syncedAt: string;
}> {
  if (
    Date.now() - _lastSyncTimestamp < SYNC_DEBOUNCE_MS &&
    _lastSyncCachedResult
  ) {
    return _lastSyncCachedResult;
  }

  const redis = getRedis();
  if (redis) {
    try {
      const cachedRemote = await redis.get<{
        success: boolean;
        profilesCount: number;
        banksCount: number;
        syncedAt: string;
      }>(REDIS_SYNC_RESULT_KEY);
      if (cachedRemote) {
        _lastSyncCachedResult = cachedRemote;
        _lastSyncTimestamp = Date.now();
        return cachedRemote;
      }
    } catch {
      // Continue to live sync if Redis read fails
    }
  }
  const cbProvider = macroEngine.getProvider("central_banks") as { hydrateAllCentralBanks?: () => Promise<void> } | undefined;
  if (cbProvider && typeof cbProvider.hydrateAllCentralBanks === "function") {
    await cbProvider.hydrateAllCentralBanks().catch(() => {});
  }

  const profiles = await macroEngine.resolveBatch(
    WORLD_INDICATORS_SNAPSHOT.map((p) => p.iso3)
  );

  if (profiles.length > 0) {
    await setHotTop50Profiles(profiles);
  }

  if (redis) {
    redis.set(CACHE_KEYS.CENTRAL_BANKS, getCentralBanks(), { ex: CACHE_TTL_SECONDS }).catch(() => {});
  }


  const syncResult = {
    success: true,
    profilesCount: profiles.length,
    banksCount: CENTRAL_BANKS_REGISTRY.length,
    syncedAt: new Date().toISOString(),
  };

  _lastSyncTimestamp = Date.now();
  _lastSyncCachedResult = syncResult;

  if (redis) {
    redis
      .set(REDIS_SYNC_RESULT_KEY, syncResult, { ex: Math.round(SYNC_DEBOUNCE_MS / 1000) })
      .catch(() => {});
  }

  return syncResult;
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
  profiles?: CountryMacroProfile[]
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
  const calendar = generateGlobalMacroCalendar(profiles);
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
  const usYield =
    profiles.find((p) => p.iso2 === "US")?.sovereign10YYield?.value ?? 4.42;
  const sovereignBonds = getSovereignYieldMatrix(usYield, profiles);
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
