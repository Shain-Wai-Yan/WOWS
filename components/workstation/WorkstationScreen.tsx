"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import AdvancedChart from "@/components/AdvancedChart";
import OrderTicket from "@/components/trade/OrderTicket";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import WOWSWatchlist from "@/components/watchlist/WOWSWatchlist";
import WatchlistPreview from "@/components/home/WatchlistPreview";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";
import type { AssetType } from "@/lib/paper-trading/engine";
import { PanelRightOpen, ListFilter, ArrowLeft, Maximize2, Bookmark, X, TrendingUp, ArrowLeftRight, Bell, Newspaper } from "lucide-react";
import AlertDialog from "@/components/alerts/AlertDialog";
import WorkstationNews from "@/components/watchlist/WorkstationNews";
import AIAnalyst from "@/components/AIAnalyst";
import SchemaMark from "@/components/SchemaMark";
import useIsMobileLandscape from "@/hooks/useIsMobileLandscape";

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type WebkitHTMLElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

interface WorkstationScreenProps {
  watchlistItems: StockWithData[];
  chartSymbols?: string[];
  isAuthenticated: boolean;
  previewMovers?: Mover[];
  initialTargetSymbol?: string;
}

export default function WorkstationScreen({
  watchlistItems,
  chartSymbols = [],
  isAuthenticated,
  previewMovers,
  initialTargetSymbol,
}: WorkstationScreenProps) {
  const initialSymbol = useMemo(() => {
    if (initialTargetSymbol) {
      return initialTargetSymbol;
    }
    if (watchlistItems && watchlistItems.length > 0) {
      return watchlistItems[0].symbol;
    }
    if (previewMovers && previewMovers.length > 0) {
      return previewMovers[0].symbol;
    }
    if (chartSymbols && chartSymbols.length > 0) {
      return chartSymbols[0];
    }
    return "AAPL";
  }, [initialTargetSymbol, watchlistItems, chartSymbols, previewMovers]);

  const [activeSymbol, setActiveSymbol] = useState<string>(initialSymbol);
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeToolTab, setActiveToolTab] = useState<"watchlist" | "alerts" | "news" | "schema">("watchlist");
  const [mobileView, setMobileView] = useState<"chart" | "watchlist" | "trade" | "alerts" | "news" | "schema">("chart");
  const [landscapeDrawer, setLandscapeDrawer] = useState<"watchlist" | "trade" | "alerts" | "news" | "schema" | null>(null);
  const isMobileLandscape = useIsMobileLandscape();
  const { ticket, registerOrderDock, openTicket, closeTicket } = usePaperTrading();

  const activeStock = useMemo(() => {
    const found = watchlistItems.find(item => item.symbol.toUpperCase() === activeSymbol.toUpperCase());
    if (found) return found;
    const mover = previewMovers?.find(m => m.symbol.toUpperCase() === activeSymbol.toUpperCase());
    if (mover) {
      return {
        symbol: mover.symbol,
        company: mover.name,
        currentPrice: mover.price,
        changePercent: mover.changePercent,
      } as StockWithData;
    }
    return {
      symbol: activeSymbol,
      company: activeSymbol,
    } as StockWithData;
  }, [activeSymbol, watchlistItems, previewMovers]);

  const activeAssetType = useMemo(() => {
    return /(?:USD|USDT|BTC|ETH|SOL|BNB|XRP|ADA|DOGE)$/i.test(activeSymbol.trim()) ? 'crypto' : 'stock';
  }, [activeSymbol]);

  // Reset landscape drawer when phone is rotated back to portrait
  useEffect(() => {
    if (!isMobileLandscape) {
      setLandscapeDrawer(null);
    }
  }, [isMobileLandscape]);

  // Helper to ensure order ticket is open for the active symbol
  const ensureOrderTicketOpen = useCallback((side: "buy" | "sell" = "buy") => {
    const assetType: AssetType = /(?:USD|USDT|BTC|ETH|SOL|BNB|XRP|ADA|DOGE)$/i.test(activeSymbol.trim()) ? 'crypto' : 'stock';
    openTicket(activeSymbol, assetType, { presentation: "dock", side });
  }, [activeSymbol, openTicket]);

  const orderDockOpen = ticket.open && ticket.presentation === "dock";

  // Auto-switch to trade tab or drawer when docked ticket is opened, return to chart when closed
  useEffect(() => {
    if (orderDockOpen) {
      if (isMobileLandscape) {
        setLandscapeDrawer("trade");
      } else {
        setMobileView("trade");
      }
    } else {
      if (mobileView === "trade") {
        setMobileView("chart");
      }
      if (isMobileLandscape && landscapeDrawer === "trade") {
        setLandscapeDrawer(null);
      }
    }
  }, [orderDockOpen, isMobileLandscape, mobileView, landscapeDrawer]);

  // When landscape drawer opens or closes, trigger window resize event so chart canvas reflows smoothly
  useEffect(() => {
    if (isMobileLandscape) {
      const timer = setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [landscapeDrawer, isMobileLandscape]);

  // The provider keeps the global modal as a safe fallback on every route. A
  // registered workstation is the place where a docked ticket is actually
  // mounted, so navigating away never leaves a docked order form invisible.
  useEffect(() => registerOrderDock(), [registerOrderDock]);

  // Keyboard shortcut to toggle watchlist panel (Alt+W or \)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "\\" || (e.altKey && e.key.toLowerCase() === "w")) {
        e.preventDefault();
        setPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const toggleNativeFullscreen = () => {
    const doc = document as WebkitDocument;
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    } else {
      const el = document.documentElement as WebkitHTMLElement;
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    }
  };

  // A successful watchlist removal refreshes the server props but preserves
  // this client component. Move the chart to a valid symbol instead of
  // leaving it focused on an asset that no longer appears in the list.
  useEffect(() => {
    const availableSymbols = watchlistItems.length > 0
      ? watchlistItems.map((item) => item.symbol)
      : previewMovers && previewMovers.length > 0
      ? previewMovers.map((item) => item.symbol)
      : chartSymbols;
    const allValidSymbols = [
      ...availableSymbols,
      ...chartSymbols,
      ...(initialTargetSymbol ? [initialTargetSymbol] : []),
    ];
    const stillAvailable = allValidSymbols.some(
      (symbol) => symbol.toUpperCase() === activeSymbol.toUpperCase(),
    );
    if (!stillAvailable && availableSymbols.length > 0) {
      setActiveSymbol(availableSymbols[0]);
    }
  }, [activeSymbol, chartSymbols, watchlistItems, previewMovers, initialTargetSymbol]);

  const handleSelectSymbol = (symbol: string) => {
    setActiveSymbol(symbol);
    setMobileView("chart");
  };

  // Synchronize browser URL query parameter with the active ticker symbol
  useEffect(() => {
    if (!activeSymbol || typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      const currentParam = url.searchParams.get("symbol");
      if (currentParam?.toUpperCase() !== activeSymbol.toUpperCase()) {
        url.searchParams.set("symbol", activeSymbol.toUpperCase());
        window.history.replaceState(window.history.state, "", `${url.pathname}?${url.searchParams.toString()}`);
      }
    } catch {
      // Ignore if window.location cannot be parsed
    }
  }, [activeSymbol]);

  // Handle browser Back / Forward history navigation
  useEffect(() => {
    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const sym = params.get("symbol");
        if (sym && sym.toUpperCase() !== activeSymbol.toUpperCase()) {
          setActiveSymbol(sym.toUpperCase());
        }
      } catch {
        // Ignore
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [activeSymbol]);

  // Sync if initialTargetSymbol prop changes externally
  useEffect(() => {
    if (initialTargetSymbol && initialTargetSymbol.toUpperCase() !== activeSymbol.toUpperCase()) {
      setActiveSymbol(initialTargetSymbol.toUpperCase());
    }
  }, [initialTargetSymbol, activeSymbol]);

  // When activeSymbol is selected from watchlist, put it at the front of symbols for the chart
  const effectiveChartSymbols = useMemo(() => {
    if (!activeSymbol) return chartSymbols.length ? chartSymbols : ["AAPL"];
    const rest = chartSymbols.filter((s) => s.toUpperCase() !== activeSymbol.toUpperCase());
    return [activeSymbol, ...rest];
  }, [activeSymbol, chartSymbols]);

  const [visibleChartSymbols, setVisibleChartSymbols] = useState(effectiveChartSymbols);

  useEffect(() => {
    setVisibleChartSymbols(effectiveChartSymbols);
  }, [effectiveChartSymbols]);

  const handleVisibleChartSymbolsChange = (symbols: string[]) => {
    setVisibleChartSymbols(symbols.length > 0 ? symbols : effectiveChartSymbols);
  };

  return (
    <div className={`relative flex h-full min-h-0 w-full flex-col workstation-landscape-row gap-0 bg-surface-0 overflow-hidden ${
      isMobileLandscape ? 'flex-row' : ''
    }`}>

      {/* Main workstation area (chart + desktop panels) */}
      <div className={`grid grid-cols-1 gap-0 items-stretch min-h-0 flex-1 overflow-hidden ${orderDockOpen ? "lg:grid-cols-[minmax(0,1fr)_320px_auto]" : "lg:grid-cols-[minmax(0,1fr)_auto]"}`}>
        
        {/* Main Chart Area */}
        <div className={`min-w-0 flex-1 h-full min-h-0 overflow-hidden ${mobileView === "chart" ? "block" : "hidden lg:block"} workstation-landscape-block ${
          isMobileLandscape ? 'block' : ''
        }`}>
          <AdvancedChart
            symbols={effectiveChartSymbols}
            activeSymbol={activeSymbol}
            onActiveSymbolChange={(sym) => {
              if (sym && sym.toUpperCase() !== activeSymbol.toUpperCase()) {
                setActiveSymbol(sym);
              }
            }}
            connectedToWatchlist={panelOpen}
            onVisibleSymbolsChange={handleVisibleChartSymbolsChange}
            enableDockedTrading
            isWorkstationRoute={true}
          />
        </div>

        {/* Desktop Docked Order Ticket & Mobile Portrait Trade View */}
        {(orderDockOpen || mobileView === "trade") && (
          <div className={`flex min-h-0 w-full shrink-0 flex-col lg:min-h-full h-full ${mobileView === "trade" ? "flex" : "hidden lg:flex"} workstation-landscape-hidden ${
            isMobileLandscape ? 'hidden' : ''
          }`}>
            <OrderTicket mode="dock" />
          </div>
        )}

        {/* Watchlist & Tools Side Panel (Desktop and Portrait view) */}
        {panelOpen ? (
          <div className={`flex min-h-0 w-full shrink-0 flex-col lg:w-[340px] xl:w-[380px] h-full rounded-none ${
            mobileView === "watchlist" || mobileView === "alerts" || mobileView === "news" || mobileView === "schema"
              ? "flex"
              : "hidden lg:flex"
          } workstation-landscape-hidden ${
            isMobileLandscape ? 'hidden' : ''
          }`}>
            {/* Panel Content */}
            <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden rounded-none">
              {((mobileView === "watchlist" && activeToolTab === "watchlist") || (mobileView !== "alerts" && mobileView !== "news" && mobileView !== "schema" && activeToolTab === "watchlist")) && (
                !isAuthenticated && previewMovers && previewMovers.length > 0 ? (
                  <WatchlistPreview
                    movers={previewMovers}
                    activeSymbol={activeSymbol}
                    onSelectSymbol={(sym) => {
                      handleSelectSymbol(sym);
                      if (mobileView === "watchlist") setMobileView("chart");
                    }}
                    onTogglePanel={() => setPanelOpen(false)}
                    className="rounded-none sm:rounded-none border-0 h-full"
                  />
                ) : (
                  <WOWSWatchlist
                    watchlist={watchlistItems}
                    activeSymbol={activeSymbol}
                    onSelectSymbol={(sym) => {
                      handleSelectSymbol(sym);
                      if (mobileView === "watchlist") setMobileView("chart");
                    }}
                    newsSymbols={visibleChartSymbols}
                    mobileFullBleed
                    onTogglePanel={() => setPanelOpen(false)}
                    className="rounded-none sm:rounded-none border-0 h-full"
                  />
                )
              )}

              {(mobileView === "alerts" || (mobileView !== "watchlist" && mobileView !== "news" && mobileView !== "schema" && activeToolTab === "alerts")) && (
                <div className="relative flex-1 min-h-0 h-full flex flex-col bg-surface-1 rounded-none">
                  <AlertDialog
                    inline={true}
                    open={true}
                    onOpenChange={(open) => {
                      if (!open) {
                        setActiveToolTab("watchlist");
                        if (mobileView === "alerts") setMobileView("chart");
                      }
                    }}
                    symbol={activeStock.symbol}
                    company={activeStock.company}
                    assetType={activeAssetType}
                  />
                </div>
              )}

              {(mobileView === "news" || (mobileView !== "watchlist" && mobileView !== "alerts" && mobileView !== "schema" && activeToolTab === "news")) && (
                <div className="relative flex-1 min-h-0 h-full flex flex-col bg-surface-1 rounded-none">
                  <WorkstationNews
                    symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]}
                    activeSymbol={activeSymbol}
                    onClose={() => {
                      setActiveToolTab("watchlist");
                      if (mobileView === "news") setMobileView("chart");
                    }}
                  />
                </div>
              )}

              {(mobileView === "schema" || (mobileView !== "watchlist" && mobileView !== "alerts" && mobileView !== "news" && activeToolTab === "schema")) && (
                <div className="relative flex-1 min-h-0 h-full flex flex-col bg-surface-1 rounded-none">
                  <AIAnalyst
                    chatOnly={true}
                    activeSymbol={activeSymbol}
                    onClose={() => {
                      setActiveToolTab("watchlist");
                      if (mobileView === "schema") setMobileView("chart");
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Keep a full tool rail on desktop so any tool can be opened in 1 tap */
          <div
            aria-label="Workstation tools rail"
            className={`hidden lg:flex h-full w-11 shrink-0 flex-col items-center justify-between border-l border-hairline bg-surface-2/40 py-2 sm:w-10 rounded-none workstation-landscape-hidden ${
              isMobileLandscape ? 'hidden' : ''
            }`}
          >
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => { setPanelOpen(true); setActiveToolTab("watchlist"); }}
                title="Watchlist"
                className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-gray-100 hover:bg-surface-2 transition-colors"
              >
                <Bookmark className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { setPanelOpen(true); setActiveToolTab("alerts"); }}
                title="Price Alerts"
                className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-yellow-400 hover:bg-surface-2 transition-colors"
              >
                <Bell className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { setPanelOpen(true); setActiveToolTab("news"); }}
                title="News"
                className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-blue-400 hover:bg-surface-2 transition-colors"
              >
                <Newspaper className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { setPanelOpen(true); setActiveToolTab("schema"); }}
                title="Schema AI"
                className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-400 hover:text-accent-ink hover:bg-surface-2 transition-colors"
              >
                <SchemaMark className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              title="Expand Side Panel"
              className="tap-target flex h-7 w-7 items-center justify-center rounded-none text-zinc-500 hover:text-gray-100 hover:bg-surface-2 transition-colors"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Landscape Co-existing Side Panel (Watchlist, Trade, Alerts, News, Schema) */}
      {landscapeDrawer && (
        <div
          aria-label={`Mobile landscape ${landscapeDrawer} tool`}
          className={`flex flex-col h-full shrink-0 border-l border-hairline bg-surface-1 z-20 ${
            landscapeDrawer === "schema"
              ? "w-[min(320px,calc(100vw-200px))]"
              : landscapeDrawer === "trade"
              ? "w-[min(300px,calc(100vw-200px))]"
              : landscapeDrawer === "news"
              ? "w-[min(300px,calc(100vw-200px))]"
              : landscapeDrawer === "alerts"
              ? "w-[min(300px,calc(100vw-200px))]"
              : "w-[min(280px,calc(100vw-200px))]"
          } ${isMobileLandscape ? 'flex' : 'hidden workstation-landscape-flex'}`}
        >
          {landscapeDrawer === "watchlist" && (
            <div className="flex flex-col h-full min-h-0">
              <div className="flex h-8 sm:h-9 items-center justify-between border-b border-hairline px-3 bg-surface-1 shrink-0">
                <span className="text-xs font-bold text-gray-200">Watchlist</span>
                <button
                  type="button"
                  onClick={() => setLandscapeDrawer(null)}
                  className="rounded p-1 text-zinc-400 hover:text-gray-100 transition-colors"
                  title="Close Watchlist Panel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {!isAuthenticated && previewMovers && previewMovers.length > 0 ? (
                  <WatchlistPreview
                    movers={previewMovers}
                    activeSymbol={activeSymbol}
                    onSelectSymbol={(sym) => {
                      handleSelectSymbol(sym);
                    }}
                    onTogglePanel={() => setLandscapeDrawer(null)}
                    className="rounded-none border-0 h-full"
                  />
                ) : (
                  <WOWSWatchlist
                    watchlist={watchlistItems}
                    activeSymbol={activeSymbol}
                    onSelectSymbol={(sym) => {
                      handleSelectSymbol(sym);
                    }}
                    newsSymbols={visibleChartSymbols}
                    mobileFullBleed
                    hideDockStrip={true}
                    onTogglePanel={() => setLandscapeDrawer(null)}
                    className="rounded-none border-0 h-full"
                  />
                )}
              </div>
            </div>
          )}

          {landscapeDrawer === "trade" && (
            <div className="flex h-full min-h-0 flex-col">
              <OrderTicket mode="dock" />
            </div>
          )}

          {landscapeDrawer === "alerts" && (
            <div className="flex h-full min-h-0 flex-col">
              <AlertDialog
                inline={true}
                open={true}
                onOpenChange={(open) => { if (!open) setLandscapeDrawer(null); }}
                symbol={activeStock.symbol}
                company={activeStock.company}
                assetType={activeAssetType}
              />
            </div>
          )}

          {landscapeDrawer === "news" && (
            <div className="flex h-full min-h-0 flex-col">
              <WorkstationNews
                symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]}
                activeSymbol={activeSymbol}
                onClose={() => setLandscapeDrawer(null)}
              />
            </div>
          )}

          {landscapeDrawer === "schema" && (
            <div className="flex h-full min-h-0 flex-col">
              <AIAnalyst
                chatOnly={true}
                activeSymbol={activeSymbol}
                onClose={() => setLandscapeDrawer(null)}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile Landscape Right-Side Vertical Action Rail */}
      <aside
        aria-label="Mobile landscape workstation tools"
        className={`flex-col items-center justify-between w-11 shrink-0 h-full border-l border-hairline bg-surface-1 py-1 z-40 ${
          isMobileLandscape ? 'flex' : 'hidden workstation-landscape-flex'
        }`}
      >
        <div className="flex flex-col gap-1 w-full px-1">
          {/* Back to Dashboard */}
          <Link
            href="/dashboard"
            className="tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded text-zinc-400 hover:bg-surface-2 hover:text-gray-100 transition-colors"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </Link>
        </div>

        <div className="flex flex-col gap-1 w-full px-1">
          {/* Main Chart Toggle (Implicitly closes drawers) */}
          <button
            type="button"
            onClick={() => {
              setLandscapeDrawer(null);
              if (orderDockOpen) closeTicket();
            }}
            title="Chart"
            className={`tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded transition-colors ${
              !landscapeDrawer
                ? "bg-surface-2 text-gray-100 shadow-sm ring-1 ring-hairline"
                : "text-zinc-500 hover:bg-surface-2 hover:text-gray-100"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Watchlist Drawer */}
          <button
            type="button"
            onClick={() => {
              setLandscapeDrawer(landscapeDrawer === "watchlist" ? null : "watchlist");
              if (orderDockOpen) closeTicket();
            }}
            title="Watchlist"
            className={`tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded transition-colors ${
              landscapeDrawer === "watchlist"
                ? "bg-surface-2 text-gray-100 shadow-sm ring-1 ring-hairline"
                : "text-zinc-500 hover:bg-surface-2 hover:text-gray-100"
            }`}
          >
            <ListFilter className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Trade Drawer */}
          <button
            type="button"
            onClick={() => {
              if (landscapeDrawer === "trade") {
                setLandscapeDrawer(null);
                if (orderDockOpen) closeTicket();
              } else {
                ensureOrderTicketOpen();
                setLandscapeDrawer("trade");
              }
            }}
            title="Trade"
            className={`tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded transition-colors ${
              landscapeDrawer === "trade"
                ? "bg-blue-500/20 text-blue-400 shadow-sm ring-1 ring-blue-500/30"
                : "text-zinc-500 hover:bg-surface-2 hover:text-blue-400"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Alerts Drawer */}
          <button
            type="button"
            onClick={() => {
              setLandscapeDrawer(landscapeDrawer === "alerts" ? null : "alerts");
              if (orderDockOpen) closeTicket();
            }}
            title="Price Alerts"
            className={`tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded transition-colors ${
              landscapeDrawer === "alerts"
                ? "bg-yellow-500/20 text-yellow-400 shadow-sm ring-1 ring-yellow-500/30"
                : "text-zinc-500 hover:bg-surface-2 hover:text-yellow-400"
            }`}
          >
            <Bell className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle News Drawer */}
          <button
            type="button"
            onClick={() => {
              setLandscapeDrawer(landscapeDrawer === "news" ? null : "news");
              if (orderDockOpen) closeTicket();
            }}
            title="News"
            className={`tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded transition-colors ${
              landscapeDrawer === "news"
                ? "bg-blue-500/20 text-blue-400 shadow-sm ring-1 ring-blue-500/30"
                : "text-zinc-500 hover:bg-surface-2 hover:text-blue-400"
            }`}
          >
            <Newspaper className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Schema AI Drawer */}
          <button
            type="button"
            onClick={() => {
              setLandscapeDrawer(landscapeDrawer === "schema" ? null : "schema");
              if (orderDockOpen) closeTicket();
            }}
            title="Schema AI"
            className={`tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded transition-colors ${
              landscapeDrawer === "schema"
                ? "bg-accent-ink/20 text-accent-ink shadow-sm ring-1 ring-accent-ink/30"
                : "text-zinc-500 hover:bg-surface-2 hover:text-accent-ink"
            }`}
          >
            <SchemaMark className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-1 w-full px-1">
          {/* Bottom: Native Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleNativeFullscreen}
            title="Toggle Fullscreen"
            className="tap-target flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded text-zinc-400 hover:bg-surface-2 hover:text-accent-ink transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>
      </aside>

      {/* Mobile portrait bottom nav bar — permanent navigation with Alerts and News */}
      <nav
        aria-label="Mobile navigation"
        className={`shrink-0 z-30 flex items-center justify-between pb-safe rounded-none border-t border-hairline bg-surface-1/95 backdrop-blur-md px-1 py-1 min-h-[50px] lg:hidden workstation-landscape-hidden ${
          isMobileLandscape ? 'hidden' : ''
        }`}
      >
        <Link 
          href="/dashboard"
          className="flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg text-zinc-500 hover:text-gray-100 transition-colors"
          title="Back to Dashboard"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="text-[9px] font-medium leading-none truncate">Back</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileView("chart")}
          aria-pressed={mobileView === "chart"}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileView === "chart"
              ? "text-accent-ink font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <TrendingUp className="h-4 w-4 shrink-0" />
          <span className="text-[9px] font-medium leading-none truncate">Chart</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView("watchlist");
            setActiveToolTab("watchlist");
          }}
          aria-pressed={mobileView === "watchlist"}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileView === "watchlist"
              ? "text-accent-ink font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <ListFilter className="h-4 w-4 shrink-0" />
          <span className="text-[9px] font-medium leading-none truncate">Watchlist</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView("alerts");
            setActiveToolTab("alerts");
          }}
          aria-pressed={mobileView === "alerts"}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileView === "alerts"
              ? "text-yellow-400 font-semibold"
              : "text-zinc-500 hover:text-yellow-400"
          }`}
        >
          <Bell className="h-4 w-4 shrink-0" />
          <span className="text-[9px] font-medium leading-none truncate">Alerts</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView("news");
            setActiveToolTab("news");
          }}
          aria-pressed={mobileView === "news"}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileView === "news"
              ? "text-blue-400 font-semibold"
              : "text-zinc-500 hover:text-blue-400"
          }`}
        >
          <Newspaper className="h-4 w-4 shrink-0" />
          <span className="text-[9px] font-medium leading-none truncate">News</span>
        </button>
        <button
          type="button"
          onClick={() => {
            ensureOrderTicketOpen();
            setMobileView("trade");
          }}
          aria-pressed={mobileView === "trade"}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileView === "trade"
              ? "text-blue-400 font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <ArrowLeftRight className="h-4 w-4 shrink-0" />
          <span className="text-[9px] font-medium leading-none truncate">Trade</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView("schema");
            setActiveToolTab("schema");
          }}
          aria-pressed={mobileView === "schema"}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileView === "schema"
              ? "text-accent-ink font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <SchemaMark className="h-4 w-4 shrink-0 text-current" />
          <span className="text-[9px] font-medium leading-none truncate">Schema</span>
        </button>
      </nav>

    </div>
  );
}
