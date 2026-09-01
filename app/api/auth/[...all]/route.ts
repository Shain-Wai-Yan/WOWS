import { getAuth } from "@/lib/better-auth/auth";
import { getSignupSecurityConfig } from "@/lib/better-auth/signup-security";
import { toNextJsHandler } from "better-auth/next-js";

export const { GET, POST } = toNextJsHandler(async (request: Request) => {
  const pathname = new URL(request.url).pathname;
  if (request.method === 'POST' && pathname.endsWith('/sign-up/email') && !getSignupSecurityConfig().isReady) {
    return Response.json(
      { error: 'Public sign-up is temporarily unavailable. Please try again later.' },
      { status: 503 },
    );
  }

  const auth = await getAuth();
  return auth.handler(request);
});
