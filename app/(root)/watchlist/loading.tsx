import { Skeleton } from "@/components/ui/skeleton";

/**
 * Worth having: `getWatchlistItems` fans out one Yahoo quote plus one Finnhub
 * profile request per tracked symbol, so a large watchlist keeps the server
 * busy long enough that an unstyled wait is noticeable.
 */
export default function Loading() {
  return (
    <div className="page-shell pb-16">
      <div className="mb-6 space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>

      <div className="rounded-xl border border-hairline bg-surface-1 p-4 sm:rounded-2xl sm:p-6">
        <div className="mb-6 flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <Skeleton className="h-6 w-32" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}
