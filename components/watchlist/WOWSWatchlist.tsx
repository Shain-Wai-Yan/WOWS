"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  ArrowUpDown,
  LineChart,
  Pencil,
  StickyNote,
  X,
  Target,
  Bookmark,
  Bell,
  Newspaper,
  ExternalLink,
  Search,
  PanelRightClose,
  Maximize2,
  Minimize2,
  BriefcaseBusiness,
} from "lucide-react";
import WatchlistDetailsDialog from "@/components/watchlist/WatchlistDetailsDialog";
import AddSymbolModal from "@/components/watchlist/AddSymbolModal";
import { groupByList, targetProgress, classifyAsset, classifyPaperAsset } from "@/lib/watchlist/format";
import type { AssetType } from "@/types/watchlist.types";
import { derivePreviousClose, formatPrice, formatChange, quoteRange } from "@/lib/watchlist/live-price";
import WatchlistButton from "@/components/WatchlistButton";
import SymbolLogo from "@/components/SymbolLogo";
import EarningsBadge from "@/components/market/EarningsBadge";
import { displaySymbol } from "@/lib/symbol-logo";
import type { StockWithData } from "@/types/watchlist.types";
import { useWatchlist } from "@/components/WatchlistProvider";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import useLiveWatchlistPrices from "@/hooks/useLiveWatchlistPrices";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import AlertDialog from "@/components/alerts/AlertDialog";
import SchemaMark from "@/components/SchemaMark";
import { getMarketStatus, knownExchangeForSymbol, normalizeExchange } from "@/lib/exchange-metadata";
import { CRYPTO_VENUES, isCryptoVenue } from "@/lib/market-engine/types";
import QuoteProvenance from "@/components/market/QuoteProvenance";

const panelLoading = () => <div role="status" className="p-3 text-sm text-text-secondary">Loading panel…</div>;
const AIAnalyst = dynamic(() => import("@/components/AIAnalyst"), { ssr: false, loading: panelLoading });
const WorkstationNews = dynamic(() => import("@/components/watchlist/WorkstationNews"), { ssr: false, loading: panelLoading });

interface WOWSWatchlistProps {
  watchlist: StockWithData[];
  activeSymbol?: string;
  onSelectSymbol?: (symbol: string) => void;
  newsSymbols?: string[];
  onTogglePanel?: () => void;
  mobileFullBleed?: boolean;
  className?: string;
  hideDockStrip?: boolean;
  onOpenPortfolio?: () => void;
  onDetailsSaved?: () => void;
}

type SortKey = "default" | "symbol" | "change" | "price" | "marketCap";

// Parse the "$1.23B" market-cap string back into a number for sorting.
function parseMarketCap(value?: string): number {
  if (!value || value === "N/A") return -1;
  const num = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  if (Number.isNaN(num)) return -1;
  const suffix = value.trim().toUpperCase().slice(-1);
  const multiplier = suffix === "T" ? 1e12 : suffix === "B" ? 1e9 : suffix === "M" ? 1e6 : suffix === "K" ? 1e3 : 1;
  return num * multiplier;
}

