import Header from "@/components/Header";
import React from "react";
import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import { MotionProvider } from "@/components/MotionWrappers";
import SiteFooter from "@/components/SiteFooter";
import AppProviders from "@/components/AppProviders";
import { MarketSearchProvider } from "@/components/MarketSearch";
import { searchStocks } from "@/lib/actions/finnhub.actions";

/**
 * Public routes share a static shell. Auth and watchlist personalization are
 * resolved by AppProviders/HeaderAccount after hydration, so a public page no
 * longer pays for Better Auth and MongoDB before its first byte can be served.
 */
const Layout = async ({ children }: { children : React.ReactNode }) => {
    const initialStocks = await searchStocks();

    return (
        <div className="flex min-h-dvh flex-col bg-gray-900 text-gray-400">
            <MotionProvider>
            <AppProviders>
                <MarketSearchProvider initialStocks={initialStocks}>
                    <Header />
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
                </MarketSearchProvider>
            </AppProviders>
            </MotionProvider>
        </div>
    )
}

export default Layout;
