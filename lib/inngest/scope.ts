/**
 * Dependency-free Inngest serve-scope + App ID resolution.
 *
 * Kept separate from `client.ts` / `registry.ts` so the Vercel route can decide
 * whether it serves anything at all WITHOUT importing the Inngest SDK or the
 * function graph (AI SDK, Mongoose, Resend, ...). That keeps the disabled
 * route's cold start close to free.
 */

export type InngestServeScope = "all" | "cron" | "auth" | "none";

export const INNGEST_DEFAULT_APP_ID = "wows-background-jobs";

const SCOPE_ALIASES: Record<string, InngestServeScope> = {
    all: "all",
    cron: "cron",
    "cron-only": "cron",
    auth: "auth",
    "auth-only": "auth",
    none: "none",
    off: "none",
    disabled: "none",
};

/**
 * Unset/blank → "all" (backwards compatible). Unknown values throw instead of
 * silently widening to "all": a typo such as `crons` would otherwise make a
 * deployment register every function and fight the other deployment for the
 * same Inngest app.
 */
export function normalizeInngestScope(rawScope?: string | null): InngestServeScope {
    const normalized = rawScope?.trim().toLowerCase();
    if (!normalized) return "all";
    const scope = SCOPE_ALIASES[normalized];
    if (!scope) {
        throw new Error(
            `[inngest] Unknown INNGEST_SERVE_SCOPE "${rawScope}". Expected one of: all, cron, auth, none.`,
        );
    }
    return scope;
}

/**
 * Inngest treats every sync of an App ID as the COMPLETE function list for that
 * app. If two deployments serve different subsets ("cron" on Cloud Run, "auth"
 * on Vercel) under the same App ID, each sync deletes the other's functions.
 * Partial scopes therefore always get a scope-suffixed App ID so they register
 * as independent apps. "all" / "none" keep the base ID so existing function
 * IDs (and in-flight runs such as sleeping registration expiries) are preserved.
 */
export function resolveInngestAppId(env: NodeJS.ProcessEnv = process.env): string {
    const base = env.INNGEST_APP_ID?.trim() || INNGEST_DEFAULT_APP_ID;
    const scope = normalizeInngestScope(env.INNGEST_SERVE_SCOPE);
    if (scope === "cron" || scope === "auth") {
        const suffix = `-${scope}`;
        return base.endsWith(suffix) ? base : `${base}${suffix}`;
    }
    return base;
}
