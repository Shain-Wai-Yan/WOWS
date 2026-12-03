'use client';

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Activity } from "lucide-react";
import { usePolledJson } from "@/hooks/usePolledJson";
import { Skeleton } from "@/components/ui/skeleton";
import SymbolLogo from "@/components/SymbolLogo";
import { displaySymbol } from "@/lib/symbol-logo";
import { MOVERS_REFRESH_SECONDS, type Mover, type MoverCategory, type MoversSnapshot } from "@/lib/markets/screener";

/**
 * A movers table that server-renders its first paint and then keeps itself
 * fresh client-side.
 *
 * `usePolledJson` is reused rather than a bare `setInterval`: it already pauses
 * while the tab is hidden and catches up on focus, which matters because this
 * is backed by a free-tier upstream.
 */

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

const cleanExchange = (category: MoverCategory, ex: string | null) => {
  if (category === "crypto") return "CRYPTO";
  if (!ex) return null;
  const upper = ex.toUpperCase();
  if (upper.includes("NASDAQ")) return "NASDAQ";
  if (upper.includes("NYSE")) return "NYSE";
  if (upper.includes("AMEX") || upper.includes("AMERICAN")) return "AMEX";
  if (upper.includes("BATS")) return "BATS";
  if (upper.includes("ARCA")) return "ARCA";
  return ex.replace(/GS|GM|CM/g, "");
};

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
  const width = max > 0 ? Math.max((Math.abs(percent) / max) * 100, 4) : 0;

  return (
    <div className="relative flex items-center justify-end">
      {/* Debossed tactile channel with illuminated magnitude fill */}
      <div className="relative flex h-7 w-32 items-center justify-end overflow-hidden rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] px-2.5">
        <span
          aria-hidden
          className={`absolute inset-y-0 right-0 transition-all duration-300 ${
            up
              ? "bg-emerald-500/15 border-l border-emerald-500/30"
              : "bg-rose-500/15 border-l border-rose-500/30"
          }`}
          style={{ width: `${width}%` }}
        />
        <div className="relative z-10 flex items-center gap-1">
          <span
            className={`tnum whitespace-nowrap font-mono text-[12px] font-bold ${
              up ? "text-emerald-500 dark:text-emerald-400" : "text-rose-500 dark:text-rose-400"
            }`}
          >
            {up ? "+" : ""}
            {percent.toFixed(2)}%
          </span>
          {/* The arrow is redundant with the colour and the sign, so it is the
              first thing to go when width is scarce. */}
          {up ? (
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" aria-hidden />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" aria-hidden />
          )}
        </div>
      </div>
    </div>
  );
};

