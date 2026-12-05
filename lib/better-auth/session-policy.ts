import { createAuthMiddleware } from 'better-auth/api';

export const browserSessionOptions = {
    cookieCache: { enabled: true, maxAge: 300, strategy: 'jwe', refreshCache: false },
} as const;

// Only the browser's read-only session probe can use a cached identity.
// Built-in auth endpoints and server API calls must check revocation in MongoDB.
export const requireAuthoritativeSession = createAuthMiddleware(async (ctx) => {
    if (ctx.path === '/get-session' && ctx.request?.method === 'GET') return;
    return { context: { query: { ...ctx.query, disableCookieCache: true } } };
});
