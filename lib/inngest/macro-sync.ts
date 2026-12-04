import { inngest } from "./client.ts";
import { resolveMacroSyncConfig } from "../macro/sync-policy.ts";
import {
  buildReleaseId,
  createGlobalReleaseChunks,
  finalizeGlobalRelease,
  hydrateReleaseCentralBanks,
  resolveMacroCountryBatch,
  runDailyRatesSync,
  runHighFrequencySync,
  type CoverageMatrix,
} from "../macro/worker-jobs.ts";

/**
 * Registers Cloud Run macro Inngest functions based on policy environment variables.
 * Returns an empty array when all macro schedules are `off` (default locally and on Vercel).
 */
export function createMacroSyncFunctions(env: NodeJS.ProcessEnv = process.env) {
  const config = resolveMacroSyncConfig(env);
  const functions = [];

  if (config.marketCron) {
    functions.push(
      inngest.createFunction(
        { id: "macro-market-refresh", concurrency: { limit: 1 }, retries: 1 },
        [{ event: "app/macro.sync-market" }, { cron: config.marketCron }],
        async ({ step }) => step.run("sync-yields-and-commodities", () => runHighFrequencySync())
      )
    );
  }

  if (config.ratesCron) {
    functions.push(
      inngest.createFunction(
        { id: "macro-rates-refresh", concurrency: { limit: 1 }, retries: 1 },
        [{ event: "app/macro.sync-rates" }, { cron: config.ratesCron }],
        async ({ step }) => step.run("sync-central-bank-rates", () => runDailyRatesSync())
      )
    );
  }

  if (config.releaseCron) {
    functions.push(
      inngest.createFunction(
        { id: "macro-global-release-etl", concurrency: { limit: 1 }, retries: 1 },
        [{ event: "app/macro.sync-release" }, { cron: config.releaseCron }],
        async ({ step }) => {
          const releaseId = await step.run("init-release", async () => {
            await hydrateReleaseCentralBanks();
            return buildReleaseId();
          });

          const chunks = createGlobalReleaseChunks();
          const allIso3s: string[] = [];
          const coverageMatrix: CoverageMatrix = {};

          for (let i = 0; i < chunks.length; i++) {
            const batchResult = await step.run(`resolve-batch-${i}`, () =>
              resolveMacroCountryBatch(releaseId, chunks[i])
            );
            allIso3s.push(...batchResult.resolvedIso3s);
            Object.assign(coverageMatrix, batchResult.coverageMatrix);
          }

          return step.run("finalize-release", () =>
            finalizeGlobalRelease(releaseId, allIso3s, coverageMatrix)
          );
        }
      )
    );
  }

  return functions;
}

