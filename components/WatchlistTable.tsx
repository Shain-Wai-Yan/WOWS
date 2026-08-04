"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TrendingUp, TrendingDown, Star, ArrowUpDown, LineChart, Pencil } from "lucide-react";
import WatchlistDetailsDialog from "@/components/watchlist/WatchlistDetailsDialog";
import { groupByList, targetProgress } from "@/lib/watchlist/format";
import { formatPrice, formatChange } from "@/lib/watchlist/live-price";
import WatchlistButton from "@/components/WatchlistButton";
import SymbolLogo from "@/components/SymbolLogo";
import { displaySymbol } from "@/lib/symbol-logo";
import type { StockWithData } from "@/types/watchlist.types";
import { useWatchlist } from "@/components/WatchlistProvider";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import useLiveWatchlistPrices from "@/hooks/useLiveWatchlistPrices";

type WatchlistTableProps = {
  watchlist: StockWithData[];
};

type SortKey = "symbol" | "change" | "marketCap";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "symbol", label: "Symbol" },
  { key: "change", label: "% Change" },
  { key: "marketCap", label: "Market Cap" },
];

// Parse the "$1.23B" market-cap string back into a number for sorting.
function parseMarketCap(value?: string): number {
  if (!value || value === "N/A") return -1;
  const num = parseFloat(value.replace(/[^0-9.]/g, ""));
  return Number.isNaN(num) ? -1 : num;
}

function EmptyState() {
  return (
    <div className="panel">
      {/* `grid-texture` replaces `bg-grid-white/[0.02]`, which was never a real
          utility in this project, so this overlay rendered nothing. */}
      <div className="grid-texture pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative p-6 sm:p-8">
        <div className="mb-1.5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-hairline bg-surface-2">
            <Star className="h-5 w-5 text-accent-ink" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-gray-100 sm:text-2xl">Watchlist</h2>
        </div>
        <p className="text-sm text-zinc-400">Track your favourite stocks in real time</p>

        <div className="flex flex-col items-center justify-center py-12 text-center sm:py-16">
          <div className="relative mb-6">
            <div className="absolute inset-0 rounded-full bg-yellow-500/20 blur-3xl" aria-hidden />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-hairline bg-surface-2">
              <Star className="h-10 w-10 text-accent-ink/60" />
            </div>
          </div>
          <h3 className="mb-2 text-lg font-semibold text-gray-100 sm:text-xl">No stocks in your watchlist</h3>
          <p className="max-w-sm text-sm text-zinc-400">
            Tap the star on any stock page, or search for a ticker to add your first one.
          </p>
        </div>
      </div>
    </div>
  );
}

