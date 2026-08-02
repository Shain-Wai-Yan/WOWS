import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import LegalNav from "@/components/legal/LegalNav";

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
  <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 text-sm text-gray-500 transition-colors hover:text-accent-ink"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
      Back to WOWS
    </Link>

    <div className="mt-5">
      <LegalNav />
    </div>

    <article className="legal-prose mt-8">{children}</article>

    <p className="mt-12 border-t border-hairline pt-6 text-xs leading-relaxed text-gray-500">
      These documents are provided for transparency about how WOWS works. They are not
      legal advice. If anything here is unclear, ask before relying on the platform.
    </p>
  </div>
);

export default LegalLayout;
