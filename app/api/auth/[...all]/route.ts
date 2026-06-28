import { getAuth } from "@/lib/better-auth/auth";
import { toNextJsHandler } from "better-auth/next-js";

// getAuth() is async (DB-backed init), so resolve it per request and delegate
// to the Better Auth instance's own handler.
export const { GET, POST } = toNextJsHandler(async (request: Request) => {
  const auth = await getAuth();
  return auth.handler(request);
});
