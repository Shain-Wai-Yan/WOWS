import Header from "@/components/Header";
import React from "react";
import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import { MotionProvider } from "@/components/MotionWrappers";
import SiteFooter from "@/components/SiteFooter";
import AppProviders from "@/components/AppProviders";

/**
 * Public routes share a static shell. Auth and watchlist personalization are
 * resolved by AppProviders/HeaderAccount after hydration, so a public page no
 * longer pays for Better Auth and MongoDB before its first byte can be served.
 */
const Layout = ({ children }: { children : React.ReactNode }) => {
    return (
        // Adding the warning here stops the specific error in your logs
        <div className="flex min-h-dvh flex-col bg-gray-900 text-gray-400" suppressHydrationWarning>
            <MotionProvider>
            <AppProviders>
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
            </AppProviders>
            </MotionProvider>
        </div>
    )
}

export default Layout;
