import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { pairSlugFor, parsePairSlug, parseSymbolsParam } from "@/lib/seo/compare-pairs";
import { isMoverCategory } from "@/lib/markets/screener";
import { signInHref } from "@/lib/config/auth-return";

const protectedRoutes = ['/trade', '/alerts', '/settings'];

export default function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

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

    if (pathname === '/verify-email' && (request.nextUrl.searchParams.has('email') || request.nextUrl.searchParams.has('name'))) {
        const target = request.nextUrl.clone();
        target.searchParams.delete('email');
        target.searchParams.delete('name');
        return NextResponse.redirect(target);
    }

    const isProtected = protectedRoutes.some(
        (route) => pathname === route || pathname.startsWith(route + '/'),
    );


    if (isProtected && !getSessionCookie(request)) {
        return NextResponse.redirect(new URL(signInHref(pathname + request.nextUrl.search), request.url));
    }

    return NextResponse.next();
}

// Keep public render and asset paths off the Node proxy.
export const config = {
    matcher: [
        '/trade',
        '/trade/((?!leaderboard(?:/|$)).*)',
        '/alerts/:path*',
        '/settings/:path*',
        '/compare/:pair?',
        '/markets',
        '/verify-email',
    ],
};
