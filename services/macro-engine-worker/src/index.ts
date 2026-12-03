import { macroEngine } from "../../../lib/macro/providers/index.ts";
import { SOVEREIGN_REGISTRY } from "../../../lib/macro/registry/sovereigns.ts";
import { CENTRAL_BANKS_REGISTRY, getRateDifferentials } from "../../../lib/macro/registry/central-banks.ts";
import { refreshYieldCurveSpreads } from "../../../lib/macro/yield-curves.ts";
import { refreshCommodityFlows } from "../../../lib/macro/commodities.ts";
import { computeGlobalPulse } from "../../../lib/macro/pulse.ts";
import {
  putCountryProfile,
  putIndicatorSummary,
  putReleaseManifest,
  putReleaseSummary,
  putLatestReleasePointer,
} from "../../../lib/macro/storage/r2.ts";
import {
  setHotTop50Profiles,
  setHotGlobalPulse,
  setHotReleasePointer,
} from "../../../lib/macro/storage/redis.ts";
import type {
  CountryMacroProfile,
  IndicatorCoverageStatus,
} from "../../../lib/macro/types.ts";
import {
  MACRO_INDICATOR_KEYS,
  type ImmutableReleaseManifest,
  type MacroIndicatorKey,
  type ReleasePointer,
} from "../../../lib/macro/providers/types.ts";

/**
 * T1: High-Frequency Yield & Spread Ingestion (Every 15 min during market hours).
 */
export async function runHighFrequencySync(): Promise<{ success: boolean; spreadsCount: number; commoditiesCount: number }> {
  console.log("[MacroWorker] Starting T1 High-Frequency Yield Spread & Commodity sync...");
  const [spreads, commodities] = await Promise.all([
    refreshYieldCurveSpreads(),
    refreshCommodityFlows(),
  ]);
  console.log(`[MacroWorker] T1 Sync complete: ${spreads.length} yield curve spreads and ${commodities.length} commodity flows updated in hot tier.`);
  return { success: true, spreadsCount: spreads.length, commoditiesCount: commodities.length };
}

/**
 * T2: Daily Central Bank & Rates Synchronization (06:00 UTC Daily).
 */
export async function runDailyRatesSync(): Promise<{ success: boolean; cbCount: number; diffCount: number }> {
  console.log("[MacroWorker] Starting T2 Daily Central Bank & Rates sync...");
  const cbProvider = macroEngine.getProvider("central_banks") as { hydrateAllCentralBanks?: () => Promise<void> } | undefined;
  if (cbProvider && typeof cbProvider.hydrateAllCentralBanks === "function") {
    await cbProvider.hydrateAllCentralBanks().catch((err: unknown) => {
      console.warn("[MacroWorker] Central banks hydration warning:", err);
    });
  }
  const differentials = getRateDifferentials();
  console.log(
    `[MacroWorker] T2 Sync complete: ${CENTRAL_BANKS_REGISTRY.length} central banks verified, ${differentials.length} FX carry pairs calculated.`
  );
  return { success: true, cbCount: CENTRAL_BANKS_REGISTRY.length, diffCount: differentials.length };
}

/**
 * T3/T4: Global Sovereign Release ETL (Weekly / On-Demand).
 * Generates an immutable, versioned release snapshot inside Cloudflare R2 and warms Redis.
 */
export async function runGlobalReleaseEtl(): Promise<{
  success: boolean;
  releaseId: string;
  countryCount: number;
  durationMs: number;
}> {
  const startTime = performance.now();
  const dateStr = new Date().toISOString().replace(/[:.]/g, "-");
  const releaseId = `rel-${dateStr}`;

  console.log(`[MacroWorker] Starting Global Release ETL: releaseId=${releaseId}`);
  const sovereignList = SOVEREIGN_REGISTRY;
  const resolvedProfiles: CountryMacroProfile[] = [];
  const coverageMatrix: Record<string, Partial<Record<MacroIndicatorKey, IndicatorCoverageStatus>>> = {};

  // Resolve country profiles in controlled batches of 5 to respect API rate limits
  const BATCH_SIZE = 5;
  for (let i = 0; i < sovereignList.length; i += BATCH_SIZE) {
    const chunk = sovereignList.slice(i, i + BATCH_SIZE);
    const chunkProfiles = await Promise.all(
      chunk.map((s) => macroEngine.resolveCountryProfile(s.iso3))
    );

    for (const profile of chunkProfiles) {
      if (!profile) continue;
      resolvedProfiles.push(profile);

      // Record indicator coverage status matrix
      coverageMatrix[profile.iso3] = {};
      for (const key of MACRO_INDICATOR_KEYS) {
        const point = profile[key];
        if (point && point.status) {
          coverageMatrix[profile.iso3][key] = point.status;
        }
      }

      // Write decoupled country profile to immutable R2 release path
      await putCountryProfile(releaseId, profile.iso3, profile);
    }
  }

  console.log(`[MacroWorker] Resolved ${resolvedProfiles.length} country profiles.`);

  // Build ranked global indicator summary tables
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

  // Create and persist immutable manifest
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

  // Atomic pointer update to latest.json
  const pointer: ReleasePointer = {
    activeReleaseId: releaseId,
    timestamp: new Date().toISOString(),
    countryCount: resolvedProfiles.length,
    generatedBy: "wows-macro-engine-worker-v2",
  };
  const pointerWritten = await putLatestReleasePointer(pointer);
  if (!pointerWritten) {
    console.error(`[MacroWorker] Failed to update latest.json pointer for releaseId=${releaseId}; aborting Redis warm-up.`);
    throw new Error(`Failed to update macro latest.json pointer for releaseId=${releaseId}`);
  }

  // Warm private Upstash Redis hot tier
  const top50 = resolvedProfiles.slice(0, 50);
  await setHotTop50Profiles(top50);
  await setHotReleasePointer(pointer);

  const pulse = computeGlobalPulse(resolvedProfiles, CENTRAL_BANKS_REGISTRY);
  await setHotGlobalPulse(pulse);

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

// ── CLI Runner Dispatcher ──
async function main() {
  const args = process.argv.slice(2);
  const jobArg = args.find((a) => a.startsWith("--job="))?.split("=")[1];

  console.log(`[MacroWorker] Worker initialized with job=${jobArg || "default"}`);

  if (jobArg === "high-frequency") {
    await runHighFrequencySync();
    process.exit(0);
  } else if (jobArg === "daily") {
    await runDailyRatesSync();
    process.exit(0);
  } else if (jobArg === "global-release") {
    await runGlobalReleaseEtl();
    process.exit(0);
  } else {
    // Default invocation: run full global release generation
    console.log("[MacroWorker] No specific job flag passed, running global release ETL...");
    await runGlobalReleaseEtl();
    process.exit(0);
  }
}

// Execute when run directly as CLI entrypoint
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error("[MacroWorker] Fatal unhandled error:", err);
    process.exit(1);
  });
}
