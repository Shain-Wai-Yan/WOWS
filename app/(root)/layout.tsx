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
 * No `export const dynamic = 'force-dynamic'` here any more.
 *
 * It was redundant — the session lookup below reads `headers()`, so Next infers
 * a dynamic render for every route under this layout regardless — but it was
 * not harmless. `force-dynamic` opts the segment out of buffering entirely, so
 * the shell flushes before the page component has run. By the time
 * `/blogs/[slug]` called `notFound()` for an unknown slug the status line was
 * already committed, and the route answered 200 with a not-found body: a soft
 * 404 on every bad blog URL. Removing it lets Next hold the status open long
 * enough for `notFound()` to set it.
 */

const Layout = async ({ children }: { children : React.ReactNode }) => {
    const auth = await getAuth();
    // Use 'await headers()' to ensure the session is stable for the server render
    const session = await auth.api.getSession({ headers: await headers() });

    const user = session?.user ? {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
    } : null;

    const watchlistSymbols = await getWatchlistSymbols();

    return (
        // Adding the warning here stops the specific error in your logs
        <div className="flex min-h-dvh flex-col bg-gray-900 text-gray-400" suppressHydrationWarning>
            <MotionProvider>
            <WatchlistProvider initialSymbols={watchlistSymbols}>
                <PaperTradingProvider>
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
