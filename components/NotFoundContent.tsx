import Link from "next/link";
import { Compass } from "lucide-react";

/**
 * Body of the 404 page, shared by the root `app/not-found.tsx` (which renders
 * outside the `(root)` group and so has no header or footer of its own) and
 * `app/(root)/not-found.tsx` (which does).
 *
 * The links are the point. Before this existed, every unknown URL redirected to
 * `/sign-in`, so a crawler following a stale inbound link hit a dead end and the
 * link equity went nowhere. A 404 that routes onward recovers it.
 */

const DESTINATIONS = [
  { href: "/dashboard", label: "Market dashboard", hint: "Charts, movers and news in one view" },
  { href: "/markets/gainers", label: "Market movers", hint: "Today's gainers, losers and most active" },
  { href: "/crypto-dashboard", label: "Crypto", hint: "Bitcoin and the major pairs" },
  { href: "/compare", label: "Compare stocks", hint: "Put symbols side by side" },
  { href: "/blogs", label: "Articles", hint: "Guides and market write-ups" },
  { href: "/about", label: "About WOWS", hint: "What this is and who builds it" },
];

export default function NotFoundContent() {
  return (
    <div className="page-shell flex flex-col items-center py-16 text-center sm:py-24">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-surface-2">
        <Compass className="h-7 w-7 text-gray-500" aria-hidden />
      </div>

      <p className="mt-6 text-sm font-semibold tracking-widest text-gray-500 uppercase">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
        There&apos;s nothing at this address
      </h1>
      <p className="mt-3 max-w-md text-sm text-gray-400">
        The page may have moved, or the link that brought you here was never right.
        Press <kbd className="rounded border border-hairline bg-surface-2 px-1.5 py-0.5 text-xs">⌘K</kbd>{" "}
        to search for a symbol, or pick up from one of these.
      </p>

      <ul className="mt-10 grid w-full max-w-2xl grid-cols-1 gap-3 text-left sm:grid-cols-2">
        {DESTINATIONS.map(({ href, label, hint }) => (
          <li key={href}>
            <Link
              href={href}
              className="block rounded-xl border border-hairline bg-surface-1 p-4 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
            >
              <span className="text-sm font-semibold text-gray-100">{label}</span>
              <span className="mt-0.5 block text-xs text-gray-500">{hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
