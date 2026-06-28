import Header from "@/components/Header";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import React from "react";
import Script from "next/script";
import { WatchlistProvider } from "@/components/WatchlistProvider";
import { getWatchlistSymbols } from "@/lib/actions/watchlist.actions";
import KeyboardShortcuts from "@/components/KeyboardShortcuts";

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

    const watchlistSymbols = await getWatchlistSymbols();

    return (
        // Adding the warning here stops the specific error in your logs
        <main className="min-h-screen text-gray-400" suppressHydrationWarning>
            <WatchlistProvider initialSymbols={watchlistSymbols}>
                <Header user={user} />
                <div className="container py-10">
                    {children}
                </div>
                <KeyboardShortcuts />
            </WatchlistProvider>
            <Script src="/charting_library/charting_library.js" strategy="lazyOnload" />
            <Script src="/datafeeds/udf/dist/bundle.js" strategy="lazyOnload" />
        </main>
    )
}

export default Layout;
