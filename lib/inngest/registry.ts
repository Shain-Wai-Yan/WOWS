import {
    expireUnverifiedRegistration,
    sendDailyNewsSummary,
    sendSignUpEmail,
    syncCoreRegimeDaily,
    warmDailyBars,
} from "./functions.ts";
import { normalizeInngestScope } from "./scope.ts";
import { createNewsRefreshFunction } from './news-refresh.ts';
import { createMacroSyncFunctions } from './macro-sync.ts';

export { normalizeInngestScope, type InngestServeScope } from "./scope.ts";

export const CRON_FUNCTIONS = [
    sendDailyNewsSummary,
    warmDailyBars,
    syncCoreRegimeDaily,
] as const;

export const AUTH_FUNCTIONS = [
    sendSignUpEmail,
    expireUnverifiedRegistration,
] as const;

export const ALL_FUNCTIONS = [
    sendSignUpEmail,
    sendDailyNewsSummary,
    warmDailyBars,
    expireUnverifiedRegistration,
    syncCoreRegimeDaily,
] as const;

export function resolveInngestFunctions(rawScope?: string | null, env: NodeJS.ProcessEnv = process.env) {
    const scope = normalizeInngestScope(rawScope);
    if (scope === "auth") return [...AUTH_FUNCTIONS];
    if (scope === "none") return [];
    const refresh = createNewsRefreshFunction(env);
    const macroSyncs = createMacroSyncFunctions(env);
    const functions = scope === 'cron' ? [...CRON_FUNCTIONS] : [...ALL_FUNCTIONS];
    return [...functions, ...(refresh ? [refresh] : []), ...macroSyncs];
}
