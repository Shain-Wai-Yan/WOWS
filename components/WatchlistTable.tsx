"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  TrendingDown,
  Star,
  ArrowUpDown,
  LineChart,
  Pencil,
  Search,
  LayoutGrid,
  List as ListIcon,
  X,
  Target,
  StickyNote,
  Plus,
} from "lucide-react";
import WatchlistDetailsDialog from "@/components/watchlist/WatchlistDetailsDialog";
import AddSymbolModal from "@/components/watchlist/AddSymbolModal";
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

type SortKey = "symbol" | "change" | "marketCap" | "price";
type ViewMode = "list" | "grid";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "symbol", label: "Symbol (A-Z)" },
  { key: "change", label: "% Change" },
  { key: "marketCap", label: "Market Cap" },
  { key: "price", label: "Price" },
];

// Parse the "$1.23B" market-cap string back into a number for sorting.
function parseMarketCap(value?: string): number {
  if (!value || value === "N/A") return -1;
  const num = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  if (Number.isNaN(num)) return -1;
  const suffix = value.trim().toUpperCase().slice(-1);
  const multiplier = suffix === "T" ? 1e12 : suffix === "B" ? 1e9 : suffix === "M" ? 1e6 : suffix === "K" ? 1e3 : 1;
  return num * multiplier;
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="panel overflow-hidden border border-hairline bg-surface-1">
      <div className="flex flex-col items-center justify-center px-4 py-12 text-center sm:py-16">
        <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-surface-2">
          <Star className="h-6 w-6 text-accent-ink" />
        </div>
        <h3 className="mb-1 text-base font-bold text-gray-100 sm:text-lg">
          No assets in your watchlist
        </h3>
        <p className="max-w-xs text-xs text-zinc-400">
          Search for a stock or crypto asset to start tracking it here in real time.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-yellow-500 px-4 text-xs font-bold text-ink transition-colors hover:bg-yellow-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Add your first asset
        </button>
      </div>
    </div>
  );
}