export default function WOWSWatchlist({
  watchlist,
  activeSymbol: controlledActiveSymbol,
  onSelectSymbol,
  newsSymbols = [],
  onTogglePanel,
  mobileFullBleed = false,
  className = "",
  hideDockStrip = false,
  onOpenPortfolio,
  onDetailsSaved,
}: WOWSWatchlistProps) {
  const { ready: watchlistReady, isWatched } = useWatchlist();
  const { openTicket } = usePaperTrading();
  const router = useRouter();

  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [selectedList, setSelectedList] = useState<string>("all");
  const [editing, setEditing] = useState<StockWithData | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sessionTime, setSessionTime] = useState<Date>();

  useEffect(() => {
    const updateSessionTime = () => setSessionTime(new Date());
    updateSessionTime();
    const timer = window.setInterval(updateSessionTime, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [internalActiveSymbol, setInternalActiveSymbol] = useState<string>("");

  const [isAiAnalystOpen, setIsAiAnalystOpen] = useState(false);
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [isNewsOpen, setIsNewsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    handleFullscreenChange();
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    } else {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: "hide" } as FullscreenOptions).catch(() => {
          el.requestFullscreen?.().catch(() => {});
        });
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    }
  };

  const isWatchlistTabActive = !isAiAnalystOpen && !isAlertOpen && !isNewsOpen;

  // Only show rows that are still in the watchlist (reactive to optimistic removals).
  const visible = useMemo(
    () => watchlistReady ? watchlist.filter((stock) => isWatched(stock.symbol)) : watchlist,
    [watchlist, watchlistReady, isWatched]
  );

  // Active symbol resolution
  const activeSymbol = controlledActiveSymbol || internalActiveSymbol || visible[0]?.symbol || "";

  const handleSelectSymbol = (symbol: string) => {
    setInternalActiveSymbol(symbol);
    onSelectSymbol?.(symbol);
  };

  // Distinct list names
  const allListNames = useMemo(() => {
    const names = new Set<string>();
    for (const item of visible) {
      if (item.listName) names.add(item.listName);
    }
    return Array.from(names);
  }, [visible]);

  useEffect(() => {
    if (selectedList !== "all" && selectedList !== "Default" && !allListNames.includes(selectedList)) {
      setSelectedList("all");
    }
  }, [allListNames, selectedList]);

  // Filter by search & selected list
  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return visible.filter((stock) => {
      const matchesSearch =
        !query ||
        stock.symbol.toLowerCase().includes(query) ||
        stock.company.toLowerCase().includes(query);
      const matchesList =
        selectedList === "all" || (stock.listName || "Default") === selectedList;
      return matchesSearch && matchesList;
    });
  }, [visible, searchQuery, selectedList]);

  // Sorted items
  const sorted = useMemo(() => {
    const rows = [...filtered];
    if (sortKey === "default") return rows;
    rows.sort((a, b) => {
      switch (sortKey) {
        case "change":
          return (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity);
        case "price":
          return (b.currentPrice ?? 0) - (a.currentPrice ?? 0);
        case "marketCap":
          return parseMarketCap(b.marketCap) - parseMarketCap(a.marketCap);
        case "symbol":
        default:
          return a.symbol.localeCompare(b.symbol);
      }
    });
    return rows;
  }, [filtered, sortKey]);

  // Live prices
  const live = useLiveWatchlistPrices(sorted);

  // Categorize items into automatic TradingView sections: STOCKS, CRYPTO, FOREX, or custom lists
  const sections = useMemo(() => {
    if (selectedList !== "all") {
      return [{ id: selectedList, title: selectedList.toUpperCase(), rows: sorted }];
    }

    // If custom user lists exist (> 1), group by user lists
    const hasCustomLists = allListNames.length > 1;
    if (hasCustomLists) {
      const groups = groupByList(sorted);
      return groups.map(([name, rows]) => ({
        id: name,
        title: name.toUpperCase(),
        rows,
      }));
    }

    // Default automatic categorization
    const SECTION_META: Partial<Record<AssetType, { id: string; title: string }>> = {
      stock: { id: "stocks", title: "STOCKS" },
      etf: { id: "etfs", title: "ETFS" },
      crypto: { id: "crypto", title: "CRYPTO" },
      forex: { id: "forex", title: "FOREX" },
      future: { id: "futures", title: "FUTURES" },
      option: { id: "options", title: "OPTIONS" },
      index: { id: "indices", title: "INDICES" },
      fund: { id: "funds", title: "FUNDS" },
      commodity: { id: "commodities", title: "COMMODITIES" },
      unknown: { id: "other", title: "OTHER" },
    };

    // The order sections should appear in if multiple types exist
    const SECTION_ORDER: AssetType[] = [
      "stock", "etf", "fund", "index", "crypto", "forex", "commodity", "future", "option", "unknown"
    ];

    const grouped = new Map<AssetType, StockWithData[]>();

    for (const item of sorted) {
      const type = classifyAsset(item);
      const existing = grouped.get(type);
      if (existing) {
        existing.push(item);
      } else {
        grouped.set(type, [item]);
      }
    }

    const result = [];
    for (const type of SECTION_ORDER) {
      const rows = grouped.get(type);
      if (rows && rows.length > 0) {
        const meta = SECTION_META[type];
        if (meta) result.push({ ...meta, rows });
      }
    }

    if (result.length === 0) result.push({ id: "all", title: "WATCHLIST", rows: sorted });
    return result;
  }, [sorted, selectedList, allListNames]);

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Currently active stock details
  const activeStock = useMemo(() => {
    return visible.find((s) => s.symbol === activeSymbol) || visible[0] || null;
  }, [visible, activeSymbol]);

  const activeLive = activeStock ? live[activeStock.symbol] : null;
  const activePrice = activeLive?.currentPrice ?? activeStock?.currentPrice ?? 0;
  const activeChangePercent = activeLive?.changePercent ?? activeStock?.changePercent ?? 0;
  const previousClose = derivePreviousClose({ currentPrice: activePrice, changePercent: activeChangePercent });
  const activeChangeVal = previousClose == null ? null : activePrice - previousClose;
  const activeIsPositive = activeChangePercent > 0;
  const activeIsNegative = activeChangePercent < 0;
  const activeProgress = activeStock ? targetProgress(activePrice, activeStock.targetPrice) : null;
  const activeAssetType = activeStock ? classifyAsset(activeStock) : "stock";
  const isCryptoActive = activeAssetType === "crypto";
  const useVenueRange = isCryptoActive && activeLive != null;
  const range = useVenueRange
    ? quoteRange(activePrice, activeLive.range?.low, activeLive.range?.high)
    : quoteRange(activePrice, activeStock?.dayLow, activeStock?.dayHigh);

  const [exchangePrefix, listingSymbol] = activeStock?.symbol.includes(":")
    ? activeStock.symbol.split(":", 2)
    : ["", activeStock?.symbol];
  const venuePrefix = exchangePrefix.toLowerCase();
  const venue = activeLive?.venue ?? (isCryptoVenue(venuePrefix) ? venuePrefix : undefined);
  const normalizedExchange = normalizeExchange(activeStock?.exchange ?? exchangePrefix);
  const exchange = normalizedExchange === "DEFAULT" ? knownExchangeForSymbol(listingSymbol) : normalizedExchange;
  const exchangeDisplay = isCryptoActive ? (venue ? CRYPTO_VENUES[venue].name : "Crypto") : (exchange ?? "Exchange unknown");
  const session = exchange && sessionTime && !isCryptoActive ? getMarketStatus(exchange, sessionTime) : null;

  return (
    <div
      className={`relative flex h-full flex-row overflow-hidden bg-surface-1 shadow-none wows-watchlist-root select-none ${
        mobileFullBleed ? "rounded-none border-0" : "rounded-none border border-hairline"
      } ${className}`}
    >
      {/* Main Watchlist Container */}
      <div className="relative flex flex-1 flex-col min-w-0 h-full">
        {/* TradingView Watchlist Header */}
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-hairline px-3 bg-surface-1">
          {/* List Selector Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1.5 font-bold text-xs tracking-tight text-gray-100 hover:text-accent-ink transition-colors outline-none cursor-pointer"
              >
                <span>{selectedList === "all" ? "Watchlist" : selectedList}</span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 bg-surface-1 border-hairline">
              <DropdownMenuLabel className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">
                Watchlists
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => setSelectedList("all")}
                className={`text-xs cursor-pointer ${selectedList === "all" ? "font-bold text-accent-ink bg-surface-2" : ""}`}
              >
                All Watchlists ({visible.length})
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setSelectedList("Default")}
                className={`text-xs cursor-pointer ${selectedList === "Default" ? "font-bold text-accent-ink bg-surface-2" : ""}`}
              >
                Default
              </DropdownMenuItem>
              {allListNames.filter(name => name !== "Default").map((name) => (
                <DropdownMenuItem
                  key={name}
                  onClick={() => setSelectedList(name)}
                  className={`text-xs cursor-pointer ${selectedList === name ? "font-bold text-accent-ink bg-surface-2" : ""}`}
                >
                  {name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator className="bg-hairline" />
              <DropdownMenuItem
                onClick={() => setIsAddModalOpen(true)}
                className="text-xs cursor-pointer text-accent-ink font-medium"
              >
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                Add Symbol...
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Action buttons on header */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              title="Search watchlist"
              className={`tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-gray-100 hover:bg-surface-2 transition-colors ${
                searchOpen || searchQuery ? "text-accent-ink bg-surface-2" : ""
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              title="Add symbol"
              className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-gray-100 hover:bg-surface-2 transition-colors"
            >
              <Plus className="h-4 w-4" />
            </button>

            {/* Sort Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title="Sort options"
                  className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-gray-100 hover:bg-surface-2 transition-colors"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40 bg-surface-1 border-hairline">
                <DropdownMenuLabel className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">
                  Sort By
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => setSortKey("default")}
                  className={`text-xs cursor-pointer ${sortKey === "default" ? "font-bold text-accent-ink bg-surface-2" : ""}`}
                >
                  Default Order
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setSortKey("symbol")}
                  className={`text-xs cursor-pointer ${sortKey === "symbol" ? "font-bold text-accent-ink bg-surface-2" : ""}`}
                >
                  Symbol (A-Z)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setSortKey("change")}
                  className={`text-xs cursor-pointer ${sortKey === "change" ? "font-bold text-accent-ink bg-surface-2" : ""}`}
                >
                  % Change
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setSortKey("price")}
                  className={`text-xs cursor-pointer ${sortKey === "price" ? "font-bold text-accent-ink bg-surface-2" : ""}`}
                >
                  Last Price
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Quick Search bar if expanded */}
        {searchOpen && (
          <div className="flex items-center px-3 py-1.5 border-b border-hairline bg-surface-2/40">
            <Search className="h-3.5 w-3.5 text-zinc-500 mr-2 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setSearchQuery("");
                  setSearchOpen(false);
                }
              }}
              placeholder="Filter symbols..."
              autoFocus
              className="w-full bg-transparent text-xs text-gray-100 outline-none placeholder:text-zinc-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-zinc-500 hover:text-zinc-300"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Table Columns Header (Minimalist) */}
        <div className="grid grid-cols-[1fr_60px_50px_54px] items-center border-b border-hairline/30 bg-surface-2/20 px-2 py-1.5 text-[10px] font-medium text-zinc-500 uppercase tracking-widest">
          <div className="text-left">Symbol</div>
          <div className="text-right">Last</div>
          <div className="text-right">Chg</div>
          <div className="text-right">Chg%</div>
        </div>

        {/* Watchlist Table Rows */}
        <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-hairline/40 bg-surface-1 scrollbar-thin">
          {visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <p className="text-xs text-zinc-400 mb-3">Your watchlist is empty</p>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-yellow-500/15 border border-yellow-500/30 px-3 py-1.5 text-xs font-bold text-accent-ink hover:bg-yellow-500/25 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Symbol
              </button>
            </div>
          ) : sorted.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-400">
              No symbols matching &ldquo;{searchQuery}&rdquo;
            </div>
          ) : (
            sections.map((section) => {
              const isCollapsed = collapsedSections[section.id];
              return (
                <div key={section.id} className="relative">
                  {/* Collapsible Section Header */}
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleSection(section.id)}
                      className="flex w-full items-center justify-between bg-surface-2/30 px-3 py-1.5 text-[11px] font-semibold text-zinc-400 hover:bg-surface-2/60 transition-colors"
                    >
                      <div className="flex items-center gap-1 tracking-wider uppercase">
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                        )}
                        <span>{section.title}</span>
                      </div>
                      <span className="text-[9px] text-zinc-500">{section.rows.length}</span>
                    </button>
                  )}

                  {/* Section Rows */}
                  {!isCollapsed && (
                    <div className="divide-y divide-hairline/30">
                      {section.rows.map((stock) => {
                        const isSelected = stock.symbol === activeSymbol;
                        const liveState = live[stock.symbol];
                        const currentPrice = liveState?.currentPrice ?? stock.currentPrice ?? 0;
                        const changePercent = liveState?.changePercent ?? stock.changePercent ?? 0;
                        const priceFormatted = liveState
                          ? formatPrice(liveState.currentPrice, stock.quoteCurrency)
                          : stock.priceFormatted ?? "—";
                        const changeFormatted = liveState
                          ? formatChange(liveState.changePercent)
                          : stock.changeFormatted ?? "0.00%";

                        // Calculate net change numeric value
                        const netChange = currentPrice
                          ? ((changePercent / 100) * (currentPrice / (1 + changePercent / 100)))
                          : 0;
                        const netChangeFormatted =
                          netChange !== 0
                            ? `${netChange > 0 ? "+" : ""}${netChange.toFixed(2)}`
                            : "0.00";

                        const isPos = changePercent > 0;
                        const isNeg = changePercent < 0;
                        const flashClass =
                          liveState?.flash === "up"
                            ? "watchlist-flash-up"
                            : liveState?.flash === "down"
                            ? "watchlist-flash-down"
                            : "";

                        return (
                          <div
                            key={stock.symbol}
                            onClick={() => handleSelectSymbol(stock.symbol)}
                            className={`group relative grid grid-cols-[minmax(0,1fr)_60px_50px_54px] items-center px-2 py-2 cursor-pointer text-xs transition-colors [content-visibility:auto] [contain-intrinsic-size:36px] ${flashClass} ${
                              isSelected
                                ? "bg-blue-500/10 dark:bg-blue-500/15 border-l-2 border-blue-500 text-gray-100"
                                : "hover:bg-surface-2/60 text-gray-300"
                            }`}
                          >
                            {/* Symbol & Logo */}
                            <div className="flex min-w-0 items-center gap-2 pr-1">
                              <SymbolLogo symbol={stock.symbol} size="xs" />
                              <span className="font-sans text-xs font-bold tracking-tight truncate group-hover:text-accent-ink transition-colors">
                                {displaySymbol(stock.symbol)}
                                <EarningsBadge symbol={stock.symbol} className="ml-1" />
                              </span>
                              {stock.note && (
                                <span title={stock.note}>
                                  <StickyNote className="h-2.5 w-2.5 text-zinc-500 shrink-0" />
                                </span>
                              )}
                            </div>

                            {/* Last Price */}
                            <div className="text-right font-sans text-xs font-medium text-gray-100">
                              {priceFormatted.replace("$", "")}
                            </div>

                            {/* Net Change */}
                            <div
                              className={`text-right font-sans text-xs font-medium ${
                                isPos ? "text-emerald-500 dark:text-emerald-400" : isNeg ? "text-rose-500 dark:text-rose-400" : "text-zinc-400"
                              }`}
                            >
                              {netChangeFormatted}
                            </div>

                            {/* % Change */}
                            <div
                              className={`text-right font-sans text-xs font-semibold ${
                                isPos ? "text-emerald-500 dark:text-emerald-400" : isNeg ? "text-rose-500 dark:text-rose-400" : "text-zinc-400"
                              }`}
                            >
                              {changeFormatted}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Detail / Mini Overview Pane (TradingView style) */}
        {activeStock && (
          <div className="shrink-0 border-t border-hairline bg-surface-1 p-2.5 space-y-2">
            {/* Header info */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <SymbolLogo symbol={activeStock.symbol} size={24} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-sans text-sm font-bold text-gray-100">
                      {displaySymbol(activeStock.symbol)}
                    </span>
                    <span className="text-xs text-zinc-500 truncate">
                      {activeStock.company}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate">
                    {exchangeDisplay}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditing(activeStock)}
                  title="Edit target price & note"
                  className={`tap-target flex h-6.5 w-6.5 items-center justify-center rounded-none border text-xs transition-colors ${
                    activeStock.note || activeStock.targetPrice != null
                      ? "border-yellow-500/40 bg-yellow-500/15 text-accent-ink"
                      : "border-hairline bg-surface-2 text-zinc-400 hover:text-gray-100"
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => openTicket(activeStock.symbol, classifyPaperAsset(activeStock))}
                  title="Open paper trade ticket"
                  className="tap-target flex h-6.5 w-6.5 items-center justify-center rounded-none border border-yellow-500/30 bg-yellow-500/15 text-accent-ink hover:bg-yellow-500/25 transition-colors"
                >
                  <LineChart className="h-3 w-3" />
                </button>
                <Link
                  href={`/stocks/${activeStock.symbol}`}
                  prefetch={false}
                  title="Open stock details page"
                  className="tap-target flex h-6.5 w-6.5 items-center justify-center rounded-none border border-hairline bg-surface-2 text-zinc-400 hover:text-gray-100 transition-colors"
                >
                  <ExternalLink className="h-3 w-3" />
                </Link>
                <WatchlistButton symbol={activeStock.symbol} company={activeStock.company} type="remove" />
              </div>
            </div>

            {/* Main Price */}
            <div className="flex items-baseline gap-2 pt-0.5">
              <span className="font-sans text-xl font-bold tracking-tight text-gray-100">
                {activePrice > 0 ? activePrice.toFixed(2) : "—"}
                {activeStock.quoteCurrency && <span className="ml-1 text-xs text-text-secondary">{activeStock.quoteCurrency}</span>}
              </span>
              {activeChangeVal !== null && <span
                className={`font-sans text-xs font-semibold ${
                  activeIsPositive ? "text-emerald-500" : activeIsNegative ? "text-rose-500" : "text-zinc-400"
                }`}
              >
                {activeIsPositive ? "+" : ""}
                {activeChangeVal.toFixed(2)} ({activeIsPositive ? "+" : ""}
                {activeChangePercent.toFixed(2)}%)
              </span>}
            </div>

            {/* Market status & Target if set */}
            <div className="flex items-center justify-between text-[10px] text-zinc-500">
              <div className="flex items-center gap-1.5">
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${session?.isOpen ? "bg-emerald-500" : "bg-current"}`} />
                <span>{isCryptoActive ? "24/7 session" : session?.label ?? "Session unknown"}</span>
              </div>
              {activeStock.targetPrice != null && (
                <div className="flex items-center gap-1 font-sans">
                  <Target className="h-3 w-3 text-zinc-500" />
                  <span>Target {formatPrice(activeStock.targetPrice, activeStock.quoteCurrency)}</span>
                  {activeProgress && (
                    <span
                      className={
                        activeProgress.direction === "above"
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      ({activeProgress.percent > 0 ? "+" : ""}{activeProgress.percent.toFixed(1)}%)
                    </span>
                  )}
                </div>
              )}
            </div>

            <QuoteProvenance
              available={activePrice > 0}
              source={activeLive?.venue ? CRYPTO_VENUES[activeLive.venue].name : activeLive ? "Market data stream" : undefined}
              asOf={activeLive?.asOf ?? activeStock.quoteTimestamp}
            />

            {range ? (
              <div className="space-y-1 pt-1">
                <div aria-hidden className="relative mx-1 h-1.5 rounded-full bg-surface-3">
                  {range.position !== null && <div
                    className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-ink ring-2 ring-surface-1"
                    style={{ left: `${range.position}%` }}
                  />}
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] text-text-secondary">
                  <span className="tabular-nums">{range.low.toFixed(2)}</span>
                  <span>{useVenueRange ? "24h range" : isCryptoActive ? "Reported range" : "Session range"}</span>
                  <span className="tabular-nums">{range.high.toFixed(2)}</span>
                </div>
              </div>
            ) : <p className="text-[10px] text-text-secondary">Price range unavailable</p>}
          </div>
        )}

        {/* Inline Schema overlay */}
        {isAiAnalystOpen && (
          <div className="absolute inset-0 z-30 flex flex-col bg-surface-1 overflow-hidden">
            <AIAnalyst chatOnly={true} onClose={() => setIsAiAnalystOpen(false)} />
          </div>
        )}

        {/* Inline Alert Overlay */}
        {isAlertOpen && activeStock && (
          <div className="absolute inset-0 z-30 flex flex-col bg-surface-1 overflow-hidden">
            <AlertDialog
              inline={true}
              open={isAlertOpen}
              onOpenChange={setIsAlertOpen}
              symbol={activeStock.symbol}
              company={activeStock.company}
              // TODO: AlertDialog currently acts as an adapter that only supports "stock" and "crypto".
              // Once it supports full AssetType, this should just pass activeAssetType directly.
              assetType={activeAssetType === "crypto" ? "crypto" : "stock"}
            />
          </div>
        )}

        {/* Inline symbol-scoped news overlay. */}
        {isNewsOpen && (
          <WorkstationNews
            symbols={newsSymbols}
            onClose={() => setIsNewsOpen(false)}
            className="absolute inset-0 z-30"
          />
        )}
      </div>

      {/* Far Right TradingView Vertical Icon Dock Strip.
          Keep this visible on phones too: the watchlist remains the primary
          surface while the dock gives mobile users the same quick actions as
          desktop. The extra pixel at small widths leaves room for 44px touch
          targets without stealing meaningful space from the symbol column. */}
      <div
        aria-label="Watchlist tools"
        className={`${
          hideDockStrip ? "hidden" : mobileFullBleed ? "hidden lg:flex" : "flex"
        } w-11 shrink-0 flex-col items-center justify-between border-l border-hairline bg-surface-2/40 py-2 sm:w-10 rounded-none`}
      >
        <div className="flex flex-col items-center gap-2">
          {/* Fullscreen-only station control. Keeping it in the dock avoids
              covering the chart's Exit control in the header. */}
          {onTogglePanel && (
            <button
              type="button"
              onClick={onTogglePanel}
              title="Hide watchlist tools"
              aria-label="Hide watchlist tools"
              className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-500 hover:bg-surface-2 hover:text-accent-ink transition-colors"
            >
              <PanelRightClose className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Watchlist Icon (Active when neither AI, alerts, nor news are open) */}
          <button
            type="button"
            onClick={() => {
              setIsAiAnalystOpen(false);
              setIsAlertOpen(false);
              setIsNewsOpen(false);
            }}
            title="Watchlist"
            className={`tap-target flex h-7 w-7 items-center justify-center rounded-none transition-colors ${
              isWatchlistTabActive
                ? "text-accent-ink bg-surface-1 shadow-xs border border-hairline"
                : "text-zinc-500 hover:text-gray-200 hover:bg-surface-2"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isWatchlistTabActive ? "fill-accent-ink" : ""}`} />
          </button>

          {onOpenPortfolio && (
            <button
              type="button"
              onClick={onOpenPortfolio}
              title="Portfolio"
              aria-label="Open portfolio overview and holdings"
              className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-500 transition-colors hover:bg-surface-2 hover:text-blue-400"
            >
              <BriefcaseBusiness className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Alerts */}
          <button
            type="button"
            onClick={() => {
              setIsAlertOpen(!isAlertOpen);
              setIsAiAnalystOpen(false);
              setIsNewsOpen(false);
            }}
            title="Alerts"
            className={`tap-target flex h-7 w-7 items-center justify-center rounded-none transition-colors ${
              isAlertOpen
                ? "text-accent-ink bg-surface-1 shadow-xs border border-hairline"
                : "text-zinc-500 hover:text-gray-200 hover:bg-surface-2"
            }`}
          >
            <Bell className={`h-3.5 w-3.5 ${isAlertOpen ? "fill-accent-ink" : ""}`} />
          </button>

          {/* News */}
          <button
            type="button"
            onClick={() => {
              setIsNewsOpen((open) => !open);
              setIsAiAnalystOpen(false);
              setIsAlertOpen(false);
            }}
            title="News & Top Stories"
            aria-label="News & Top Stories"
            className={`tap-target flex h-7 w-7 items-center justify-center rounded-none transition-colors ${
              isNewsOpen
                ? "bg-surface-1 text-accent-ink shadow-xs border border-hairline"
                : "text-zinc-500 hover:text-gray-200 hover:bg-surface-2"
            }`}
          >
            <Newspaper className="h-3.5 w-3.5" />
          </button>

          {/* Schema */}
          <button
            type="button"
            onClick={() => {
              setIsAiAnalystOpen(!isAiAnalystOpen);
              setIsAlertOpen(false);
              setIsNewsOpen(false);
            }}
            title="Schema AI"
            className={`tap-target flex h-7 w-7 items-center justify-center rounded-none transition-colors ${
              isAiAnalystOpen
                ? "text-accent-ink bg-surface-1 shadow-xs border border-hairline"
                : "text-zinc-500 hover:text-gray-200 hover:bg-surface-2"
            }`}
          >
            <SchemaMark className={`h-3.5 w-3.5 ${isAiAnalystOpen ? "text-accent-ink" : ""}`} />
          </button>
        </div>

        {/* Bottom helper actions */}
        <div className="flex flex-col items-center gap-1.5">
          {/* Fullscreen Toggle Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            className={`tap-target flex h-7 w-7 items-center justify-center rounded-none transition-colors ${
              isFullscreen
                ? "text-accent-ink bg-surface-1 shadow-xs border border-hairline"
                : "text-zinc-500 hover:text-gray-200 hover:bg-surface-2"
            }`}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          {/* Add Symbol */}
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            title="Add Symbol"
            className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-500 hover:text-accent-ink hover:bg-surface-2 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Target/Note Edit Dialog */}
      <WatchlistDetailsDialog
        stock={editing}
        lists={allListNames}
        open={editing !== null}
        onOpenChange={(next) => {
          if (!next) setEditing(null);
        }}
        onSaved={() => {
          if (onDetailsSaved) {
            onDetailsSaved();
          } else {
            router.refresh();
          }
        }}
      />

      {/* Add Symbol Modal */}
      <AddSymbolModal
        open={isAddModalOpen}
        onOpenChange={setIsAddModalOpen}
      />

    </div>
  );
}
