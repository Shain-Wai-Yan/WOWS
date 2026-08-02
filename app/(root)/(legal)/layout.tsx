import React from "react";

/**
 * Shared shell for the terms / privacy / disclaimer pages.
 *
 * Note there is deliberately no `export const dynamic` here. These pages are
 * static content and would happily prerender, but the `(root)` layout above is
 * `force-dynamic` (it resolves the session for the header), and a child segment
 * cannot be more static than its parent. Declaring `force-static` would read as
 * an optimisation while doing nothing.
 */
const LegalLayout = ({ children }: { children: React.ReactNode }) => (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14 lg:py-16">
        <article className="legal-prose">{children}</article>
    </div>
);

export default LegalLayout;
