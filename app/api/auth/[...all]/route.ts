import { getAuth } from "@/lib/better-auth/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { timingSafeEqual } from "node:crypto";

function hasValidInvitationCode(value: unknown): boolean {
  const configured = process.env.SHAIN_STUDIO_INVITATION_CODE;
  if (!configured || typeof value !== 'string') return false;
  const provided = Buffer.from(value);
  const expected = Buffer.from(configured);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

// getAuth() is async (DB-backed init), so resolve it per request and delegate
// to the Better Auth instance's own handler.
export const { GET, POST } = toNextJsHandler(async (request: Request) => {
  // The public Better Auth handler otherwise exposes a second signup path that
  // bypasses the invitation-code check in `signUpWithEmail`.
  const pathname = new URL(request.url).pathname;
  if (request.method === 'POST' && pathname.endsWith('/sign-up/email')) {
    let body: unknown;
    try {
      body = await request.clone().json();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid request' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!body || typeof body !== 'object' || !hasValidInvitationCode((body as Record<string, unknown>).invitationCode)) {
      return new Response(JSON.stringify({ error: 'Invalid invitation code' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const auth = await getAuth();
  return auth.handler(request);
});
