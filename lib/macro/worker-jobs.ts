import { macroEngine } from "./providers/index.ts";
import { SOVEREIGN_REGISTRY } from "./registry/sovereigns.ts";
import {
  CENTRAL_BANKS_REGISTRY,
  getCentralBanks,
  getRateDifferentials,
} from "./registry/central-banks.ts";
import { refreshYieldCurveSpreads } from "./yield-curves.ts";
import { refreshCommodityFlows } from "./commodities.ts";
import { computeGlobalPulse } from "./pulse.ts";
import {
  getCountryProfile,
  putCountryProfile,
  putIndicatorSummary,
  putReleaseManifest,
  putReleaseSummary,
  putLatestReleasePointer,
} from "./storage/r2.ts";
import {
  getHotTop50Profiles,
  setHotCentralBanks,
  setHotTop50Profiles,
  setHotGlobalPulse,
  setHotReleasePointer,
} from "./storage/redis.ts";
import { WORLD_INDICATORS_SNAPSHOT } from "./snapshots/world-indicators.ts";
import type {
  CountryMacroProfile,
  IndicatorCoverageStatus,
} from "./types.ts";
import {
  MACRO_INDICATOR_KEYS,
  type ImmutableReleaseManifest,
  type MacroIndicatorKey,
  type ReleasePointer,
} from "./providers/types.ts";

export const GLOBAL_RELEASE_SUB_BATCH_SIZE = 5;
export const GLOBAL_RELEASE_STEP_CHUNK_SIZE = 45;

export type CoverageMatrix = Record<string, Partial<Record<MacroIndicatorKey, IndicatorCoverageStatus>>>;

/**
 * Generates a deterministic filesystem/R2-safe release identifier.
 */
export function buildReleaseId(now: Date = new Date()): string {
  return `rel-${now.toISOString().replace(/[:.]/g, "-")}`;
}

/**
 * Splits registered sovereign ISO-3 codes into bounded batches suitable for durable Inngest steps.
 */
