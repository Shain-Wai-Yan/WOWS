import { Skeleton } from "@/components/ui/skeleton";

/**
 * Streaming skeleton for `DashboardScreen` — ticker bar, chart, watchlist,
 * overview + heatmap, news grid, in that order, matching `DashboardHome.tsx`.
 *
 * This used to be `app/(root)/loading.tsx`: one file at the route-group root.
 * A `loading.tsx` wraps its layout's single `{children}` slot in a Suspense
 * boundary, and `(root)/layout.tsx` renders every route in the group through
 * that same slot — so the group-root file applied to literally everything
 * beneath it, not just its intended target. A route with its own `loading.tsx`
 * gets a nested, closer boundary that wins for its own content, but anything
 * without one — `/terms`, `/blogs`, `/blogs/[slug]`, `/markets`, `/calendar`,
 * `/compare`, `/search` — was still flashing this dashboard-shaped skeleton
 * (ticker bar, news grid) while loading content that has neither.
 *
 * It also caused a second, worse bug through the same mechanism: the moment
 * Next starts streaming a Suspense fallback, the response's status line is
 * already committed to 200. `/blogs/[slug]` awaits Strapi before it can call
 * `notFound()`, so an unknown slug streamed this skeleton first and swapped in
 * a "not found" body after — HTTP 200 for a page that doesn't exist, for every
 * bad slug on the site. Moving this component to only the two routes that
 * actually render `DashboardScreen` (`/dashboard` has its own `loading.tsx`
 * importing this; `/` has none, and simply waits) fixes both.
 */
export default function DashboardLoading() {
  return (
    <div className="flex w-full flex-col gap-5 pb-16 sm:gap-7 lg:gap-8">
      {/* Ticker bar */}
      <Skeleton className="h-[76px] w-full rounded-none" />

      {/* Advanced chart — full-bleed on mobile, like the real one */}
      <div className="container">
        <div className="-mx-4 sm:mx-0">
          <Skeleton className="h-[520px] w-full rounded-none sm:h-[620px] sm:rounded-2xl lg:h-[760px]" />
        </div>
      </div>

      <div className="container flex flex-col gap-5 sm:gap-7 lg:gap-8">
        {/* Watchlist */}
        <Skeleton className="h-52 w-full rounded-2xl" />

        {/* Overview + heatmap */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          <Skeleton className="h-[480px] w-full rounded-xl sm:h-[580px] sm:rounded-2xl md:col-span-1 lg:h-[640px]" />
          <Skeleton className="h-[480px] w-full rounded-xl sm:h-[580px] sm:rounded-2xl md:col-span-2 lg:h-[640px]" />
        </div>

        {/* News */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