function WatchlistTable({ watchlist }: WatchlistTableProps) {
  const { ready: watchlistReady, isWatched } = useWatchlist();
  const { openTicket } = usePaperTrading();
  const router = useRouter();

  const [sortKey, setSortKey] = useState<SortKey>("symbol");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedList, setSelectedList] = useState<string>("all");
  const [editing, setEditing] = useState<StockWithData | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Only show rows that are still in the watchlist (reactive to optimistic removals).
  const visible = useMemo(
    () => watchlistReady ? watchlist.filter((stock) => isWatched(stock.symbol)) : watchlist,
    [watchlist, watchlistReady, isWatched]
  );

  // Unique list names extracted from visible items
  const allListNames = useMemo(() => {
    const names = new Set<string>();
    for (const item of visible) {
      if (item.listName) names.add(item.listName);
    }
    return Array.from(names);
  }, [visible]);

  // Filter by search query & selected list
  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return visible.filter((stock) => {
      const matchesSearch =
        !query ||
        stock.symbol.toLowerCase().includes(query) ||
        stock.company.toLowerCase().includes(query) ||
        (stock.note && stock.note.toLowerCase().includes(query));

      const matchesList =
        selectedList === "all" || (stock.listName || "Default") === selectedList;

      return matchesSearch && matchesList;
    });
  }, [visible, searchQuery, selectedList]);

  // Sort rows
  const sorted = useMemo(() => {
    const rows = [...filtered];
    rows.sort((a, b) => {
      switch (sortKey) {
        case "change":
          return (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity);
        case "marketCap":
          return parseMarketCap(b.marketCap) - parseMarketCap(a.marketCap);
        case "price":
          return (b.currentPrice ?? 0) - (a.currentPrice ?? 0);
        case "symbol":
        default:
          return a.symbol.localeCompare(b.symbol);
      }
    });
    return rows;
  }, [filtered, sortKey]);

  // Live tick subscription
  const live = useLiveWatchlistPrices(sorted);

  // Group by list when viewing all lists
  const groups = useMemo(() => groupByList(sorted), [sorted]);
  const showGroupHeadings = selectedList === "all" && groups.length > 1;
  const listNamesForDialog = useMemo(
    () => ["Default", ...allListNames.filter((name) => name !== "Default")],
    [allListNames],
  );

  // A refreshed server response can remove a list while this client component
  // stays mounted. Avoid trapping the user on an invalid, empty filter.
  React.useEffect(() => {
    if (selectedList !== "all" && selectedList !== "Default" && !allListNames.includes(selectedList)) {
      setSelectedList("all");
    }
  }, [allListNames, selectedList]);

  if (visible.length === 0) {
    return (
      <>
        <EmptyState onAdd={() => setIsAddModalOpen(true)} />
        <AddSymbolModal open={isAddModalOpen} onOpenChange={setIsAddModalOpen} />
      </>
    );
  }

  return (
    <div className="space-y-3">
      {/* Sleek Toolbar */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-hairline bg-surface-1 p-2.5 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Search filter */}
          <div className="relative min-w-[160px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ticker or name..."
              className="h-8 w-full rounded-lg border border-hairline bg-surface-2 pl-8 pr-7 text-xs text-gray-100 outline-none placeholder:text-zinc-500 focus:border-hairline-strong transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-yellow-500 px-3 text-xs font-bold text-ink transition-colors hover:bg-yellow-400 sm:min-h-9"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add symbol</span>
            </button>
            {/* Sort selector */}
            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="hidden h-3 w-3 text-zinc-500 sm:block" />
              <select
                aria-label="Sort watchlist"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="h-8 cursor-pointer rounded-lg border border-hairline bg-surface-2 px-2 text-xs text-zinc-300 outline-none focus:border-hairline-strong transition-colors"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center rounded-lg border border-hairline bg-surface-2 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                title="Compact list view"
                className={`flex h-7 w-7 items-center justify-center rounded-md text-xs transition-colors ${
                  viewMode === "list"
                    ? "bg-surface-1 text-gray-100 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <ListIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                title="Compact grid view"
                className={`flex h-7 w-7 items-center justify-center rounded-md text-xs transition-colors ${
                  viewMode === "grid"
                    ? "bg-surface-1 text-gray-100 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* List filter pills (if user has custom lists) */}
        {allListNames.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5 pb-0.5 text-xs scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedList("all")}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                selectedList === "all"
                  ? "bg-yellow-500/15 text-accent-ink font-semibold border border-yellow-500/30"
                  : "bg-surface-2 text-zinc-400 hover:text-zinc-200 border border-hairline"
              }`}
            >
              All Assets ({visible.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedList("Default")}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                selectedList === "Default"
                  ? "bg-yellow-500/15 text-accent-ink font-semibold border border-yellow-500/30"
                  : "bg-surface-2 text-zinc-400 hover:text-zinc-200 border border-hairline"
              }`}
            >
              Default
            </button>
            {allListNames.filter((name) => name !== "Default").map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedList(name)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedList === name
                    ? "bg-yellow-500/15 text-accent-ink font-semibold border border-yellow-500/30"
                    : "bg-surface-2 text-zinc-400 hover:text-zinc-200 border border-hairline"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* No matching results state */}
      {sorted.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface-1 p-8 text-center">
          <p className="text-xs text-zinc-400">No assets match &ldquo;{searchQuery}&rdquo;</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedList("all");
            }}
            className="mt-2 text-xs font-semibold text-accent-ink hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : viewMode === "list" ? (
        /* Compact List View */
        <div className="space-y-4">
          {groups.map(([listName, rows]) => {
            if (rows.length === 0) return null;
            return (
              <section key={listName} className="space-y-1.5">
                {showGroupHeadings && (
                  <div className="flex items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <span>{listName}</span>
                    <span className="rounded bg-surface-2 px-1.5 py-0.2 text-[10px] text-zinc-400">
                      {rows.length}
                    </span>
                  </div>
                )}

                <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-xs divide-y divide-hairline">
                  {rows.map((stock) => {
                    const liveState = live[stock.symbol];
                    const currentPrice = liveState?.currentPrice ?? stock.currentPrice;
                    const changePercent = liveState?.changePercent ?? stock.changePercent;
                    const priceFormatted = liveState
                      ? formatPrice(liveState.currentPrice, stock.quoteCurrency)
                      : stock.priceFormatted;
                    const changeFormatted = liveState
                      ? formatChange(liveState.changePercent)
                      : stock.changeFormatted;

                    const isPositive = changePercent != null && changePercent > 0;
                    const isNegative = changePercent != null && changePercent < 0;
                    const progress = targetProgress(currentPrice, stock.targetPrice);
                    const flashClass =
                      liveState?.flash === "up"
                        ? "watchlist-flash-up"
                        : liveState?.flash === "down"
                        ? "watchlist-flash-down"
                        : "";

                    return (
                      <div
                        key={stock.symbol}
                        className={`group transition-colors hover:bg-surface-2/60 ${flashClass}`}
                      >
                        <div className="flex items-center justify-between gap-2.5 px-3 py-2 sm:gap-4 sm:px-4 sm:py-2.5">
                          {/* Symbol & Company */}
                          <Link
                            href={`/stocks/${stock.symbol}`}
                            prefetch={false}
                            className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3"
                          >
                            <SymbolLogo symbol={stock.symbol} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold tracking-tight text-gray-100 group-hover:text-accent-ink transition-colors sm:text-sm">
                                  {displaySymbol(stock.symbol)}
                                </span>
                                {stock.targetPrice != null && (
                                  <span className="hidden items-center gap-1 rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[9px] text-zinc-400 xs:inline-flex">
                                    <Target className="h-2.5 w-2.5 text-zinc-500" />
                                    ${stock.targetPrice.toFixed(2)}
                                    {progress && progress.direction !== "at" && (
                                      <span
                                        className={
                                          progress.direction === "above"
                                            ? "text-emerald-400"
                                            : "text-rose-400"
                                        }
                                      >
                                        {progress.percent > 0 ? "+" : ""}
                                        {progress.percent.toFixed(1)}%
                                      </span>
                                    )}
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11px] text-zinc-400">
                                {stock.company}
                              </div>
                            </div>
                          </Link>

                          {/* Market Cap (md+) */}
                          <div className="hidden w-20 shrink-0 text-right md:block">
                            <span className="font-mono text-xs text-zinc-400">
                              {stock.marketCap || "—"}
                            </span>
                          </div>

                          {/* Price & Change */}
                          <Link
                            href={`/stocks/${stock.symbol}`}
                            prefetch={false}
                            className="flex shrink-0 items-center gap-2 text-right sm:gap-3"
                          >
                            <div className="font-mono text-xs font-semibold text-gray-100 sm:text-sm">
                              {priceFormatted}
                            </div>
                            <div
                              className={`inline-flex min-w-[62px] items-center justify-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none sm:text-xs sm:py-1 ${
                                isPositive
                                  ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                  : isNegative
                                  ? "border border-rose-500/20 bg-rose-500/10 text-rose-400"
                                  : "border border-hairline bg-surface-3 text-zinc-400"
                              }`}
                            >
                              {isPositive && <TrendingUp className="h-2.5 w-2.5 shrink-0" />}
                              {isNegative && <TrendingDown className="h-2.5 w-2.5 shrink-0" />}
                              <span>{changeFormatted}</span>
                            </div>
                          </Link>

                          {/* Micro Actions */}
                          <div
                            className="flex shrink-0 items-center gap-1"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setEditing(stock)}
                              title={
                                stock.note || stock.targetPrice != null
                                  ? `Target: $${stock.targetPrice ?? "none"} · Note: ${stock.note ?? "none"}`
                                  : `Edit ${stock.symbol} target and notes`
                              }
                              aria-label={`Edit ${stock.symbol} target and notes`}
                            className={`tap-target flex h-7 w-7 items-center justify-center rounded-lg border transition-colors sm:h-7.5 sm:w-7.5 ${
                                stock.note || stock.targetPrice != null
                                  ? "border-yellow-500/30 bg-yellow-500/10 text-accent-ink"
                                  : "border-hairline bg-surface-2 text-zinc-400 hover:border-hairline-strong hover:text-gray-200"
                              }`}
                            >
                              {stock.note ? (
                                <StickyNote className="h-3 w-3" />
                              ) : (
                                <Pencil className="h-3 w-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openTicket(stock.symbol)}
                              title={`Paper trade ${stock.symbol}`}
                              aria-label={`Paper trade ${stock.symbol}`}
                              className="tap-target flex h-7 w-7 items-center justify-center rounded-lg border border-yellow-500/25 bg-yellow-500/10 text-accent-ink transition-colors hover:bg-yellow-500/20 sm:h-7.5 sm:w-7.5"
                            >
                              <LineChart className="h-3 w-3" />
                            </button>
                            <WatchlistButton
                              symbol={stock.symbol}
                              company={stock.company}
                              type="remove"
                            />
                          </div>
                        </div>

                        {/* Note preview if present */}
                        {stock.note && (
                          <div className="border-t border-hairline/60 bg-surface-2/30 px-3 py-1 text-[10px] text-zinc-400 sm:px-4">
                            <span className="font-semibold text-zinc-500">Note: </span>
                            {stock.note}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Compact Grid / Small Box View */
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sorted.map((stock) => {
            const liveState = live[stock.symbol];
            const currentPrice = liveState?.currentPrice ?? stock.currentPrice;
            const changePercent = liveState?.changePercent ?? stock.changePercent;
            const priceFormatted = liveState
              ? formatPrice(liveState.currentPrice, stock.quoteCurrency)
              : stock.priceFormatted;
            const changeFormatted = liveState
              ? formatChange(liveState.changePercent)
              : stock.changeFormatted;

            const isPositive = changePercent != null && changePercent > 0;
            const isNegative = changePercent != null && changePercent < 0;
            const progress = targetProgress(currentPrice, stock.targetPrice);
            const flashClass =
              liveState?.flash === "up"
                ? "watchlist-flash-up"
                : liveState?.flash === "down"
                ? "watchlist-flash-down"
                : "";

            return (
              <div
                key={stock.symbol}
                className={`group relative flex flex-col justify-between rounded-xl border border-hairline bg-surface-1 p-3 transition-all hover:border-hairline-strong hover:bg-surface-2/40 hover:shadow-xs ${flashClass}`}
              >
                <div>
                  {/* Top Bar: Logo, Symbol, Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/stocks/${stock.symbol}`}
                      prefetch={false}
                      className="flex min-w-0 items-center gap-2"
                    >
                      <SymbolLogo symbol={stock.symbol} size="sm" />
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-gray-100 group-hover:text-accent-ink transition-colors">
                          {displaySymbol(stock.symbol)}
                        </div>
                        <div className="truncate text-[10px] text-zinc-400">
                          {stock.company}
                        </div>
                      </div>
                    </Link>

                    {/* Micro Actions */}
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setEditing(stock)}
                        title={`Edit ${stock.symbol} target and notes`}
                        aria-label={`Edit ${stock.symbol} target and notes`}
                        className={`tap-target flex h-6.5 w-6.5 items-center justify-center rounded-md border transition-colors ${
                          stock.note || stock.targetPrice != null
                            ? "border-yellow-500/30 bg-yellow-500/10 text-accent-ink"
                            : "border-hairline bg-surface-2 text-zinc-400 hover:text-gray-200"
                        }`}
                      >
                        {stock.note ? (
                          <StickyNote className="h-2.5 w-2.5" />
                        ) : (
                          <Pencil className="h-2.5 w-2.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openTicket(stock.symbol)}
                        title={`Paper trade ${stock.symbol}`}
                        aria-label={`Paper trade ${stock.symbol}`}
                        className="tap-target flex h-6.5 w-6.5 items-center justify-center rounded-md border border-yellow-500/25 bg-yellow-500/10 text-accent-ink transition-colors hover:bg-yellow-500/20"
                      >
                        <LineChart className="h-2.5 w-2.5" />
                      </button>
                      <WatchlistButton
                        symbol={stock.symbol}
                        company={stock.company}
                        type="remove"
                      />
                    </div>
                  </div>

                  {/* Middle: Price & % Change */}
                  <Link
                    href={`/stocks/${stock.symbol}`}
                    prefetch={false}
                    className="mt-3 flex items-baseline justify-between gap-2"
                  >
                    <span className="font-mono text-sm font-bold text-gray-100">
                      {priceFormatted}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none ${
                        isPositive
                          ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                          : isNegative
                          ? "border border-rose-500/20 bg-rose-500/10 text-rose-400"
                          : "border border-hairline bg-surface-3 text-zinc-400"
                      }`}
                    >
                      {isPositive && <TrendingUp className="h-2.5 w-2.5" />}
                      {isNegative && <TrendingDown className="h-2.5 w-2.5" />}
                      <span>{changeFormatted}</span>
                    </span>
                  </Link>
                </div>

                {/* Bottom Row: Market cap, Target or Note */}
                <div className="mt-2.5 pt-2 border-t border-hairline flex flex-wrap items-center justify-between gap-1 text-[10px] text-zinc-400">
                  <span className="font-mono">{stock.marketCap || "Cap: N/A"}</span>
                  {stock.targetPrice != null ? (
                    <span className="font-mono text-[9px] text-zinc-400">
                      Tgt: ${stock.targetPrice.toFixed(2)}{" "}
                      {progress && progress.direction !== "at" && (
                        <span
                          className={
                            progress.direction === "above"
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }
                        >
                          {progress.percent > 0 ? "+" : ""}
                          {progress.percent.toFixed(0)}%
                        </span>
                      )}
                    </span>
                  ) : stock.note ? (
                    <span className="truncate max-w-[100px] text-[9px] text-zinc-400 italic">
                      {stock.note}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details & Target Dialog */}
      <WatchlistDetailsDialog
        stock={editing}
        lists={listNamesForDialog}
        open={editing !== null}
        onOpenChange={(next) => {
          if (!next) setEditing(null);
        }}
        onSaved={() => router.refresh()}
      />
      <AddSymbolModal open={isAddModalOpen} onOpenChange={setIsAddModalOpen} />
    </div>
  );
}

export default WatchlistTable;
