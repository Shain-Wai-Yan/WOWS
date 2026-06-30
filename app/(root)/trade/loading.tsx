import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-6 sm:px-6 lg:px-8 pb-20">
      <div className="max-w-[1400px] mx-auto space-y-6">
        <Skeleton className="h-9 w-56" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </div>
  );
}
