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

/**
 * Everything served straight off disk must be listed here.
 *
 * Files in `public/` are reachable at the root, so `public/charting_library/…`
 * is requested as `/charting_library/…` — an ordinary path this gate happily
 * redirects to `/sign-in`. The browser then receives an HTML sign-in page where
 * it asked for JavaScript and fails with `Unexpected token '<'`, which is a
 * long way from "your middleware ate a static asset".
 *
 * That is exactly what happened to the TradingView charting library: it broke
 * for every signed-out visitor the moment this gate started running, and stayed
 * hidden while the chart pages were themselves auth-gated. `assets` was already
 * excluded; `charting_library` was not.
 *
 * `robots.txt` and `sitemap.xml` are the same trap from the other direction.
 * They are not files in `public/` — Next generates them from `app/robots.ts`
 * and `app/sitemap.ts` — but they still answer at the root, and the gate was
 * redirecting both to `/sign-in`. Crawlers are always signed out, so a sitemap
 * that 307s is a sitemap that does not exist, and every page this branch added
 * to it was being advertised to nobody.
 *
 * `tests/proxy-matcher.test.mts` walks both `public/` and the root of `app/`
 * and fails if anything served from either is left gated, so neither version of
 * this can happen quietly again.
 */
export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|sign-in|sign-up|assets|charting_library|readme).*)',
    ],
};
