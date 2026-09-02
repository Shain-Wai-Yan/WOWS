import { Skeleton } from "@/components/ui/skeleton";

/**
 * Worth having: the batched quote request and cached metadata are much faster
 * than the old per-row fan-out, but a cold provider or Atlas free-tier wake-up
 * can still take long enough that an unstyled wait is noticeable.
 */
export default function Loading() {
  return (
    <div className="page-shell pb-16">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Skeleton className="h-7 w-36 rounded-lg" />
          <Skeleton className="h-3.5 w-60 rounded-md" />
        </div>
        <Skeleton className="h-8 w-44 rounded-lg" />
      </div>

      <div className="space-y-3">
        {/* Toolbar skeleton */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-surface-1 p-2.5 sm:p-3">
          <Skeleton className="h-8 w-56 rounded-lg" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-28 rounded-lg" />
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        </div>

        {/* Compact rows skeleton */}
        <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 divide-y divide-hairline">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-7.5 w-7.5 rounded-md" />
                <div className="space-y-1">
                  <Skeleton className="h-4 w-16 rounded" />
                  <Skeleton className="h-3 w-32 rounded" />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-4 w-20 rounded" />
                <Skeleton className="h-6 w-16 rounded-md" />
                <div className="flex items-center gap-1">
                  <Skeleton className="h-7.5 w-7.5 rounded-lg" />
                  <Skeleton className="h-7.5 w-7.5 rounded-lg" />
                  <Skeleton className="h-7.5 w-7.5 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
