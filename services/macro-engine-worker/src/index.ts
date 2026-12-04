import {
  runHighFrequencySync,
  runDailyRatesSync,
  runGlobalReleaseEtl,
} from "../../../lib/macro/worker-jobs.ts";

export { runHighFrequencySync, runDailyRatesSync, runGlobalReleaseEtl };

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
