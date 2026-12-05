import { getSignupSecurityConfig } from "@/lib/better-auth/signup-security";
import { getSessionCookie } from "better-auth/cookies";
import { toNextJsHandler } from "better-auth/next-js";
import { withWritePermit, BackupWriteBlockedError } from '@/database/backup-gate';

export const { GET, POST } = toNextJsHandler(async (request: Request) => {
  const pathname = new URL(request.url).pathname;
  if (request.method === 'GET' && pathname === '/api/auth/get-session' && !getSessionCookie(request)) {
    return Response.json(null, { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } });
  }
  if (request.method === 'POST' && pathname.endsWith('/sign-up/email') && !getSignupSecurityConfig().isReady) {
    return Response.json(
      { error: 'Public sign-up is temporarily unavailable. Please try again later.' },
      { status: 503 },
    );
  }

  try {
    // Better Auth may mutate for POST flows and for some callback GET flows.
    // Give the entire handler one permit so multi-document auth operations
    // cannot be split by a backup freeze.
    return await withWritePermit('better-auth.route-handler', async () => {
      const { getAuth } = await import('@/lib/better-auth/auth');
      const auth = await getAuth();
      return auth.handler(request);
    });
  } catch (error) {
    if (error instanceof BackupWriteBlockedError) {
      return Response.json({ error: error.message, code: error.code }, { status: 503, headers: { 'Retry-After': '300' } });
    }
    throw error;
  }
});
