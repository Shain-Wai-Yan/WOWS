import type { Metadata } from "next";
import NotFoundContent from "@/components/NotFoundContent";

/**
 * Catches `notFound()` thrown inside the `(root)` segment — an unknown blog
 * slug, an unresolvable symbol — so those render with the site header and
 * footer. Unmatched URLs that never reach a route are handled by the root
 * `app/not-found.tsx` instead.
 */
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return <NotFoundContent />;
}
