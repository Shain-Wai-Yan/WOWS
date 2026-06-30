"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { TrendingUp, TrendingDown, Star, ArrowUpDown, LineChart } from "lucide-react";
import WatchlistButton from "@/components/WatchlistButton";
import type { StockWithData } from "@/types/watchlist.types";
import { useWatchlist } from "@/components/WatchlistProvider";
import { usePaperTrading } from "@/components/PaperTradingProvider";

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
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
      <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
      <div className="relative p-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
            <Star className="h-5 w-5 text-amber-500" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Watchlist</h2>
        </div>
        <p className="text-sm text-zinc-400 mb-8">Track your favorite stocks in real-time</p>

        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="relative mb-6">
            <div className="absolute inset-0 bg-amber-500/20 blur-3xl rounded-full" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-800/50 border border-zinc-700/50">
              <Star className="h-10 w-10 text-amber-500/60" />
            </div>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">No stocks in your watchlist</h3>
          <p className="text-sm text-zinc-400 max-w-sm">
            Start tracking stocks by clicking the star icon on any stock page or in search (⌘K)
          </p>
        </div>
      </div>
    </div>
  );
}

function WatchlistTable({ watchlist }: WatchlistTableProps) {
  const { isWatched } = useWatchlist();
  const { openTicket } = usePaperTrading();
  const [sortKey, setSortKey] = useState<SortKey>("symbol");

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

  if (sorted.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
      <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />

      <div className="relative p-6">
        <div className="flex items-center justify-between mb-6 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800/50 border border-zinc-700/50 shrink-0">
              <Star className="h-4 w-4 text-amber-500" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold tracking-tight text-white">Watchlist</h2>
              <p className="text-xs text-zinc-400">
                {sorted.length} {sorted.length === 1 ? "stock" : "stocks"} tracked
              </p>
            </div>
          </div>

          {/* Sort control */}
          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpDown className="h-3.5 w-3.5 text-zinc-500 hidden sm:block" />
            <select
              aria-label="Sort watchlist"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="rounded-lg bg-zinc-800/60 border border-zinc-700/50 text-xs sm:text-sm text-zinc-300 px-2.5 py-1.5 outline-none focus:border-amber-500/50 cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          {sorted.map((stock) => {
            const isPositive = stock.changePercent != null && stock.changePercent > 0;
            const isNegative = stock.changePercent != null && stock.changePercent < 0;

            return (
              <div key={stock.symbol} className="group relative">
                <Link href={`/stocks/${stock.symbol}`} className="block">
                  <div className="relative overflow-hidden rounded-lg bg-zinc-800/30 border border-zinc-700/50 backdrop-blur-sm transition-all duration-200 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-lg hover:shadow-zinc-900/50">
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                    <div className="relative p-3.5">
                      <div className="flex items-center justify-between">
                        {/* Left: Logo + Symbol & Company */}
                        <div className="flex items-center gap-2 sm:gap-3 w-[50%] sm:w-[35%] min-w-0 flex-shrink-0">
                          <div className="relative h-8 w-8 sm:h-10 sm:w-10 shrink-0 rounded-lg overflow-hidden bg-white flex items-center justify-center">
                            <img
                              src={`https://financialmodelingprep.com/image-stock/${stock.symbol}.png`}
                              alt={stock.symbol}
                              className="w-full h-full object-contain p-1"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-white text-sm sm:text-base tracking-tight group-hover:text-amber-500 transition-colors truncate">
                              {stock.symbol}
                            </div>
                            <div className="text-[10px] sm:text-xs text-zinc-500 truncate hidden xs:block">
                              {stock.company}
                            </div>
                          </div>
                        </div>

                        {/* Center: Price + Change Badge */}
                        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-3 w-[50%] sm:w-auto sm:flex-1 justify-end sm:justify-center pr-8 sm:pr-0">
                          <div className="text-base sm:text-lg font-bold text-white font-mono leading-none">
                            {stock.priceFormatted}
                          </div>

                          <div
                            className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md font-semibold text-[10px] sm:text-xs leading-none ${
                              isPositive
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                : isNegative
                                ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                : "bg-zinc-700/30 text-zinc-400 border border-zinc-600/30"
                            }`}
                          >
                            {isPositive && <TrendingUp className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
                            {isNegative && <TrendingDown className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
                            <span className="font-mono">{stock.changeFormatted}</span>
                          </div>
                        </div>

                        {/* Right: Market Cap (Hidden on Mobile). Fades out on hover so the
                            Trade + remove buttons take its place — no overlap. */}
                        <div className="hidden sm:block text-right pr-12 w-[25%] flex-shrink-0 transition-opacity duration-200 sm:group-hover:opacity-0 sm:group-hover:pointer-events-none">
                          <div className="text-xs text-zinc-500 mb-0.5">Market Cap</div>
                          <div className="text-sm font-mono font-semibold text-zinc-300">
                            {stock.marketCap}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>

                {/* Trade + Remove — an opaque floating toolbar so nothing shows
                    through behind it (visible on hover; always shown on touch). */}
                <div
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-700/60 p-1 shadow-lg shadow-black/40 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200 z-20"
                  onClick={(e) => e.preventDefault()}
                >
                  <button
                    onClick={() => openTicket(stock.symbol)}
                    title={`Paper trade ${stock.symbol}`}
                    aria-label={`Paper trade ${stock.symbol}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-400 transition-colors"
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
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default WatchlistTable;
