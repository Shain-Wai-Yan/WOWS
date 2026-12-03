"use client";

import dynamic from "next/dynamic";
import Link from "next/link";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import AdvancedChart from "@/components/AdvancedChart";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import { useWatchlist } from "@/components/WatchlistProvider";
import { toChartSymbols } from "@/lib/chart-symbols";
import AddSymbolModal from "@/components/watchlist/AddSymbolModal";
import WatchlistPreview from "@/components/home/WatchlistPreview";
import AlertDialog from "@/components/alerts/AlertDialog";
import SchemaMark from "@/components/SchemaMark";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";
import { classifyPaperAsset } from "@/lib/watchlist/format";
import { PanelRightClose, PanelRightOpen, ListFilter, TrendingUp, BriefcaseBusiness, Bookmark, Bell, Newspaper, Plus, Maximize2 } from "lucide-react";

const panelLoading = () => <div role="status" className="p-3 text-sm text-text-secondary">Loading panel…</div>;
const OrderTicket = dynamic(() => import("@/components/trade/OrderTicket"), { ssr: false, loading: panelLoading });
const AIAnalyst = dynamic(() => import("@/components/AIAnalyst"), { ssr: false, loading: panelLoading });
const WorkstationNews = dynamic(() => import("@/components/watchlist/WorkstationNews"), { ssr: false, loading: panelLoading });
const WOWSWatchlist = dynamic(() => import("@/components/watchlist/WOWSWatchlist"), { ssr: false, loading: panelLoading });
const WorkstationPortfolio = dynamic(() => import("@/components/workstation/WorkstationPortfolio"), { ssr: false, loading: panelLoading });

type ToolTab = "watchlist" | "portfolio" | "alerts" | "news" | "schema";

interface WOWSDashboardStationProps {
  watchlistItems: StockWithData[];
  chartSymbols?: string[];
  previewMovers?: Mover[];
}

