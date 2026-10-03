"use client";

import Link from "next/link";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import AdvancedChart from "@/components/AdvancedChart";
import OrderTicket from "@/components/trade/OrderTicket";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import WOWSWatchlist from "@/components/watchlist/WOWSWatchlist";
import AddSymbolModal from "@/components/watchlist/AddSymbolModal";
import WatchlistPreview from "@/components/home/WatchlistPreview";
import WorkstationPortfolio from "@/components/workstation/WorkstationPortfolio";
import AlertDialog from "@/components/alerts/AlertDialog";
import WorkstationNews from "@/components/watchlist/WorkstationNews";
import AIAnalyst from "@/components/AIAnalyst";
import SchemaMark from "@/components/SchemaMark";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";
import { classifyPaperAsset } from "@/lib/watchlist/format";
import { PanelRightClose, PanelRightOpen, ListFilter, TrendingUp, BriefcaseBusiness, Bookmark, Bell, Newspaper, Plus, Maximize2 } from "lucide-react";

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
  const { ticket, registerOrderDock, syncOpenTicketInstrument, closeTicket } = usePaperTrading();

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
    const availableSymbols = watchlistItems.length > 0
      ? watchlistItems.map((item) => item.symbol)
      : previewMovers && previewMovers.length > 0
      ? previewMovers.map((item) => item.symbol)
      : chartSymbols;
    const stillAvailable = availableSymbols.some(
      (symbol) => symbol.toUpperCase() === activeSymbol.toUpperCase(),
    );
    if (!stillAvailable && availableSymbols.length > 0) {
      setActiveSymbol(availableSymbols[0]);
    }
  }, [activeSymbol, chartSymbols, watchlistItems, previewMovers]);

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
    const watched = watchlistItems.find((item) => item.symbol.toUpperCase() === activeSymbol.toUpperCase());
    if (watched) return watched;
    const mover = previewMovers?.find((item) => item.symbol.toUpperCase() === activeSymbol.toUpperCase());
    if (mover) return { symbol: mover.symbol, company: mover.name, currentPrice: mover.price, changePercent: mover.changePercent } as StockWithData;
    return { symbol: activeSymbol, company: activeSymbol } as StockWithData;
  }, [activeSymbol, previewMovers, watchlistItems]);
  const activeAssetType = classifyPaperAsset(activeStock);

  // Stable symbol list for chart — preserve natural order so tickers stay in place without moving or rearranging
  const effectiveChartSymbols = useMemo(() => {
    if (!chartSymbols || chartSymbols.length === 0) return activeSymbol ? [activeSymbol] : ["AAPL"];
    if (activeSymbol && !chartSymbols.some((s) => s.toUpperCase() === activeSymbol.toUpperCase())) {
      return [activeSymbol, ...chartSymbols];
    }
    return chartSymbols;
  }, [activeSymbol, chartSymbols]);

  const [visibleChartSymbols, setVisibleChartSymbols] = useState(effectiveChartSymbols);

  useEffect(() => {
    setVisibleChartSymbols(effectiveChartSymbols);
  }, [effectiveChartSymbols]);

  const handleVisibleChartSymbolsChange = (symbols: string[]) => {
    setVisibleChartSymbols(symbols.length > 0 ? symbols : effectiveChartSymbols);
  };

  return (
    <div className="relative flex flex-col gap-2">
      {/* Top toggle bar on desktop if user wants full screen chart */}
      <div className="hidden items-center justify-end gap-2 lg:flex">
        <Link
          href={`/workstation${activeSymbol ? `?symbol=${encodeURIComponent(activeSymbol)}` : ''}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-2.5 py-1 text-xs font-semibold text-accent-ink hover:bg-surface-2 transition-colors"
          title="Open Dedicated Workstation"
        >
          Workstation Mode
        </Link>
        <button
          type="button"
          onClick={() => setPanelOpen(!panelOpen)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-2.5 py-1 text-xs text-zinc-400 hover:text-gray-100 hover:bg-surface-2 transition-colors"
        >
          {panelOpen ? (
            <>
              <PanelRightClose className="h-3.5 w-3.5" />
              <span>Hide Tools</span>
            </>
          ) : (
            <>
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>Show Tools</span>
            </>
          )}
        </button>
      </div>

      {/* Side-by-side workstation layout. The order ticket becomes a genuine
          third dock column, so opening it never floats over the chart or
          squeezes the watchlist unpredictably. */}
      <div className={`grid grid-cols-1 gap-0 items-stretch ${
        orderDockOpen
          ? panelOpen
            ? "lg:grid-cols-[minmax(320px,1fr)_300px_320px_40px] xl:grid-cols-[minmax(0,1fr)_320px_350px_40px]"
            : "lg:grid-cols-[minmax(0,1fr)_320px_40px]"
          : panelOpen
            ? "lg:grid-cols-[minmax(0,1fr)_320px_40px] xl:grid-cols-[minmax(0,1fr)_350px_40px]"
            : "lg:grid-cols-[minmax(0,1fr)_40px]"
      }`}>
        {/* Main Chart Area */}
        <div className={`min-w-0 flex-1 ${mobileView === "chart" ? "block" : "hidden lg:block"}`}>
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
          />
        </div>

        {(orderDockOpen || mobileView === "trade") && (
          <div className={`flex h-[min(78dvh,760px)] min-h-[560px] w-full shrink-0 flex-col lg:h-[0px] lg:min-h-full ${mobileView === "trade" ? "flex" : "hidden lg:flex"}`}>
            <OrderTicket mode="dock" />
          </div>
        )}

        {/* Watchlist / portfolio side panel. Both use the same dock dimensions
            so switching tools never changes the chart width. */}
        {panelOpen ? (
          <div className={`flex h-[min(70dvh,520px)] min-h-[360px] w-full shrink-0 flex-col bg-surface-1 lg:h-[0px] lg:min-h-full lg:w-full lg:border-y lg:border-hairline ${mobileView === "watchlist" || mobileView === "portfolio" ? "flex" : "hidden lg:flex"}`}>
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
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-1">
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
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-1">
                <WorkstationNews
                  symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]}
                  activeSymbol={activeSymbol}
                  onClose={() => setActiveToolTab("watchlist")}
                  className="h-full w-full"
                />
              </div>
            ) : activeToolTab === "schema" ? (
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-1">
                <AIAnalyst chatOnly activeSymbol={activeSymbol} onClose={() => setActiveToolTab("watchlist")} />
              </div>
            ) : previewMovers ? (
              <WatchlistPreview
                movers={previewMovers}
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                className="border-0 lg:rounded-l-none"
              />
            ) : (
              <WOWSWatchlist
                watchlist={watchlistItems}
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                newsSymbols={visibleChartSymbols}
                mobileFullBleed
                hideDockStrip
                className="border-0 lg:rounded-l-none"
              />
            )}
          </div>
        ) : null}

        {/* One persistent rail owns panel navigation, exactly as it does in
            the dedicated workstation. It remains present while the panel is
            collapsed and while the order ticket is open. */}
        <div
          aria-label="Dashboard workstation tools rail"
          className="hidden h-full w-10 shrink-0 flex-col items-center justify-between rounded-r-2xl border border-hairline bg-surface-2/40 py-2 shadow-sm lg:flex"
        >
          <div className="flex flex-col items-center gap-2">
            <button type="button" onClick={() => switchDesktopTool("watchlist")} title="Watchlist" aria-label="Watchlist" className={`tap-target flex h-7 w-7 items-center justify-center rounded-md transition-colors ${panelOpen && activeToolTab === "watchlist" ? "bg-surface-2 text-gray-100 ring-1 ring-hairline" : "text-zinc-400 hover:bg-surface-2 hover:text-gray-100"}`}>
              <Bookmark className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => switchDesktopTool("alerts")} title="Price Alerts" aria-label="Price Alerts" className={`tap-target flex h-7 w-7 items-center justify-center rounded-md transition-colors ${panelOpen && activeToolTab === "alerts" ? "bg-yellow-500/10 text-yellow-400 ring-1 ring-yellow-500/20" : "text-zinc-400 hover:bg-surface-2 hover:text-yellow-400"}`}>
              <Bell className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => switchDesktopTool("portfolio")} title="Portfolio" aria-label="Portfolio" className={`tap-target flex h-7 w-7 items-center justify-center rounded-md transition-colors ${panelOpen && activeToolTab === "portfolio" ? "bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20" : "text-zinc-400 hover:bg-surface-2 hover:text-blue-400"}`}>
              <BriefcaseBusiness className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => switchDesktopTool("news")} title="News" aria-label="News" className={`tap-target flex h-7 w-7 items-center justify-center rounded-md transition-colors ${panelOpen && activeToolTab === "news" ? "bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20" : "text-zinc-400 hover:bg-surface-2 hover:text-blue-400"}`}>
              <Newspaper className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => switchDesktopTool("schema")} title="Schema AI" aria-label="Schema AI" className={`tap-target flex h-7 w-7 items-center justify-center rounded-md transition-colors ${panelOpen && activeToolTab === "schema" ? "bg-accent-ink/10 text-accent-ink ring-1 ring-accent-ink/20" : "text-zinc-400 hover:bg-surface-2 hover:text-accent-ink"}`}>
              <SchemaMark className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={openAddSymbol}
              title="Add symbol"
              aria-label="Add symbol to watchlist"
              className="tap-target flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-surface-2 hover:text-accent-ink"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <Link
              href={`/workstation${activeSymbol ? `?symbol=${encodeURIComponent(activeSymbol)}` : ''}`}
              title="Open dedicated workstation"
              aria-label="Open dedicated workstation"
              className="tap-target flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-surface-2 hover:text-gray-100"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Link>
            <div className="h-px w-5 bg-hairline" />
            <button type="button" onClick={() => setPanelOpen((open) => !open)} title={panelOpen ? "Collapse side panel" : "Expand side panel"} aria-label={panelOpen ? "Collapse side panel" : "Expand side panel"} className="tap-target flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-surface-2 hover:text-gray-100">
              {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile portrait bottom nav bar — permanent 3-item navigation */}
      <nav
        aria-label="Mobile navigation"
        className="workstation-landscape-hidden z-30 flex min-h-[50px] shrink-0 items-center justify-around rounded-none border-t border-hairline bg-surface-1/95 px-2 py-1.5 pb-safe backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => switchMobileView("chart")}
          aria-pressed={mobileView === "chart"}
          className={`flex flex-col items-center justify-center gap-1 w-20 h-11 rounded-lg transition-colors ${
            mobileView === "chart"
              ? "text-accent-ink font-semibold"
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
          className={`flex flex-col items-center justify-center gap-1 w-20 h-11 rounded-lg transition-colors ${
            mobileView === "watchlist"
              ? "text-accent-ink font-semibold"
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
          className={`flex flex-col items-center justify-center gap-1 w-20 h-11 rounded-lg transition-colors ${
            mobileView === "portfolio"
              ? "text-blue-400 font-semibold"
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
