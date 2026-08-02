import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

export async function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    const sessionCookie = getSessionCookie(request);

    // Public routes that don't require authentication.
    // Anything a signed-out visitor or a crawler must be able to reach: the
    // marketing home, the market-data surfaces, and the legal pages. Personal
    // routes (/watchlist, /alerts, /settings, /trade, /ai-analyst) are absent
    // on purpose and fall through to the redirect below.
    const publicRoutes = [
        '/',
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
