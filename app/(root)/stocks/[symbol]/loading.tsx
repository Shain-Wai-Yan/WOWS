import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-shell space-y-4 sm:space-y-6">
      {/* Header — mirrors the page's stack-then-row behaviour */}
      <div className="flex flex-col gap-3 xs:flex-row xs:items-center xs:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-lg" />
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
      </div>

      {/* Symbol info bar */}
      <Skeleton className="h-24 w-full rounded-xl sm:rounded-2xl" />

      {/* Charts + analysis, matching the xl 3/2 split */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5">
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-3">
          <Skeleton className="h-[420px] w-full rounded-xl sm:h-[520px] sm:rounded-2xl lg:h-[580px]" />
          <Skeleton className="h-[380px] w-full rounded-xl sm:h-[460px] sm:rounded-2xl lg:h-[520px]" />
        </div>
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-2">
          <Skeleton className="h-[440px] w-full rounded-xl sm:rounded-2xl" />
          <Skeleton className="h-[460px] w-full rounded-xl sm:rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