function WatchlistTable({ watchlist }: WatchlistTableProps) {
  const { isWatched } = useWatchlist();
  const { openTicket } = usePaperTrading();
  const router = useRouter();
  const [sortKey, setSortKey] = useState<SortKey>("symbol");
  const [editing, setEditing] = useState<StockWithData | null>(null);

  // Only show rows that are still in the watchlist (reactive to optimistic removals).
  const visible = useMemo(
    () => watchlist.filter((stock) => isWatched(stock.symbol)),
    [watchlist, isWatched]
  );

  const sorted = useMemo(() => {
    const rows = [...visible];
    rows.sort((a, b) => {
      switch (sortKey) {
        case "change":
          return (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity);
        case "marketCap":
          return parseMarketCap(b.marketCap) - parseMarketCap(a.marketCap);
        case "symbol":
        default:
          return a.symbol.localeCompare(b.symbol);
      }
    });
    return rows;
  }, [visible, sortKey]);

  // Prices update when the page loads, per row (2026 — see
  // app/(root)/watchlist/page.tsx), plus live from here on: every visible
  // symbol subscribes to the same tick stream the charts use, and a row with
  // no live feed for its symbol just keeps showing what it loaded with.
  const live = useLiveWatchlistPrices(sorted);

  // Sorting happens before grouping, so the chosen order holds inside each
  // list rather than being reshuffled by it.
  const groups = useMemo(() => groupByList(sorted), [sorted]);
  // Headings only appear once there is more than one list. A watchlist nobody
  // has organised should look exactly as it did before this feature existed.
  const showGroupHeadings = groups.length > 1;
  const listNames = useMemo(() => groups.map(([name]) => name), [groups]);

  if (sorted.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="panel">
      <div className="grid-texture pointer-events-none absolute inset-0" aria-hidden />

      <div className="relative p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface-2">
              <Star className="h-4 w-4 text-accent-ink" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-gray-100 sm:text-xl">Watchlist</h2>
              <p className="text-xs text-zinc-400">
                {sorted.length} {sorted.length === 1 ? "stock" : "stocks"} tracked
              </p>
            </div>
          </div>

          {/* Sort control */}
          <div className="flex shrink-0 items-center gap-2">
            <ArrowUpDown className="hidden h-3.5 w-3.5 text-zinc-500 sm:block" />
            <select
              aria-label="Sort watchlist"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="cursor-pointer rounded-lg border border-hairline-strong bg-surface-2 px-2.5 py-2 text-xs text-zinc-300 outline-none focus:border-yellow-500/50 sm:text-sm"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {groups.map(([listName, rows]) => (
        <section key={listName} className={showGroupHeadings ? "mb-5 last:mb-0" : undefined}>
          {showGroupHeadings && (
            <h3 className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {listName}
              <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium normal-case text-zinc-400">
                {rows.length}
              </span>
            </h3>
          )}
        <ul className="space-y-2">
          {rows.map((stock) => {
            // A live tick overrides the row's server-rendered snapshot once one
            // arrives; until then (or for a symbol with no live feed at all)
            // the row shows exactly what it loaded with, unchanged.
            const liveState = live[stock.symbol];
            const currentPrice = liveState?.currentPrice ?? stock.currentPrice;
            const changePercent = liveState?.changePercent ?? stock.changePercent;
            const priceFormatted = liveState ? formatPrice(liveState.currentPrice) : stock.priceFormatted;
            const changeFormatted = liveState ? formatChange(liveState.changePercent) : stock.changeFormatted;

            const isPositive = changePercent != null && changePercent > 0;
            const isNegative = changePercent != null && changePercent < 0;
            const progress = targetProgress(currentPrice, stock.targetPrice);
            const flashClass = liveState?.flash === 'up'
              ? 'watchlist-flash-up'
              : liveState?.flash === 'down'
              ? 'watchlist-flash-down'
              : '';

            return (
              <li key={stock.symbol} className="group relative">
                <Link
                  href={`/stocks/${stock.symbol}`}
                  className={`block rounded-xl border border-hairline bg-surface-2 transition-colors hover:border-hairline-strong hover:bg-tint-strong ${flashClass}`}
                >
                  {/* Actions sit in the row's own flow rather than in a
                      floating overlay, so on touch (where they're always
                      visible) they no longer cover the price and market cap. */}
                  <div className="flex items-center gap-3 p-3 sm:gap-4 sm:p-3.5">

                    {/* Logo. Was a bare <img> against one CDN with no error
                        handling, so a symbol it didn't carry showed a broken
                        image — and any crypto pair showed one, since that CDN
                        spells them without the dash. `SymbolLogo` handles both. */}
                    <SymbolLogo symbol={stock.symbol} size="md" className="sm:h-10 sm:w-10" />

                    {/* Symbol + company */}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink sm:text-base">
                        {displaySymbol(stock.symbol)}
                      </div>
                      {/* Was `hidden xs:block` with no `xs` breakpoint defined,
                          so the company name never rendered at any width. */}
                      <div className="truncate text-[11px] text-zinc-500 sm:text-xs">
                        {stock.company}
                      </div>
                      {/* Target distance, on the line the company name owns —
                          it is the same kind of information (what this row is
                          about) and earns no row height of its own. */}
                      {progress && (
                        <div className="mt-0.5 truncate text-[10px] text-zinc-500 sm:text-[11px]">
                          <span className="text-zinc-600">Target</span>{" "}
                          <span className="font-mono text-zinc-400">${stock.targetPrice?.toFixed(2)}</span>
                          {progress.direction !== "at" && (
                            <span
                              className={`ml-1.5 font-mono ${
                                progress.direction === "above" ? "text-emerald-400/80" : "text-rose-400/80"
                              }`}
                            >
                              {progress.percent > 0 ? "+" : ""}
                              {progress.percent.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Price + change */}
                    <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                      <div className="font-mono text-sm font-bold leading-none text-gray-100 sm:text-base">
                        {priceFormatted}
                      </div>
                      <div
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none sm:px-2 sm:py-1 sm:text-xs ${
                          isPositive
                            ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                            : isNegative
                            ? "border-rose-500/20 bg-rose-500/10 text-rose-400"
                            : "border-hairline-strong bg-tint-strong text-zinc-400"
                        }`}
                      >
                        {isPositive && <TrendingUp className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
                        {isNegative && <TrendingDown className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
                        <span className="font-mono">{changeFormatted}</span>
                      </div>
                    </div>

                    {/* Market cap — a column of its own from md up, tucked
                        under the price on smaller screens rather than dropped. */}
                    <div className="hidden w-24 shrink-0 text-right md:block">
                      <div className="mb-0.5 text-xs text-zinc-500">Market Cap</div>
                      <div className="font-mono text-sm font-semibold text-zinc-300">
                        {stock.marketCap}
                      </div>
                    </div>

                    <div
                      className="flex shrink-0 items-center gap-1.5"
                      // Keeps taps on these buttons from following the row link.
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    >
                      <button
                        onClick={() => setEditing(stock)}
                        title={`Edit ${stock.symbol} target and notes`}
                        aria-label={`Edit ${stock.symbol} target and notes`}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                          stock.note || stock.targetPrice != null
                            ? "border-hairline-strong bg-surface-3 text-accent-ink"
                            : "border-hairline bg-surface-2 text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => openTicket(stock.symbol)}
                        title={`Paper trade ${stock.symbol}`}
                        aria-label={`Paper trade ${stock.symbol}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-yellow-500/30 bg-yellow-500/15 text-accent-ink transition-colors hover:bg-yellow-500/25"
                      >
                        <LineChart className="h-4 w-4" />
                      </button>
                      <WatchlistButton
                        symbol={stock.symbol}
                        company={stock.company}
                        type="remove"
                      />
                    </div>
                  </div>

                  {/* The note sits below the row's controls rather than inside
                      them, so a long one wraps into its own space instead of
                      squeezing the price column. */}
                  {stock.note && (
                    <p className="border-t border-hairline px-3 py-2 text-[11px] leading-relaxed text-zinc-500 sm:px-3.5">
                      {stock.note}
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
        </section>
        ))}
      </div>

      <WatchlistDetailsDialog
        stock={editing}
        lists={listNames}
        open={editing !== null}
        onOpenChange={(next) => { if (!next) setEditing(null); }}
        // The action revalidates `/watchlist`; this refreshes the server
        // component so the saved target and note are what re-render.
        onSaved={() => router.refresh()}
      />
    </div>
  );
}

export default WatchlistTable;