export function createGlobalReleaseChunks(chunkSize: number = GLOBAL_RELEASE_STEP_CHUNK_SIZE): string[][] {
  const iso3List = SOVEREIGN_REGISTRY.map((s) => s.iso3);
  const chunks: string[][] = [];
  for (let i = 0; i < iso3List.length; i += chunkSize) {
    chunks.push(iso3List.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Hydrate all central bank live rates from IMF IFS without failing the entire workflow.
 */
export async function hydrateReleaseCentralBanks(): Promise<void> {
  const cbProvider = macroEngine.getProvider("central_banks") as
    | { hydrateAllCentralBanks?: () => Promise<number | void> }
    | undefined;
  if (cbProvider && typeof cbProvider.hydrateAllCentralBanks === "function") {
    await cbProvider.hydrateAllCentralBanks().catch((err: unknown) => {
      console.warn("[MacroWorker] Central banks hydration warning:", err);
    });
  }
}

/**
 * T1: High-Frequency Yield & Commodity Ingestion (Hourly or Market-Hours).
 */
export async function runHighFrequencySync(): Promise<{
  success: boolean;
  spreadsCount: number;
  commoditiesCount: number;
}> {
  console.log("[MacroWorker] Starting T1 Yield Spread & Commodity sync...");
  const [spreads, commodities] = await Promise.all([
    refreshYieldCurveSpreads(),
    refreshCommodityFlows(),
  ]);
  console.log(
    `[MacroWorker] T1 Sync complete: ${spreads.length} yield curve spreads and ${commodities.length} commodity flows updated in hot tier.`
  );
  return { success: true, spreadsCount: spreads.length, commoditiesCount: commodities.length };
}

/**
 * T2: Daily Central Bank & Rates Synchronization (06:00 UTC Daily).
 * Hydrates central bank rates and persists both central banks and global pulse into Redis.
 */
export async function runDailyRatesSync(): Promise<{
  success: boolean;
  cbCount: number;
  diffCount: number;
  persistedToRedis: boolean;
}> {
  console.log("[MacroWorker] Starting T2 Daily Central Bank & Rates sync...");
  await hydrateReleaseCentralBanks();

  const centralBanks = getCentralBanks();
  const persistedBanks = await setHotCentralBanks(centralBanks);
  const hotProfiles = (await getHotTop50Profiles()) ?? WORLD_INDICATORS_SNAPSHOT;
  const pulse = computeGlobalPulse(hotProfiles, centralBanks);
  const persistedPulse = await setHotGlobalPulse(pulse);

  const differentials = getRateDifferentials();
  console.log(
    `[MacroWorker] T2 Sync complete: ${CENTRAL_BANKS_REGISTRY.length} central banks verified, ${differentials.length} FX carry pairs calculated, redisPersisted=${persistedBanks && persistedPulse}.`
  );
  return {
    success: true,
    cbCount: CENTRAL_BANKS_REGISTRY.length,
    diffCount: differentials.length,
    persistedToRedis: persistedBanks && persistedPulse,
  };
}

/**
 * Resolve one chunk of sovereign profiles and write each profile to R2 under `releaseId`.
 * Returns compact coverage/ISO metadata so step state remains small in Inngest.
 */
export async function resolveMacroCountryBatch(
  releaseId: string,
  iso3List: string[]
): Promise<{
  resolvedIso3s: string[];
  coverageMatrix: CoverageMatrix;
}> {
  const resolvedIso3s: string[] = [];
  const coverageMatrix: CoverageMatrix = {};
  const failedUploads: string[] = [];

  for (let i = 0; i < iso3List.length; i += GLOBAL_RELEASE_SUB_BATCH_SIZE) {
    const chunk = iso3List.slice(i, i + GLOBAL_RELEASE_SUB_BATCH_SIZE);
    const chunkProfiles = await Promise.all(
      chunk.map((iso3) => macroEngine.resolveCountryProfile(iso3))
    );

    const writeResults = await Promise.all(
      chunkProfiles.map(async (profile) => {
        if (!profile) return null;
        resolvedIso3s.push(profile.iso3);
        coverageMatrix[profile.iso3] = {};
        for (const key of MACRO_INDICATOR_KEYS) {
          const point = profile[key];
          if (point && point.status) {
            coverageMatrix[profile.iso3][key] = point.status;
          }
        }
        const ok = await putCountryProfile(releaseId, profile.iso3, profile);
        return { iso3: profile.iso3, ok };
      })
    );

    for (const item of writeResults) {
      if (item && !item.ok) {
        failedUploads.push(item.iso3);
      }
    }
  }

  if (failedUploads.length > 0) {
    throw new Error(
      `Failed to upload country profiles for releaseId=${releaseId}: ${failedUploads.slice(0, 10).join(", ")}`
    );
  }

  return { resolvedIso3s, coverageMatrix };
}

/**
 * Writes indicator summaries, manifest, summary.json, and latest.json pointer, then warms Redis.
 */
export async function publishMacroRelease(
  releaseId: string,
  resolvedProfiles: CountryMacroProfile[],
  coverageMatrix: CoverageMatrix,
  generatedBy: string = "wows-macro-engine-worker-v2"
): Promise<{
  success: boolean;
  releaseId: string;
  countryCount: number;
}> {
  for (const key of MACRO_INDICATOR_KEYS) {
    const ranked = resolvedProfiles
      .map((p) => ({
        iso3: p.iso3,
        name: p.name,
        flag: p.flag,
        region: p.region,
        point: p[key],
      }))
      .filter((item) => item.point && typeof item.point.value === "number")
      .sort((a, b) => (b.point.value ?? 0) - (a.point.value ?? 0));

    await putIndicatorSummary(releaseId, key, ranked);
  }

  const manifest: ImmutableReleaseManifest = {
    releaseId,
    generatedAt: new Date().toISOString(),
    countryCount: resolvedProfiles.length,
    activeIndicatorKeys: [...MACRO_INDICATOR_KEYS],
    coverageMatrix,
    provenanceSummary: {
      totalCountries: String(resolvedProfiles.length),
      primarySources: "FRED, Statutory Central Banks, World Bank WDI, IMF WEO, DBnomics Backfill",
    },
  };
  const manifestWritten = await putReleaseManifest(releaseId, manifest);
  if (!manifestWritten) {
    console.error(`[MacroWorker] Failed to upload release manifest for releaseId=${releaseId}; aborting pointer update.`);
    throw new Error(`Failed to upload macro release manifest for releaseId=${releaseId}`);
  }

  const summaryWritten = await putReleaseSummary(releaseId, resolvedProfiles);
  if (!summaryWritten) {
    console.error(`[MacroWorker] Failed to upload release summary for releaseId=${releaseId}; aborting pointer update.`);
    throw new Error(`Failed to upload macro release summary for releaseId=${releaseId}`);
  }

  const pointer: ReleasePointer = {
    activeReleaseId: releaseId,
    timestamp: new Date().toISOString(),
    countryCount: resolvedProfiles.length,
    generatedBy,
  };
  const pointerWritten = await putLatestReleasePointer(pointer);
  if (!pointerWritten) {
    console.error(`[MacroWorker] Failed to update latest.json pointer for releaseId=${releaseId}; aborting Redis warm-up.`);
    throw new Error(`Failed to update macro latest.json pointer for releaseId=${releaseId}`);
  }

  const centralBanks = getCentralBanks();
  await setHotTop50Profiles(resolvedProfiles);
  await setHotReleasePointer(pointer);
  await setHotCentralBanks(centralBanks);
  await setHotGlobalPulse(computeGlobalPulse(resolvedProfiles, centralBanks));

  return {
    success: true,
    releaseId,
    countryCount: resolvedProfiles.length,
  };
}

/**
 * Re-assembles a release written across chunked durable steps in R2 and atomically promotes it.
 */
export async function finalizeGlobalRelease(
  releaseId: string,
  resolvedIso3s: string[],
  coverageMatrix: CoverageMatrix
): Promise<{
  success: boolean;
  releaseId: string;
  countryCount: number;
}> {
  const resolvedProfiles: CountryMacroProfile[] = [];
  const READ_CHUNK = 10;

  for (let i = 0; i < resolvedIso3s.length; i += READ_CHUNK) {
    const chunk = resolvedIso3s.slice(i, i + READ_CHUNK);
    const profiles = await Promise.all(
      chunk.map((iso3) => getCountryProfile(releaseId, iso3))
    );
    for (const p of profiles) {
      if (p) resolvedProfiles.push(p);
    }
  }

  if (resolvedProfiles.length === 0) {
    throw new Error(`No country profiles found in R2 for releaseId=${releaseId}; aborting finalization`);
  }

  return publishMacroRelease(releaseId, resolvedProfiles, coverageMatrix);
}

/**
 * T3/T4: Monolithic Global Sovereign Release ETL for direct CLI runs.
 */
export async function runGlobalReleaseEtl(): Promise<{
  success: boolean;
  releaseId: string;
  countryCount: number;
  durationMs: number;
}> {
  const startTime = performance.now();
  const releaseId = buildReleaseId();

  console.log(`[MacroWorker] Starting Global Release ETL: releaseId=${releaseId}`);
  await hydrateReleaseCentralBanks();

  const resolvedProfiles: CountryMacroProfile[] = [];
  const coverageMatrix: CoverageMatrix = {};

  for (let i = 0; i < SOVEREIGN_REGISTRY.length; i += GLOBAL_RELEASE_SUB_BATCH_SIZE) {
    const chunk = SOVEREIGN_REGISTRY.slice(i, i + GLOBAL_RELEASE_SUB_BATCH_SIZE);
    const chunkProfiles = await Promise.all(
      chunk.map((s) => macroEngine.resolveCountryProfile(s.iso3))
    );

    for (const profile of chunkProfiles) {
      if (!profile) continue;
      resolvedProfiles.push(profile);

      coverageMatrix[profile.iso3] = {};
      for (const key of MACRO_INDICATOR_KEYS) {
        const point = profile[key];
        if (point && point.status) {
          coverageMatrix[profile.iso3][key] = point.status;
        }
      }

      await putCountryProfile(releaseId, profile.iso3, profile);
    }
  }

  console.log(`[MacroWorker] Resolved ${resolvedProfiles.length} country profiles.`);
  await publishMacroRelease(releaseId, resolvedProfiles, coverageMatrix);

  const durationMs = Math.round(performance.now() - startTime);
  console.log(
    `[MacroWorker] Global Release ETL complete: releaseId=${releaseId}, countries=${resolvedProfiles.length}, duration=${durationMs}ms`
  );

  return {
    success: true,
    releaseId,
    countryCount: resolvedProfiles.length,
    durationMs,
  };
}

