"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import AdvancedChart from "@/components/AdvancedChart";
import WOWSWatchlist from "@/components/watchlist/WOWSWatchlist";
import WatchlistPreview from "@/components/home/WatchlistPreview";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";
import { PanelRightClose, PanelRightOpen, ListFilter } from "lucide-react";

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
  const [mobileView, setMobileView] = useState<"chart" | "watchlist">("chart");
  const stationRef = useRef<HTMLDivElement>(null);
  const [isStationFullscreen, setIsStationFullscreen] = useState(false);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsStationFullscreen(document.fullscreenElement === stationRef.current);
    };
    syncFullscreenState();
    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  // A successful watchlist removal refreshes the server props but preserves
  // this client component. Move the chart to a valid symbol instead of
  // leaving it focused on an asset that no longer appears in the list.
  useEffect(() => {
    const availableSymbols = watchlistItems.length > 0
      ? watchlistItems.map((item) => item.symbol)
      : chartSymbols;
    const stillAvailable = availableSymbols.some(
      (symbol) => symbol.toUpperCase() === activeSymbol.toUpperCase(),
    );
    if (!stillAvailable) {
      setActiveSymbol(availableSymbols[0] ?? "AAPL");
    }
  }, [activeSymbol, chartSymbols, watchlistItems]);

  const handleSelectSymbol = (symbol: string) => {
    setActiveSymbol(symbol);
    setMobileView("chart");
  };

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
    <div
      ref={stationRef}
      className={isStationFullscreen
        ? "relative flex h-full min-h-0 flex-col gap-0 bg-surface-0"
        : "relative flex flex-col gap-2"}
    >
      {/* Top toggle bar on desktop if user wants full screen chart */}
      <div className={isStationFullscreen ? "hidden" : "hidden items-center justify-end lg:flex"}>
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

      <div className={isStationFullscreen ? "hidden" : "flex items-center rounded-xl border border-hairline bg-surface-1 p-1 lg:hidden"}>
        <button
          type="button"
          onClick={() => setMobileView("chart")}
          aria-pressed={mobileView === "chart"}
          className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
            mobileView === "chart"
              ? "bg-surface-2 text-gray-100 shadow-xs"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <PanelRightOpen className="h-3.5 w-3.5 rotate-180" />
          Chart
        </button>
        <button
          type="button"
          onClick={() => setMobileView("watchlist")}
          aria-pressed={mobileView === "watchlist"}
          className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
            mobileView === "watchlist"
              ? "bg-surface-2 text-gray-100 shadow-xs"
              : "text-zinc-500 hover:text-gray-200"
          }`}
        >
          <ListFilter className="h-3.5 w-3.5" />
          Watchlist
        </button>
      </div>

      {/* Side-by-side workstation layout */}
      <div className={`grid grid-cols-1 gap-0 items-stretch lg:grid-cols-[minmax(0,1fr)_auto] ${isStationFullscreen ? "min-h-0 flex-1" : ""}`}>
        {/* Main Chart Area */}
        <div className={`min-w-0 flex-1 ${isStationFullscreen ? "h-full min-h-0" : ""} ${mobileView === "chart" ? "block" : "hidden lg:block"}`}>
          <AdvancedChart
            symbols={effectiveChartSymbols}
            connectedToWatchlist={panelOpen}
            fullscreenTargetRef={stationRef}
            onVisibleSymbolsChange={handleVisibleChartSymbolsChange}
          />
        </div>

        {/* Watchlist Side Panel (TradingView style) */}
        {panelOpen ? (
          <div className={`flex min-h-0 w-full shrink-0 flex-col lg:w-[330px] xl:w-[360px] ${isStationFullscreen ? "h-full" : "min-h-[360px] h-[min(70dvh,520px)] lg:h-auto xl:h-auto"} ${mobileView === "watchlist" ? "flex" : "hidden lg:flex"}`}>
            {previewMovers ? (
              <WatchlistPreview movers={previewMovers} />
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

    </div>
  );
}
