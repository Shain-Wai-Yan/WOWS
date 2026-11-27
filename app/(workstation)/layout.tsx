import React from "react";
import { MotionProvider } from "@/components/MotionWrappers";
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
            <MotionProvider>{children}</MotionProvider>
        </div>
    );
};

export default WorkstationLayout;
