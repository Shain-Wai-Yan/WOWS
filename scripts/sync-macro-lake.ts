/**
 * Standalone Macro Data Lake Sync CLI Script.
 *
 * Usage:
 *   node --env-file=.env scripts/sync-macro-lake.ts
 *   node --env-file=.env scripts/sync-macro-lake.ts --job=high-frequency
 *   node --env-file=.env scripts/sync-macro-lake.ts --job=daily
 *   node --env-file=.env scripts/sync-macro-lake.ts --job=global-release
 */

import {
  runHighFrequencySync,
  runDailyRatesSync,
  runGlobalReleaseEtl,
} from "../services/macro-engine-worker/src/index.ts";

async function main() {
  const args = process.argv.slice(2);
  const job = args.find((a) => a.startsWith("--job="))?.split("=")[1] || "global-release";

  console.log(`[sync-macro-lake] Executing job: ${job}`);
  const startTime = performance.now();

  if (job === "high-frequency") {
    const res = await runHighFrequencySync();
    console.log(`[sync-macro-lake] High-frequency sync completed: ${res.spreadsCount} spreads.`);
  } else if (job === "daily") {
    const res = await runDailyRatesSync();
    console.log(`[sync-macro-lake] Daily rates sync completed: ${res.cbCount} central banks.`);
  } else if (job === "global-release") {
    const res = await runGlobalReleaseEtl();
    console.log(
      `[sync-macro-lake] Global release created: ${res.releaseId} across ${res.countryCount} sovereigns in ${res.durationMs}ms.`
    );
  } else {
    console.error(`[sync-macro-lake] Unknown job type: ${job}`);
    process.exit(1);
  }

  const totalTime = Math.round(performance.now() - startTime);
  console.log(`[sync-macro-lake] Done in ${totalTime}ms.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[sync-macro-lake] Fatal error:", err);
  process.exit(1);
});