const MoversTable = ({
  category,
  initialSnapshot,
}: {
  category: MoverCategory;
  initialSnapshot: MoversSnapshot | null;
}) => {
  const { data, error, loading } = usePolledJson<MoversSnapshot>(
    `/api/markets/movers?category=${category}`,
    MOVERS_REFRESH_SECONDS * 1_000,
    true,
    initialSnapshot?.fetchedAt,
  );

  // Server-rendered rows hold the screen until the first poll lands, so there
  // is no empty flash on navigation between tabs.
  const snapshot = data ?? initialSnapshot;
  const movers = snapshot?.movers ?? [];
  const maxAbsChange = movers.reduce((max, m) => Math.max(max, Math.abs(m.changePercent)), 0);

  if (!snapshot && loading) {
    return <div role="status" aria-label="Loading market movers"><MoversTableSkeleton /></div>;
  }

  if (movers.length === 0) {
    return (
      <div className="neu-card border border-[var(--neu-rim)] rounded-2xl sm:rounded-3xl items-center px-6 py-16 text-center shadow-xl">
        <div className="neu-inset-sm mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--neu-rim-dark)] text-text-muted">
          <Activity className="h-6 w-6 text-accent-ink" />
        </div>
        <p className="max-w-sm mx-auto text-sm leading-relaxed text-text-muted">
          {error
            ? "Couldn't load movers just now — the market data provider may be rate limiting. It'll retry shortly."
            : "No movers to show right now. Markets may be closed."}
        </p>
      </div>
    );
  }

  return (
    <div className="neu-card border border-[var(--neu-rim)] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl">
      {snapshot && (
        <p className="px-4 py-2 text-xs text-text-muted">
          Updated <time dateTime={snapshot.fetchedAt}>{snapshot.fetchedAt.slice(0, 16).replace("T", " ")} UTC</time>
          {error && " · Refresh unavailable"}
        </p>
      )}
      {/* No `min-w` below sm. A fixed minimum pushed price and change — the
          only two columns anyone opens this page for — off the right edge of a
          phone behind a horizontal scroll. The wide columns are hidden at that
          size instead, so what remains fits. */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm sm:min-w-[38rem]">
          <thead>
            <tr className="border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] text-left text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              <th scope="col" className="hidden w-12 py-3 pl-5 pr-0 text-center font-semibold sm:table-cell">
                #
              </th>
              <th scope="col" className="py-3 pl-4 pr-2 font-semibold sm:px-4">Symbol</th>
              <th scope="col" className="py-3 pl-2 pr-4 text-right font-semibold sm:px-5">Price</th>
              <th scope="col" className="hidden w-44 px-5 py-3 text-right font-semibold sm:table-cell">
                Change
              </th>
              <th scope="col" className="hidden px-5 py-3 text-right font-semibold sm:table-cell">Volume</th>
              <th scope="col" className="hidden px-5 py-3 text-right font-semibold md:table-cell">Mkt cap</th>
            </tr>
          </thead>
          <tbody>
            {movers.map((mover, index) => (
              <tr
                key={mover.symbol}
                className="group border-b border-[var(--neu-rim-dark)]/40 transition-colors duration-150 last:border-b-0 hover:bg-[var(--neu-surface-raised)]/60 dark:hover:bg-[var(--neu-surface-raised)]/40"
              >
                <td className="tnum hidden py-3.5 pl-5 pr-0 text-center text-xs sm:table-cell">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-lg neu-inset-sm text-[11px] font-mono font-bold border transition-colors ${
                      index === 0
                        ? "border-amber-500/40 text-amber-500 bg-amber-500/10 shadow-[inset_1px_1px_3px_rgba(245,190,60,0.25)]"
                        : index === 1
                        ? "border-slate-400/40 text-slate-300 dark:text-slate-300 bg-slate-400/10"
                        : index === 2
                        ? "border-amber-700/40 text-amber-600 dark:text-amber-500 bg-amber-700/10"
                        : "border-[var(--neu-rim-dark)] text-text-muted"
                    }`}
                  >
                    {index + 1}
                  </span>
                </td>
                <td className="py-3.5 pl-4 pr-2 sm:px-4">
                  <Link href={`/stocks/${mover.symbol}`} prefetch={false} className="group/symbol flex min-w-0 items-center gap-3.5">
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim)] bg-gradient-to-br from-[var(--neu-surface-raised)] to-[var(--neu-surface)] p-1 shadow-[3px_3px_8px_var(--neu-shadow-dark),-3px_-3px_8px_var(--neu-shadow-light)] transition-all duration-200 group-hover/symbol:scale-105 group-hover/symbol:border-accent-ink/40 group-hover/symbol:shadow-[4px_4px_12px_var(--neu-shadow-dark),-4px_-4px_12px_var(--neu-shadow-light)]">
                      <SymbolLogo symbol={mover.symbol} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono font-bold tracking-tight text-text-primary text-[13px] sm:text-sm transition-colors group-hover/symbol:text-accent-ink">
                          {displaySymbol(mover.symbol)}
                        </span>
                        {cleanExchange(category, mover.exchange) && (
                          <span className="hidden sm:inline-flex items-center rounded-md neu-inset-sm px-1.5 py-0.5 text-[9px] font-mono font-semibold tracking-wider text-text-muted border border-[var(--neu-rim-dark)] uppercase">
                            {cleanExchange(category, mover.exchange)}
                          </span>
                        )}
                      </div>
                      <span className="block max-w-[9rem] truncate text-[11px] font-medium leading-tight text-text-muted sm:max-w-[16rem] group-hover/symbol:text-text-secondary transition-colors">
                        {mover.name}
                      </span>
                    </div>
                  </Link>
                </td>
                {/* Below sm the change stacks under the price in this one
                    cell. Two right-aligned columns plus a symbol simply do not
                    fit a 375px phone, and this is the shape every mobile
                    broker app converges on for the same reason. */}
                <td className="whitespace-nowrap py-3 pl-2 pr-4 text-right sm:px-5">
                  <span className="tnum block font-mono font-bold text-text-primary text-[13px] sm:text-sm">
                    {money(mover.price)}
                  </span>
                  <span
                    className={`tnum mt-0.5 block font-mono text-xs font-semibold sm:hidden ${
                      mover.changePercent >= 0 ? "text-emerald-500 dark:text-emerald-400" : "text-rose-500 dark:text-rose-400"
                    }`}
                  >
                    {mover.changePercent >= 0 ? "+" : ""}
                    {mover.changePercent.toFixed(2)}%
                  </span>
                </td>
                <td className="hidden px-5 py-3 sm:table-cell">
                  <ChangeCell percent={mover.changePercent} max={maxAbsChange} />
                </td>
                <td className="tnum hidden px-5 py-3 text-right font-mono text-xs sm:text-[13px] text-text-muted sm:table-cell">
                  {compact(mover.volume)}
                </td>
                <td className="tnum hidden px-5 py-3 text-right font-mono text-xs sm:text-[13px] text-text-muted md:table-cell">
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
  <div className="neu-card border border-[var(--neu-rim)] rounded-2xl sm:rounded-3xl overflow-hidden divide-y divide-[var(--neu-rim-dark)]/40 shadow-xl">
    {Array.from({ length: 8 }).map((_, i) => (
      <div key={i} className="flex items-center gap-3.5 px-5 py-3.5">
        <Skeleton className="h-6 w-6 rounded-lg neu-inset-sm" />
        <Skeleton className="h-10 w-10 rounded-xl neu-card-sm" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-2.5 w-32" />
        </div>
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-7 w-28 rounded-lg" />
      </div>
    ))}
  </div>
);

export default MoversTable;

