import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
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
