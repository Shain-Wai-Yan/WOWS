import Header from "@/components/Header";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import React from "react";
import { WatchlistProvider } from "@/components/WatchlistProvider";
import { PaperTradingProvider } from "@/components/PaperTradingProvider";
import { getWatchlistSymbols } from "@/lib/actions/watchlist.actions";
import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import { MotionProvider } from "@/components/MotionWrappers";
import SiteFooter from "@/components/SiteFooter";

/**
 * This shell reads the current session and the user's watchlist, so it must be
 * rendered at request time. Without an explicit declaration, Next can attempt
 * to prerender public pages through this layout and make a production build
 * depend on live MongoDB availability. Blog pages call `notFound()` from
 * `generateMetadata()` before streaming begins, so unknown slugs still get a
 * real 404 while the shell remains dynamic.
 */
export const dynamic = 'force-dynamic';

const Layout = async ({ children }: { children : React.ReactNode }) => {
    const auth = await getAuth();
    // Use 'await headers()' to ensure the session is stable for the server render
    const session = await auth.api.getSession({ headers: await headers() });

    const user = session?.user ? {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
    } : null;

    // Reuse the session resolved above. Calling the action without an id would
    // resolve the same Better Auth session a second time on every request.
    const watchlistSymbols = await getWatchlistSymbols(user?.id ?? null);

    return (
        // Adding the warning here stops the specific error in your logs
        <div className="flex min-h-dvh flex-col bg-gray-900 text-gray-400" suppressHydrationWarning>
            <MotionProvider>
            <WatchlistProvider initialSymbols={watchlistSymbols}>
                <PaperTradingProvider authenticated={!!user} userId={user?.id}>
                    <Header user={user} />
                    {/* No padding or max-width here on purpose: each route owns
                        its own shell. Wrapping children in a padded container
                        double-padded every page (the pages already pad
                        themselves) and nested their `min-h-screen` inside
                        vertical padding, which forced a scrollbar on views
                        that should have fit exactly. */}
                    <main className="flex-1">
                        {children}
                    </main>
                    <SiteFooter />
                    <KeyboardShortcuts />
                </PaperTradingProvider>
            </WatchlistProvider>
            </MotionProvider>
        </div>
    )
}

export default Layout;
