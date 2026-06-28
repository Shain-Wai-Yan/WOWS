import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="min-h-screen bg-[#0B0E11]">
      <div className="px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8 max-w-[1600px] mx-auto space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-10 w-40 rounded-lg" />
        </div>

        {/* Symbol info bar */}
        <Skeleton className="h-24 w-full rounded-xl" />

        {/* Chart */}
        <Skeleton className="h-[420px] md:h-[520px] w-full rounded-xl" />

        {/* Lower widgets */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
