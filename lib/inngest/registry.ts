import {
    expireUnverifiedRegistration,
    sendDailyNewsSummary,
    sendSignUpEmail,
    syncCoreRegimeDaily,
    warmDailyBars,
} from "./functions.ts";
import { normalizeInngestScope } from "./scope.ts";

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

export function resolveInngestFunctions(rawScope?: string | null) {
    const scope = normalizeInngestScope(rawScope);
    if (scope === "cron") return [...CRON_FUNCTIONS];
    if (scope === "auth") return [...AUTH_FUNCTIONS];
    if (scope === "none") return [];
    return [...ALL_FUNCTIONS];
}
