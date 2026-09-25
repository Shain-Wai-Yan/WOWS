import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { CANONICAL_HOST } from "@/lib/seo";
import { pairSlugFor, parsePairSlug, parseSymbolsParam } from "@/lib/seo/compare-pairs";
import { isMoverCategory } from "@/lib/markets/screener";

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

/**
 * Routes that require a session. Everything not listed here is public.
 *
 * This list used to be inverted — an allowlist of public routes, with a
 * catch-all `redirect('/sign-in')` for anything absent. That meant every
 * mistyped URL, every dead inbound link and every stale path a crawler still
 * remembered answered `307 → /sign-in` instead of `404`. Google reads a
 * redirect-to-login as a soft 404, so the site was advertising an unbounded
 * space of URLs that all resolved to the same page, and `/sign-in` absorbed
 * crawl budget that belonged to real content. Listing what is actually
 * protected lets everything else fall through to Next's own routing, which
 * knows how to return a real 404.
 */
const protectedRoutes = [
    '/trade',
    '/alerts',
    '/settings',
];

export default async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    /**
     * Host canonicalisation.
     *
     * `wows-stock-analyzer.vercel.app` served this entire site at HTTP 200 — a
     * complete, crawlable duplicate competing with the brand domain for every
     * query. The blog's canonical tags pointed *at* that domain, so Google was
     * being told the Vercel subdomain was the authoritative copy.
     *
     * Preview deployments are exempt (they are supposed to be reachable) but
     * are marked `noindex` below so they never enter the index either.
     */
    const host = request.headers.get('host')?.toLowerCase() ?? '';
    const isLocal =
        host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('[::1]');
    const isPreview =
        process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_ENV === 'development';

    if (host && host !== CANONICAL_HOST && !isLocal && !isPreview) {
        const target = request.nextUrl.clone();
        target.protocol = 'https:';
        target.host = CANONICAL_HOST;
        target.port = '';
        // 308 rather than 301: Google treats them identically for
        // canonicalisation, and 308 cannot silently downgrade a POST to a GET.
        return NextResponse.redirect(target, 308);
    }

    /**
     * `/compare` canonicalisation.
     *
     * A comparison has no meaningful order — "AAPL vs MSFT" and "MSFT vs
     * AAPL" are the same page — so without a canonical rule the two would
     * index as separate URLs for identical content. Both rules below funnel
     * everything onto one form: alphabetically sorted, lowercase,
     * `-vs-`-joined, at `/compare/[pair]`.
     */
    if (pathname === '/compare') {
        const symbols = parseSymbolsParam(request.nextUrl.searchParams.get('symbols'));
        // Two or more symbols is a real comparison and belongs at the pretty
        // path. Zero or one has no "vs" to make a pair out of — CompareForm
        // itself never produces that shape here, but an old bookmark or a
        // hand-edited URL might, and those still work at the bare route.
        if (symbols.length >= 2) {
            const target = request.nextUrl.clone();
            target.pathname = `/compare/${pairSlugFor(symbols)}`;
            target.search = '';
            return NextResponse.redirect(target, 308);
        }
    } else if (pathname === '/markets') {
        // Bare `/markets` used to render the "gainers" tab directly, which
        // meant `/markets` and `/markets/gainers` were two different URLs
        // serving identical content the moment the pretty path shipped.
        // Sending it onward — honouring the old `?tab=` param when present —
        // makes `/markets/[tab]` the single canonical URL for every tab
        // instead of leaving `/markets` as a silent duplicate of one of them.
        const tab = request.nextUrl.searchParams.get('tab');
        const target = request.nextUrl.clone();
        target.pathname = `/markets/${isMoverCategory(tab) ? tab : 'gainers'}`;
        target.search = '';
        return NextResponse.redirect(target, 308);
    } else if (pathname.startsWith('/compare/')) {
        const slug = pathname.slice('/compare/'.length);
        const symbols = parsePairSlug(slug);
        // An invalid slug (one symbol, six symbols, garbage) falls through
        // un-redirected — the route itself 404s it. Only a well-formed pair
        // that isn't already in canonical order/case gets sent there.
        if (symbols) {
            const canonical = pairSlugFor(symbols);
            if (canonical !== slug) {
                const target = request.nextUrl.clone();
                target.pathname = `/compare/${canonical}`;
                return NextResponse.redirect(target, 308);
            }
        }
    }

    if (pathname.startsWith('/trade/leaderboard/')) {
        const traderId = pathname.slice('/trade/leaderboard/'.length);
        const target = request.nextUrl.clone();
        target.pathname = `/trader/${traderId}`;
        return NextResponse.redirect(target, 308);
    }

    const publicTradeRoute = pathname === '/trade/leaderboard' || pathname.startsWith('/trader/');
    const isProtected = !publicTradeRoute && protectedRoutes.some(
        (route) => pathname === route || pathname.startsWith(route + '/'),
    );


    if (isProtected && !getSessionCookie(request)) {
        return NextResponse.redirect(new URL('/sign-in', request.url));
    }

    const response = NextResponse.next();

    if (isPreview) {
        response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }

    return response;
}

/**
 * Everything served straight off disk must be listed here.
 *
 * Files in `public/` are reachable at the root, so `public/charting_library/…`
 * is requested as `/charting_library/…` — an ordinary path this gate happily
 * redirects. The browser then receives an HTML sign-in page where it asked for
 * JavaScript and fails with `Unexpected token '<'`, which is a long way from
 * "your middleware ate a static asset".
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
        '/((?!api|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|opengraph-image|placeholder.svg|robots.txt|sitemap.xml|manifest.webmanifest|sign-in|sign-up|assets|charting_library|readme|venues).*)',
    ],
};
