import type { Metadata } from "next";
import Link from "next/link";
import NotFoundContent from "@/components/NotFoundContent";

/**
 * Global 404 — served for any URL that matches no route at all.
 *
 * This renders outside the `(root)` group, so it gets neither `Header` nor
 * `SiteFooter`; the surface classes below stand in for the ones that layout
 * would have supplied, and the wordmark gives a way back that does not depend
 * on the nav.
 *
 * Until now there was no 404 page because there were no 404s: the route gate
 * redirected every unrecognised path to `/sign-in`, which Google reads as a
 * soft 404 and which quietly pointed all of the site's dead links at a login
 * form. See the `protectedRoutes` note in `proxy.ts`.
 */
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-gray-900 text-gray-400">
      <header className="border-b border-hairline">
        <div className="page-shell flex h-14 items-center">
          <Link href="/" className="text-lg font-bold tracking-tight text-gray-100">
            WOWS
          </Link>
        </div>
      </header>
      <main className="flex-1">
        <NotFoundContent />
      </main>
    </div>
  );
}
