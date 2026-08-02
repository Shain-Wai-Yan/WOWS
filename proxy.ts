import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Route gate. Must live at the project root as `proxy.ts` (Next 16's successor
 * to `middleware.ts`) and export the handler as the default export.
 *
 * It previously sat at `middleware/index.ts`, which Next.js does not recognise
 * as middleware at all: the build emitted no middleware bundle and this gate
 * never ran, leaving every "protected" route reachable while signed out. The
 * app was not wide open — the `(root)` layout resolves the session and server
 * actions re-check it independently — but the coarse redirect was absent, and
 * nothing surfaced that because an inert middleware fails silently.
 *
 * If you move or rename this, confirm `next build` still prints a
 * `ƒ Proxy (Middleware)` entry in its route table. That line is the only
 * feedback that it is wired up at all.
 */

export default async function proxy(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    const sessionCookie = getSessionCookie(request);

    // Public routes that don't require authentication.
    // Anything a signed-out visitor or a crawler must be able to reach: the
    // marketing home, the market-data surfaces, and the legal pages. Personal
    // routes (/watchlist, /alerts, /settings, /trade, /ai-analyst) are absent
    // on purpose and fall through to the redirect below.
    const publicRoutes = [
        '/',
        '/dashboard',
        '/crypto-dashboard',
        '/search',
        '/stocks',
        '/markets',
        '/calendar',
        '/compare',
        '/blogs',
        '/terms',
        '/privacy',
        '/disclaimer',
        '/unsubscribe',
    ];
    
    // Check if the current route is public
    const isPublicRoute = publicRoutes.some(route => 
        pathname === route || pathname.startsWith(route + '/')
    );

    // If it's a public route, allow access
    if (isPublicRoute) {
        return NextResponse.next();
    }

    // For protected routes (like /ai-analyst), require authentication
    if (!sessionCookie) {
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico|sign-in|sign-up|assets).*)',
    ],
};
