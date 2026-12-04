import { enforcedNewsMode } from "../cost-control/runtime.ts";

export interface MacroSyncScheduleConfig {
  marketCron: string | null;
  ratesCron: string | null;
  releaseCron: string | null;
}

function assertMacroSyncHostAllowed(env: Record<string, string | undefined>) {
  if (env.VERCEL || !env.K_SERVICE) {
    throw new Error("Scheduled macro synchronization is restricted to the Cloud Run worker");
  }
  if (env.MACRO_SYNC_BUDGET_APPROVED !== "true") {
    throw new Error("Macro synchronization requires MACRO_SYNC_BUDGET_APPROVED=true");
  }
}

/**
 * Resolves Cloud Run cron expressions for scheduled macro workers.
 * Defaults to disabled (`off`) locally, in CI, and on Vercel.
 */
export function resolveMacroSyncConfig(
  env: Record<string, string | undefined> = process.env
): MacroSyncScheduleConfig {
  const marketRaw = env.MACRO_MARKET_SYNC_SCHEDULE?.trim() || "off";
  const ratesRaw = env.MACRO_RATES_SYNC_SCHEDULE?.trim() || "off";
  const releaseRaw = env.MACRO_RELEASE_SYNC_SCHEDULE?.trim() || "off";

  if (!["off", "hourly", "market-15m"].includes(marketRaw)) {
    throw new Error("MACRO_MARKET_SYNC_SCHEDULE must be off, hourly, or market-15m");
  }
  if (!["off", "daily"].includes(ratesRaw)) {
    throw new Error("MACRO_RATES_SYNC_SCHEDULE must be off or daily");
  }
  if (!["off", "weekly", "daily"].includes(releaseRaw)) {
    throw new Error("MACRO_RELEASE_SYNC_SCHEDULE must be off, weekly, or daily");
  }

  const anyEnabled = marketRaw !== "off" || ratesRaw !== "off" || releaseRaw !== "off";
  if (!anyEnabled) {
    return { marketCron: null, ratesCron: null, releaseCron: null };
  }

  assertMacroSyncHostAllowed(env);

  const budgetMode = enforcedNewsMode(env);
  if (budgetMode === "off") {
    return { marketCron: null, ratesCron: null, releaseCron: null };
  }

  const marketCron =
    marketRaw === "off"
      ? null
      : marketRaw === "market-15m" && budgetMode === "normal"
      ? "*/15 13-21 * * 1-5"
      : "0 * * * *";

  const ratesCron = ratesRaw === "daily" ? "0 6 * * *" : null;

  const releaseCron =
    releaseRaw === "off"
      ? null
      : releaseRaw === "daily" && budgetMode === "normal"
      ? "0 4 * * *"
      : "0 4 * * 0";

  return { marketCron, ratesCron, releaseCron };
}