export default function WOWSDashboardStation({
  watchlistItems,
  chartSymbols = [],
  previewMovers,
}: WOWSDashboardStationProps) {
  const initialSymbol = useMemo(() => {
    if (watchlistItems && watchlistItems.length > 0) {
      return watchlistItems[0].symbol;
    }
    if (chartSymbols && chartSymbols.length > 0) {
      return chartSymbols[0];
    }
    return "AAPL";
  }, [watchlistItems, chartSymbols]);

  const [activeSymbol, setActiveSymbol] = useState<string>(initialSymbol);
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeToolTab, setActiveToolTab] = useState<ToolTab>("watchlist");
  const [mobileView, setMobileView] = useState<"chart" | "watchlist" | "portfolio" | "trade">("chart");
  const [isAddSymbolOpen, setIsAddSymbolOpen] = useState(false);
  const { authenticated, userId, ticket, registerOrderDock, syncOpenTicketInstrument, closeTicket } = usePaperTrading();
  const { ready: watchlistReady, symbols: watchedSymbols } = useWatchlist();
  const [clientWatchlistState, setClientWatchlistState] = useState<{
    userId: string;
    items: StockWithData[];
  } | null>(null);
  const [detailsRevision, setDetailsRevision] = useState(0);
  const activeUserIdRef = useRef<string | undefined>(authenticated ? userId : undefined);
  activeUserIdRef.current = authenticated ? userId : undefined;

  const clientWatchlistItems =
    authenticated && userId && clientWatchlistState?.userId === userId
      ? clientWatchlistState.items
      : null;

  const watchedSignature = useMemo(
    () => [...watchedSymbols].map((symbol) => symbol.toUpperCase()).sort().join(","),
    [watchedSymbols],
  );

  useEffect(() => {
    if (!authenticated || !userId) {
      setClientWatchlistState(null);
      setDetailsRevision(0);
      return;
    }

    setClientWatchlistState((prev) => (prev?.userId === userId ? prev : null));

    if (!watchlistReady) {
      return;
    }

    if (!watchedSignature) {
      setClientWatchlistState({ userId, items: [] });
      return;
    }

    const controller = new AbortController();
    const requestUserId = userId;
    fetch("/api/watchlist", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const items: unknown = await res.json();
        if (controller.signal.aborted || activeUserIdRef.current !== requestUserId) return;
        if (!Array.isArray(items)) {
          setClientWatchlistState(null);
          return;
        }
        setClientWatchlistState({
          userId: requestUserId,
          items: items as StockWithData[],
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.warn("[WOWSDashboardStation] Could not load watchlist items:", error);
        if (activeUserIdRef.current === requestUserId) {
          setClientWatchlistState(null);
        }
      });

    return () => controller.abort();
  }, [authenticated, userId, watchlistReady, watchedSignature, detailsRevision]);

  const showAuthenticatedWatchlist = authenticated && (clientWatchlistItems !== null || watchlistItems.length > 0);
  const resolvedWatchlistItems = authenticated ? (clientWatchlistItems ?? watchlistItems) : watchlistItems;
  const resolvedPreviewMovers = showAuthenticatedWatchlist ? undefined : previewMovers;
  const resolvedChartSymbols = useMemo(() => {
    if (showAuthenticatedWatchlist && resolvedWatchlistItems.length > 0) {
      const derived = toChartSymbols(resolvedWatchlistItems.map((item) => item.symbol));
      if (derived.length > 0) return derived;
    }
    return chartSymbols;
  }, [chartSymbols, resolvedWatchlistItems, showAuthenticatedWatchlist]);

  const handleDetailsSaved = useCallback(() => {
    setDetailsRevision((rev) => rev + 1);
  }, []);

  const orderDockOpen = ticket.open && ticket.presentation === "dock";

  // The dock follows the chart selection without closing and reopening the
  // order form. Closed tickets remain closed.
  useEffect(() => {
    if (orderDockOpen) {
      syncOpenTicketInstrument(activeSymbol, classifyPaperAsset({ symbol: activeSymbol }));
    }
  }, [activeSymbol, orderDockOpen, syncOpenTicketInstrument]);

  // Auto-switch to trade tab on mobile when the docked ticket is opened, return to chart when closed
  useEffect(() => {
    if (orderDockOpen) {
      setMobileView("trade");
    } else if (mobileView === "trade") {
      setMobileView("chart");
    }
  }, [orderDockOpen, mobileView]);

  // The provider keeps the global modal as a safe fallback on every route. A
  // registered workstation is the place where a docked ticket is actually
  // mounted, so navigating away never leaves a docked order form invisible.
  useEffect(() => registerOrderDock(), [registerOrderDock]);

  const openAddSymbol = useCallback(() => {
    setPanelOpen(true);
    setActiveToolTab("watchlist");
    setIsAddSymbolOpen(true);
  }, []);

  // A successful watchlist removal refreshes the server props but preserves
  // this client component. Move the chart to a valid symbol instead of
  // leaving it focused on an asset that no longer appears in the list.
  useEffect(() => {
    const availableSymbols = resolvedWatchlistItems.length > 0
      ? resolvedWatchlistItems.map((item) => item.symbol)
      : resolvedPreviewMovers && resolvedPreviewMovers.length > 0
      ? resolvedPreviewMovers.map((item) => item.symbol)
      : resolvedChartSymbols;
    const stillAvailable = availableSymbols.some(
      (symbol) => symbol.toUpperCase() === activeSymbol.toUpperCase(),
    );
    if (!stillAvailable && availableSymbols.length > 0) {
      setActiveSymbol(availableSymbols[0]);
    }
  }, [activeSymbol, resolvedChartSymbols, resolvedWatchlistItems, resolvedPreviewMovers]);

  const handleSelectSymbol = (symbol: string) => {
    setActiveSymbol(symbol);
    setMobileView("chart");
  };

  const switchMobileView = useCallback((view: "chart" | "watchlist" | "portfolio", tool?: "watchlist" | "portfolio") => {
    if (orderDockOpen) closeTicket();
    if (tool) setActiveToolTab(tool);
    if (view !== "chart") setPanelOpen(true);
    setMobileView(view);
  }, [closeTicket, orderDockOpen]);

  const switchDesktopTool = useCallback((tool: ToolTab) => {
    setPanelOpen(true);
    setActiveToolTab(tool);
  }, []);

  const activeStock = useMemo(() => {
    const watched = resolvedWatchlistItems.find((item) => item.symbol.toUpperCase() === activeSymbol.toUpperCase());
    if (watched) return watched;
    const mover = resolvedPreviewMovers?.find((item) => item.symbol.toUpperCase() === activeSymbol.toUpperCase());
    if (mover) return { symbol: mover.symbol, company: mover.name, currentPrice: mover.price, changePercent: mover.changePercent } as StockWithData;
    return { symbol: activeSymbol, company: activeSymbol } as StockWithData;
  }, [activeSymbol, resolvedPreviewMovers, resolvedWatchlistItems]);
  const activeAssetType = classifyPaperAsset(activeStock);

  // Stable symbol list for chart — preserve natural order so tickers stay in place without moving or rearranging
  const effectiveChartSymbols = useMemo(() => {
    if (!resolvedChartSymbols || resolvedChartSymbols.length === 0) return activeSymbol ? [activeSymbol] : ["AAPL"];
    if (activeSymbol && !resolvedChartSymbols.some((s) => s.toUpperCase() === activeSymbol.toUpperCase())) {
      return [activeSymbol, ...resolvedChartSymbols];
    }
    return resolvedChartSymbols;
  }, [activeSymbol, resolvedChartSymbols]);

  const [visibleChartSymbols, setVisibleChartSymbols] = useState(effectiveChartSymbols);

  useEffect(() => {
    setVisibleChartSymbols(effectiveChartSymbols);
  }, [effectiveChartSymbols]);

  const handleVisibleChartSymbolsChange = (symbols: string[]) => {
    setVisibleChartSymbols(symbols.length > 0 ? symbols : effectiveChartSymbols);
  };

  return (
    <div className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border relative flex flex-col gap-2.5">
      {/* Top console bar on desktop */}
      <div className="hidden items-center justify-between gap-2 px-2 py-1 lg:flex">
        {/* Active instrument plaque */}
        <div className="flex items-center gap-2">
          <div className="neu-inset-sm px-3 py-1 rounded-xl flex items-center gap-2 text-xs">
            <span className="neu-led-pulse text-amber-400">
              <span className="h-2 w-2 rounded-full bg-amber-400 block" />
            </span>
            <span className="font-bold text-gray-100 tracking-wide">{activeSymbol}</span>
            {activeStock.company && (
              <span className="text-[11px] text-zinc-400 max-w-[200px] truncate">
                {activeStock.company}
              </span>
            )}
          </div>
        </div>

        {/* Console action buttons */}
        <div className="flex items-center gap-2">
          <Link
            href={`/workstation${activeSymbol ? `?symbol=${encodeURIComponent(activeSymbol)}` : ''}`}
            className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-accent-ink hover:text-brand-300 transition-all"
            title="Open Dedicated Workstation"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Workstation Mode</span>
          </Link>
          <button
            type="button"
            onClick={() => setPanelOpen(!panelOpen)}
            className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-gray-100 transition-all"
          >
            {panelOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5 text-zinc-400" />
                <span>Hide Tools</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5 text-accent-ink" />
                <span>Show Tools</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Side-by-side workstation layout */}
      <div className={`grid grid-cols-1 gap-2 items-stretch ${
        orderDockOpen
          ? panelOpen
            ? "lg:grid-cols-[minmax(320px,1fr)_300px_320px_44px] xl:grid-cols-[minmax(0,1fr)_320px_350px_44px]"
            : "lg:grid-cols-[minmax(0,1fr)_320px_44px]"
          : panelOpen
            ? "lg:grid-cols-[minmax(0,1fr)_320px_44px] xl:grid-cols-[minmax(0,1fr)_350px_44px]"
            : "lg:grid-cols-[minmax(0,1fr)_44px]"
      }`}>
        {/* Main Chart Area in Neumorphic Well */}
        <div className={`min-w-0 flex-1 neu-well rounded-xl sm:rounded-2xl p-1 overflow-hidden ${mobileView === "chart" ? "block" : "hidden lg:block"}`}>
          <AdvancedChart
            symbols={effectiveChartSymbols}
            activeSymbol={activeSymbol}
            onActiveSymbolChange={(sym) => {
              if (sym && sym.toUpperCase() !== activeSymbol.toUpperCase()) {
                setActiveSymbol(sym);
              }
            }}
            connectedToWatchlist={false}
            onVisibleSymbolsChange={handleVisibleChartSymbolsChange}
            enableDockedTrading
          />
        </div>

        {(orderDockOpen || mobileView === "trade") && (
          <div className={`flex h-[min(78dvh,760px)] min-h-[560px] w-full shrink-0 flex-col lg:h-[0px] lg:min-h-full ${mobileView === "trade" ? "flex" : "hidden lg:flex"}`}>
            <OrderTicket mode="dock" />
          </div>
        )}

        {/* Watchlist / portfolio side panel. Both use the same dock dimensions
            so switching tools never changes the chart width. Clean white background without inset shadow. */}
        {panelOpen ? (
          <div className={`flex h-[min(70dvh,520px)] min-h-[360px] w-full shrink-0 flex-col bg-surface-1 border border-hairline rounded-xl sm:rounded-2xl overflow-hidden shadow-none lg:h-[0px] lg:min-h-full lg:w-full ${mobileView === "watchlist" || mobileView === "portfolio" ? "flex" : "hidden lg:flex"}`}>
            {activeToolTab === "portfolio" ? (
              <WorkstationPortfolio
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                onClose={() => {
                  setActiveToolTab("watchlist");
                  if (mobileView === "portfolio") setMobileView("chart");
                }}
              />
            ) : activeToolTab === "alerts" ? (
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-transparent">
                <AlertDialog
                  inline
                  open
                  onOpenChange={(open) => { if (!open) setActiveToolTab("watchlist"); }}
                  symbol={activeStock.symbol}
                  company={activeStock.company}
                  assetType={activeAssetType}
                />
              </div>
            ) : activeToolTab === "news" ? (
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-transparent">
                <WorkstationNews
                  symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]}
                  activeSymbol={activeSymbol}
                  onClose={() => setActiveToolTab("watchlist")}
                  className="h-full w-full"
                />
              </div>
            ) : activeToolTab === "schema" ? (
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-transparent">
                <AIAnalyst chatOnly activeSymbol={activeSymbol} onClose={() => setActiveToolTab("watchlist")} />
              </div>
            ) : resolvedPreviewMovers ? (
              <WatchlistPreview
                movers={resolvedPreviewMovers}
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                className="border-0"
              />
            ) : (
              <WOWSWatchlist
                watchlist={resolvedWatchlistItems}
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                newsSymbols={visibleChartSymbols}
                mobileFullBleed
                hideDockStrip
                onDetailsSaved={handleDetailsSaved}
                className="border-0"
              />
            )}
          </div>
        ) : null}

        {/* One persistent rail owns panel navigation with tactile neumorphic slots */}
        <div
          aria-label="Dashboard workstation tools rail"
          className="hidden h-full w-11 shrink-0 flex-col items-center justify-between rounded-2xl neu-inset-sm py-2.5 px-1 shadow-sm lg:flex"
        >
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => switchDesktopTool("watchlist")}
              title="Watchlist"
              aria-label="Watchlist"
              className={`tap-target flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                panelOpen && activeToolTab === "watchlist"
                  ? "neu-btn-active"
                  : "neu-btn text-zinc-400 hover:text-gray-100"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => switchDesktopTool("alerts")}
              title="Price Alerts"
              aria-label="Price Alerts"
              className={`tap-target flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                panelOpen && activeToolTab === "alerts"
                  ? "neu-btn-active text-yellow-400"
                  : "neu-btn text-zinc-400 hover:text-yellow-400"
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => switchDesktopTool("portfolio")}
              title="Portfolio"
              aria-label="Portfolio"
              className={`tap-target flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                panelOpen && activeToolTab === "portfolio"
                  ? "neu-btn-active text-blue-400"
                  : "neu-btn text-zinc-400 hover:text-blue-400"
              }`}
            >
              <BriefcaseBusiness className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => switchDesktopTool("news")}
              title="News"
              aria-label="News"
              className={`tap-target flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                panelOpen && activeToolTab === "news"
                  ? "neu-btn-active text-blue-400"
                  : "neu-btn text-zinc-400 hover:text-blue-400"
              }`}
            >
              <Newspaper className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => switchDesktopTool("schema")}
              title="Schema AI"
              aria-label="Schema AI"
              className={`tap-target flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                panelOpen && activeToolTab === "schema"
                  ? "neu-btn-active text-accent-ink"
                  : "neu-btn text-zinc-400 hover:text-accent-ink"
              }`}
            >
              <SchemaMark className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={openAddSymbol}
              title="Add symbol"
              aria-label="Add symbol to watchlist"
              className="neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-all hover:text-accent-ink"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <Link
              href={`/workstation${activeSymbol ? `?symbol=${encodeURIComponent(activeSymbol)}` : ''}`}
              title="Open dedicated workstation"
              aria-label="Open dedicated workstation"
              className="neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-all hover:text-gray-100"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Link>
            <div className="neu-groove-h w-5 my-1" />
            <button
              type="button"
              onClick={() => setPanelOpen((open) => !open)}
              title={panelOpen ? "Collapse side panel" : "Expand side panel"}
              aria-label={panelOpen ? "Collapse side panel" : "Expand side panel"}
              className="neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-all hover:text-gray-100"
            >
              {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile portrait bottom nav bar — permanent 3-item navigation */}
      <nav
        aria-label="Mobile navigation"
        className="workstation-landscape-hidden z-30 flex min-h-[52px] shrink-0 items-center justify-around rounded-2xl neu-card p-1 pb-safe lg:hidden"
      >
        <button
          type="button"
          onClick={() => switchMobileView("chart")}
          aria-pressed={mobileView === "chart"}
          className={`flex flex-col items-center justify-center gap-1 w-24 h-11 rounded-xl transition-all ${
            mobileView === "chart"
              ? "neu-btn-active font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <TrendingUp className="h-4.5 w-4.5" />
          <span className="text-[10px] font-medium leading-none">Chart</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("watchlist", "watchlist")}
          aria-pressed={mobileView === "watchlist"}
          className={`flex flex-col items-center justify-center gap-1 w-24 h-11 rounded-xl transition-all ${
            mobileView === "watchlist"
              ? "neu-btn-active font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <ListFilter className="h-4.5 w-4.5" />
          <span className="text-[10px] font-medium leading-none">Watchlist</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("portfolio", "portfolio")}
          aria-pressed={mobileView === "portfolio"}
          className={`flex flex-col items-center justify-center gap-1 w-24 h-11 rounded-xl transition-all ${
            mobileView === "portfolio"
              ? "neu-btn-active font-semibold text-blue-400"
              : "text-zinc-500 hover:text-blue-400"
          }`}
        >
          <BriefcaseBusiness className="h-4.5 w-4.5" />
          <span className="text-[10px] font-medium leading-none">Portfolio</span>
        </button>
      </nav>

      <AddSymbolModal open={isAddSymbolOpen} onOpenChange={setIsAddSymbolOpen} />

    </div>
  );
}
