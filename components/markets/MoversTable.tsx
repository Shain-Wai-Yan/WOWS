'use client';

import Link from "next/link";
import { usePolledJson } from "@/hooks/usePolledJson";
import { Skeleton } from "@/components/ui/skeleton";
import type { Mover, MoverCategory } from "@/lib/markets/screener";

/**
 * A movers table that server-renders its first paint and then keeps itself
 * fresh client-side.
 *
 * `usePolledJson` is reused rather than a bare `setInterval`: it already pauses
 * while the tab is hidden and catches up on focus, which matters because this
 * is backed by a free-tier upstream.
 */

const REFRESH_MS = 60_000;

const compact = (value: number | null) => {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toFixed(0);
};

const money = (value: number) =>
  `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    // Sub-dollar crypto would otherwise all render as $0.00.
    maximumFractionDigits: value < 1 ? 6 : 2,
  })}`;

const MoversTable = ({
  category,
  initialMovers,
}: {
  category: MoverCategory;
  initialMovers: Mover[];
}) => {
  const { data, error } = usePolledJson<{ movers: Mover[] }>(
    `/api/markets/movers?category=${category}`,
    REFRESH_MS,
  );

  // Server-rendered rows hold the screen until the first poll lands, so there
  // is no empty flash on navigation between tabs.
  const movers = data?.movers ?? initialMovers;

  if (movers.length === 0) {
    return (
      <div className="rounded-xl border border-hairline bg-surface-1 p-8 text-center shadow-elev-1 sm:rounded-2xl">
        <p className="text-sm text-gray-400">
          {error
            ? "Couldn't load movers just now — the market data provider may be rate limiting. It'll retry shortly."
            : "No movers to show right now. Markets may be closed."}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline text-left text-xs uppercase tracking-wide text-gray-500">
              <th scope="col" className="px-4 py-3 font-medium">Symbol</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Price</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Change</th>
              <th scope="col" className="hidden px-4 py-3 text-right font-medium sm:table-cell">Volume</th>
              <th scope="col" className="hidden px-4 py-3 text-right font-medium md:table-cell">Mkt cap</th>
            </tr>
          </thead>
          <tbody>
            {movers.map((mover) => {
              const up = mover.changePercent >= 0;

              return (
                <tr
                  key={mover.symbol}
                  className="border-b border-hairline transition-colors last:border-b-0 hover:bg-tint-strong"
                >
                  <td className="px-4 py-3">
                    <Link href={`/stocks/${mover.symbol}`} className="block min-w-0">
                      <span className="block truncate font-semibold text-gray-100">
                        {mover.symbol}
                      </span>
                      <span className="block max-w-[16rem] truncate text-xs text-gray-500">
                        {mover.name}
                      </span>
                    </Link>
                  </td>
                  <td className="tnum px-4 py-3 text-right text-gray-100">{money(mover.price)}</td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`tnum inline-block rounded-md px-2 py-0.5 text-xs font-bold ${
                        up ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
                      }`}
                    >
                      {up ? "+" : ""}
                      {mover.changePercent.toFixed(2)}%
                    </span>
                  </td>
                  <td className="tnum hidden px-4 py-3 text-right text-gray-400 sm:table-cell">
                    {compact(mover.volume)}
                  </td>
                  <td className="tnum hidden px-4 py-3 text-right text-gray-400 md:table-cell">
                    {compact(mover.marketCap)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const MoversTableSkeleton = () => (
  <div className="space-y-2 rounded-xl border border-hairline bg-surface-1 p-4 shadow-elev-1 sm:rounded-2xl">
    {Array.from({ length: 8 }).map((_, i) => (
      <Skeleton key={i} className="h-12 w-full rounded-lg" />
    ))}
  </div>
);

export default MoversTable;
