"use client";

import Link from "next/link";

import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import AdvancedChart from "@/components/AdvancedChart";
import OrderTicket from "@/components/trade/OrderTicket";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import WOWSWatchlist from "@/components/watchlist/WOWSWatchlist";
import WatchlistPreview from "@/components/home/WatchlistPreview";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";
import type { AssetType } from "@/lib/paper-trading/engine";
import { classifyPaperAsset } from "@/lib/watchlist/format";
import { PanelRightClose, PanelRightOpen, ListFilter, TrendingUp, ArrowLeftRight } from "lucide-react";

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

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
  const [mobileView, setMobileView] = useState<"chart" | "watchlist" | "trade">("chart");
  const stationRef = useRef<HTMLDivElement>(null);
  const [isStationFullscreen, setIsStationFullscreen] = useState(false);
  const { ticket, registerOrderDock, openTicket, syncOpenTicketInstrument } = usePaperTrading();

  const orderDockOpen = ticket.open && ticket.presentation === "dock";

  const ensureOrderTicketOpen = useCallback((side: "buy" | "sell" = "buy") => {
    const assetType: AssetType = classifyPaperAsset({ symbol: activeSymbol });
    openTicket(activeSymbol, assetType, { presentation: "dock", side });
  }, [activeSymbol, openTicket]);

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

  useEffect(() => {
    const syncFullscreenState = () => {
      const doc = document as WebkitDocument;
      setIsStationFullscreen(
        document.fullscreenElement === stationRef.current ||
        doc.webkitFullscreenElement === stationRef.current
      );
    };
    syncFullscreenState();
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("webkitfullscreenchange", syncFullscreenState);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener("webkitfullscreenchange", syncFullscreenState);
    };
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
    <div
      ref={stationRef}
      className={isStationFullscreen
        ? "relative flex h-full min-h-0 flex-col gap-0 bg-surface-0"
        : "relative flex flex-col gap-2"}
    >
      {/* Top toggle bar on desktop if user wants full screen chart */}
      <div className={isStationFullscreen ? "hidden" : "hidden items-center justify-end gap-2 lg:flex"}>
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
              <span>Hide Watchlist</span>
            </>
          ) : (
            <>
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>Show Watchlist</span>
            </>
          )}
        </button>
      </div>

      {/* Side-by-side workstation layout. The order ticket becomes a genuine
          third dock column, so opening it never floats over the chart or
          squeezes the watchlist unpredictably. */}
      <div className={`grid grid-cols-1 gap-0 items-stretch ${orderDockOpen ? "lg:grid-cols-[minmax(0,1fr)_320px_auto]" : "lg:grid-cols-[minmax(0,1fr)_auto]"} ${isStationFullscreen ? "min-h-0 flex-1" : ""}`}>
        {/* Main Chart Area */}
        <div className={`min-w-0 flex-1 ${isStationFullscreen ? "h-full min-h-0" : ""} ${mobileView === "chart" ? "block" : "hidden lg:block"}`}>
          <AdvancedChart
            symbols={effectiveChartSymbols}
            activeSymbol={activeSymbol}
            onActiveSymbolChange={(sym) => {
              if (sym && sym.toUpperCase() !== activeSymbol.toUpperCase()) {
                setActiveSymbol(sym);
              }
            }}
            connectedToWatchlist={panelOpen}
            fullscreenTargetRef={stationRef}
            onVisibleSymbolsChange={handleVisibleChartSymbolsChange}
            enableDockedTrading
          />
        </div>

        {(orderDockOpen || mobileView === "trade") && (
          <div className={`flex min-h-0 w-full shrink-0 flex-col lg:h-[0px] lg:min-h-full ${isStationFullscreen ? "h-full" : "min-h-[560px] h-[min(78dvh,760px)]"} ${mobileView === "trade" ? "flex" : "hidden lg:flex"}`}>
            <OrderTicket mode="dock" />
          </div>
        )}

        {/* Watchlist Side Panel (TradingView style) */}
        {panelOpen ? (
          <div className={`flex min-h-0 w-full shrink-0 flex-col lg:w-[330px] xl:w-[360px] ${isStationFullscreen ? "h-full" : "min-h-[360px] h-[min(70dvh,520px)] lg:h-[0px] lg:min-h-full"} ${mobileView === "watchlist" ? "flex" : "hidden lg:flex"}`}>
            {previewMovers ? (
              <WatchlistPreview
                movers={previewMovers}
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                onTogglePanel={isStationFullscreen ? () => setPanelOpen(false) : undefined}
                className={`lg:rounded-l-none ${isStationFullscreen ? "rounded-none" : ""}`}
              />
            ) : (
              <WOWSWatchlist
                watchlist={watchlistItems}
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                newsSymbols={visibleChartSymbols}
                mobileFullBleed
                onTogglePanel={isStationFullscreen ? () => setPanelOpen(false) : undefined}
                className={`lg:rounded-l-none ${isStationFullscreen ? "rounded-none" : ""}`}
              />
            )}
          </div>
        ) : isStationFullscreen ? (
          /* Keep a narrow restore rail in fullscreen so the hidden panel can
             always be brought back without reopening the chart controls. */
          <div
            aria-label="Watchlist tools"
            className="flex h-full w-11 shrink-0 flex-col items-center border-l border-hairline bg-surface-2/40 py-2 sm:w-10"
          >
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              title="Show watchlist tools"
              aria-label="Show watchlist tools"
              className="tap-target flex h-8 w-8 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-surface-2 hover:text-accent-ink"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Mobile portrait bottom nav bar — permanent 3-item navigation */}
      <nav
        aria-label="Mobile navigation"
        className={`shrink-0 z-30 flex items-center justify-around pb-safe rounded-none border-t border-hairline bg-surface-1/95 backdrop-blur-md px-2 py-1.5 min-h-[50px] lg:hidden workstation-landscape-hidden ${
          isStationFullscreen ? 'hidden' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setMobileView("chart")}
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
          onClick={() => setMobileView("watchlist")}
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
          onClick={() => {
            ensureOrderTicketOpen();
            setMobileView("trade");
          }}
          aria-pressed={mobileView === "trade"}
          className={`flex flex-col items-center justify-center gap-1 w-20 h-11 rounded-lg transition-colors ${
            mobileView === "trade"
              ? "text-blue-400 font-semibold"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <ArrowLeftRight className="h-4.5 w-4.5" />
          <span className="text-[10px] font-medium leading-none">Trade</span>
        </button>
      </nav>

    </div>
  );
}
