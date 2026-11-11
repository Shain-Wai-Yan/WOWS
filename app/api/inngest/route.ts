import type { NextRequest } from "next/server";
import { normalizeInngestScope } from "@/lib/inngest/scope";

/**
 * Inngest execution endpoint on Vercel.
 *
 * Set `INNGEST_SERVE_SCOPE=none` on Vercel once the Cloud Run worker
 * (services/inngest-worker) is synced. The route then answers 404 without
 * importing the Inngest SDK or the function graph, so stray syncs from the
 * Inngest Vercel integration fail harmlessly instead of re-pointing the app's
 * execution URL back at Vercel (which would silently move all background
 * compute back onto Vercel functions).
 *
 * Any other scope lazy-loads the handlers on first request.
 */
type RouteHandler = (req: NextRequest, ctx: unknown) => Promise<Response>;
type InngestHandlers = { GET: RouteHandler; POST: RouteHandler; PUT: RouteHandler };

const scope = normalizeInngestScope(process.env.INNGEST_SERVE_SCOPE);
let handlersPromise: Promise<InngestHandlers> | undefined;

function loadHandlers(): Promise<InngestHandlers> {
    handlersPromise ??= Promise.all([
        import("inngest/next"),
        import("@/lib/inngest/client"),
        import("@/lib/inngest/registry"),
    ])
        .then(([{ serve }, { inngest }, { resolveInngestFunctions }]) =>
            serve({
                client: inngest,
                functions: resolveInngestFunctions(scope),
                signingKey: process.env.INNGEST_SIGNING_KEY,
                signingKeyFallback: process.env.INNGEST_SIGNING_KEY_FALLBACK,
            }),
        )
        .catch((error) => {
            // Don't cache a failed import for the life of the instance.
            handlersPromise = undefined;
            throw error;
        });
    return handlersPromise;
}

function offloaded(): Response {
    return Response.json(
        { error: "Inngest execution is served by the Cloud Run worker" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
    );
}

export async function GET(req: NextRequest, ctx: unknown): Promise<Response> {
    if (scope === "none") return offloaded();
    return (await loadHandlers()).GET(req, ctx);
}

export async function POST(req: NextRequest, ctx: unknown): Promise<Response> {
    if (scope === "none") return offloaded();
    return (await loadHandlers()).POST(req, ctx);
}

export async function PUT(req: NextRequest, ctx: unknown): Promise<Response> {
    if (scope === "none") return offloaded();
    return (await loadHandlers()).PUT(req, ctx);
}
