import { headers } from 'next/headers';
import { getAuth } from '../../lib/better-auth/auth.ts';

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
        const auth = await getAuth();
        const session = await auth.api.getSession({ headers: await headers() });
        return session?.user?.id ?? null;
    } catch (error) {
        // A database blip must read as "not signed in" rather than throwing an
        // error page: the caller's next move is a redirect to /sign-in, which
        // is the right destination either way.
        console.error('getSessionUserId error:', error);
        return null;
    }
}
