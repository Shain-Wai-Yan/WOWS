import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import AIAnalyst from "@/components/AIAnalyst";
import AIAnalystMarketing, { aiAnalystMetadata } from "@/components/marketing/AIAnalystMarketing";

/**
 * Branches on session, the same pattern `/` uses for `LandingHome` vs
 * `DashboardScreen`: a crawler is always signed out, so the marketing branch
 * is what actually gets indexed at this URL, and `aiAnalystMetadata`
 * describes exactly that rather than the gated chat tool a bot never sees.
 *
 * This route used to sit in `proxy.ts`'s `protectedRoutes`, redirecting a
 * signed-out visitor to `/sign-in` before the page ever rendered — which is
 * also why it shipped `noindex` for its entire life until now. Removing it
 * from that list is what makes the branch below reachable at all.
 *
 * A second, independent gate very nearly defeated that: a
 * `layout.tsx` in this same folder ran its own `getAuth()` check and called
 * `redirect('/sign-in')` directly, wrapping this page regardless of what it
 * returned. Next converts a `redirect()` thrown during render into the HTTP
 * response's status and `Location` header even after the page component has
 * already produced a body, so the symptom was a 307 to `/sign-in` with the
 * *correct* marketing HTML still sitting in the response body — everything
 * about the branch below looked right in isolation, and the redirect was
 * coming from a file this change never touched. Deleted; the branch here is
 * now the only gate.
 */
export const metadata = aiAnalystMetadata;
export const dynamic = "force-dynamic";

export default async function AIAnalystPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) return <AIAnalystMarketing />;

  return <AIAnalyst />;
}
