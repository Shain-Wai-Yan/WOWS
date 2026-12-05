import { cache } from 'react';
import { getSessionCookie } from 'better-auth/cookies';
import type { getAuth as GetAuthFn } from '../../lib/better-auth/auth.ts';

/**
 * Fast-path session resolution that checks for Better Auth's session cookie
 * (both standard `better-auth.session_token` and `__Secure-better-auth.session_token`)
 * before loading Better Auth or connecting to MongoDB.
 */
export async function resolveSessionFromHeaders(
    reqHeaders: Headers,
    loadAuth?: typeof GetAuthFn,
) {
    if (!getSessionCookie(reqHeaders)) {
        return null;
    }
    const resolveAuth = loadAuth ?? (await import('../../lib/better-auth/auth.ts')).getAuth;
    const auth = await resolveAuth();
    return auth.api.getSession({ headers: reqHeaders, query: { disableCookieCache: true } });
}

/**
 * Resolve the current Better Auth session once per Server Component render.
 *
 * Layouts and pages commonly need the same answer. React's request-scoped
 * cache lets them share the one database-backed lookup without extending the
 * lifetime past the request or sharing a session between users.
 */
export const getCurrentSession = cache(async () => {
    const { headers } = await import('next/headers');
    const reqHeaders = await headers();
    return resolveSessionFromHeaders(reqHeaders);
});

/**
 * The signed-in user's id, or null.
 *
 * Exists because `proxy.ts` cannot answer this question. The gate there checks
 * that a session *cookie* is present — that is the documented Better Auth
 * middleware pattern, and it is deliberately cheap: verifying the session would
 * mean a database round trip on every request the matcher touches. A cookie can
 * outlive the session it points at, so "got past the gate" is not "is signed
 * in", and only this resolves the difference.
 *
 * That gap is reachable, not theoretical. `changePassword` passes
 * `revokeOtherSessions: true`, so changing your password on one device deletes
 * the session record behind every other device's cookie while leaving the
 * cookie itself in the browser. Without this check those devices walk through
 * the gate and land on a page that renders an empty watchlist — telling someone
 * their data is gone when they are merely logged out.
 */
export async function getSessionUserId(): Promise<string | null> {
    try {
        const session = await getCurrentSession();
        return session?.user?.id ?? null;
    } catch (error: unknown) {
        // Rethrow Next.js dynamic bail-out so Next.js handles route dynamic de-opt cleanly without false-positive error noise
        const errObj = error as { digest?: string; message?: string } | null;
        if (
            errObj &&
            typeof errObj === 'object' &&
            (errObj.digest === 'DYNAMIC_SERVER_USAGE' ||
             (typeof errObj.message === 'string' && errObj.message.includes('Dynamic server usage')))
        ) {
            throw error;
        }
        // A database blip must read as "not signed in" rather than throwing an
        // error page: the caller's next move is a redirect to /sign-in, which
        // is the right destination either way.
        console.error('getSessionUserId error:', error);
        return null;
    }
}
