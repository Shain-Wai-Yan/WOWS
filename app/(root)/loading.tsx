import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex min-h-screen w-full flex-col gap-6 md:gap-8 bg-zinc-950 pb-20">
      {/* Ticker bar */}
      <Skeleton className="h-[76px] w-full rounded-none" />

      {/* Advanced chart */}
      <div className="w-full px-0 md:px-6 lg:px-8 md:max-w-[1600px] md:mx-auto">
        <Skeleton className="h-[420px] md:h-[520px] w-full rounded-2xl" />
      </div>

      <div className="flex flex-col gap-6 md:gap-8 px-4 md:px-6 lg:px-8 max-w-[1600px] w-full mx-auto">
        {/* Watchlist */}
        <Skeleton className="h-48 w-full rounded-2xl" />

        {/* Overview + heatmap */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
          <Skeleton className="h-[420px] md:h-[580px] w-full rounded-2xl md:col-span-1" />
          <Skeleton className="h-[420px] md:h-[580px] w-full rounded-2xl md:col-span-2" />
        </div>

        {/* News */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
