import React from "react";
import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import { MotionProvider } from "@/components/MotionWrappers";
import AppProviders from "@/components/AppProviders";
import ChartingLibraryPreload from "@/components/ChartingLibraryPreload";

/**
 * The dedicated workstation layout.
 *
 * This layout removes the main site Header and SiteFooter, creating a pure,
 * distraction-free app-like experience (100vh) for the professional trading terminal.
 */
const WorkstationLayout = ({ children }: { children: React.ReactNode }) => {
    return (
        <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--neu-bg)] text-text-primary">
            {/* The workstation's chart iframe fetches the bundle itself. */}
            <ChartingLibraryPreload preloadBundle={false} />
            <MotionProvider>
                <AppProviders>
                    <main className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                        <h1 className="sr-only">Trading Workstation</h1>
                        {children}
                    </main>
                    <KeyboardShortcuts />
                </AppProviders>
            </MotionProvider>
        </div>
    );
};

export default WorkstationLayout;
