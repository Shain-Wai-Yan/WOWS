'use client';

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { usePolledJson } from "@/hooks/usePolledJson";
import { Skeleton } from "@/components/ui/skeleton";
import SymbolLogo from "@/components/SymbolLogo";
import { displaySymbol } from "@/lib/symbol-logo";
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

/**
 * Proportional bar behind the change cell.
 *
 * Scaled against the largest absolute move in the current list rather than a
 * fixed range, so the column always reads as a ranking — the point of a movers
 * table is relative magnitude, and raw percentages make you do that comparison
 * in your head.
 */
const ChangeCell = ({ percent, max }: { percent: number; max: number }) => {
  const up = percent >= 0;
  const width = max > 0 ? Math.max((Math.abs(percent) / max) * 100, 3) : 0;

  return (
    <div className="relative flex items-center justify-end gap-1.5">
      <span
        aria-hidden
        className={`absolute inset-y-0.5 right-0 rounded-sm ${up ? "bg-green-500/10" : "bg-red-500/10"}`}
        style={{ width: `${width}%` }}
      />
      <span
        className={`relative tnum whitespace-nowrap text-[13px] font-semibold sm:text-sm ${
          up ? "text-green-400" : "text-red-400"
        }`}
      >
        {up ? "+" : ""}
        {percent.toFixed(2)}%
      </span>
      {/* The arrow is redundant with the colour and the sign, so it is the
          first thing to go when width is scarce. */}
      {up ? (
        <ArrowUpRight className="relative hidden h-3.5 w-3.5 shrink-0 text-green-400 sm:block" aria-hidden />
      ) : (
        <ArrowDownRight className="relative hidden h-3.5 w-3.5 shrink-0 text-red-400 sm:block" aria-hidden />
      )}
    </div>
  );
};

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
  const maxAbsChange = movers.reduce((max, m) => Math.max(max, Math.abs(m.changePercent)), 0);

  if (movers.length === 0) {
    return (
      <div className="panel items-center px-6 py-16 text-center">
        <p className="max-w-sm text-sm leading-relaxed text-gray-400">
          {error
            ? "Couldn't load movers just now — the market data provider may be rate limiting. It'll retry shortly."
            : "No movers to show right now. Markets may be closed."}
        </p>
      </div>
    );
  }

  return (
    <div className="panel">
      {/* No `min-w` below sm. A fixed minimum pushed price and change — the
          only two columns anyone opens this page for — off the right edge of a
          phone behind a horizontal scroll. The wide columns are hidden at that
          size instead, so what remains fits. */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm sm:min-w-[38rem]">
          <thead>
            <tr className="border-b border-hairline bg-tint text-left text-[11px] font-medium uppercase tracking-wider text-gray-500">
              <th scope="col" className="hidden w-10 py-2.5 pl-4 pr-0 text-center font-medium sm:table-cell">
                #
              </th>
              <th scope="col" className="py-2.5 pl-3 pr-2 font-medium sm:px-3">Symbol</th>
              <th scope="col" className="py-2.5 pl-2 pr-3 text-right font-medium sm:px-4">Price</th>
              <th scope="col" className="hidden w-40 px-4 py-2.5 text-right font-medium sm:table-cell">
                Change
              </th>
              <th scope="col" className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Volume</th>
              <th scope="col" className="hidden px-4 py-2.5 text-right font-medium md:table-cell">Mkt cap</th>
            </tr>
          </thead>
          <tbody>
            {movers.map((mover, index) => (
              <tr
                key={mover.symbol}
                className="group border-b border-hairline transition-colors last:border-b-0 hover:bg-tint-strong"
              >
                <td className="tnum hidden py-2.5 pl-4 pr-0 text-center text-xs text-gray-500 sm:table-cell">
                  {index + 1}
                </td>
                <td className="py-2.5 pl-3 pr-2 sm:px-3">
                  <Link href={`/stocks/${mover.symbol}`} className="flex min-w-0 items-center gap-2.5">
                    <SymbolLogo symbol={mover.symbol} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
                        {displaySymbol(mover.symbol)}
                      </span>
                      <span className="block max-w-[9rem] truncate text-[11px] leading-tight text-gray-500 sm:max-w-[15rem]">
                        {mover.name}
                      </span>
                    </span>
                  </Link>
                </td>
                {/* Below sm the change stacks under the price in this one
                    cell. Two right-aligned columns plus a symbol simply do not
                    fit a 375px phone, and this is the shape every mobile
                    broker app converges on for the same reason. */}
                <td className="whitespace-nowrap py-2.5 pl-2 pr-3 text-right sm:px-4">
                  <span className="tnum block font-medium text-gray-100">
                    {money(mover.price)}
                  </span>
                  <span
                    className={`tnum mt-0.5 block text-xs font-semibold sm:hidden ${
                      mover.changePercent >= 0 ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    {mover.changePercent >= 0 ? "+" : ""}
                    {mover.changePercent.toFixed(2)}%
                  </span>
                </td>
                <td className="hidden px-4 py-2.5 sm:table-cell">
                  <ChangeCell percent={mover.changePercent} max={maxAbsChange} />
                </td>
                <td className="tnum hidden px-4 py-2.5 text-right text-gray-400 sm:table-cell">
                  {compact(mover.volume)}
                </td>
                <td className="tnum hidden px-4 py-2.5 text-right text-gray-400 md:table-cell">
                  {compact(mover.marketCap)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const MoversTableSkeleton = () => (
  <div className="panel divide-y divide-hairline">
    {Array.from({ length: 8 }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 px-4 py-3">
        <Skeleton className="h-7 w-7 rounded-md" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-2.5 w-32" />
        </div>
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
      </div>
    ))}
  </div>
);

export default MoversTable;
