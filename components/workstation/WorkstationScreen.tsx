"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef, useTransition } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import WOWSWatchlist from "@/components/watchlist/WOWSWatchlist";
import WatchlistPreview from "@/components/home/WatchlistPreview";
import type { StockWithData } from "@/types/watchlist.types";
import type { Mover } from "@/lib/markets/screener";
import type { AssetType } from "@/lib/paper-trading/engine";
import { ListFilter, ArrowLeft, Maximize2, Minimize2, X, TrendingUp, Bell, Newspaper, BriefcaseBusiness, Layers, Table2 } from "lucide-react";
import SchemaMark from "@/components/SchemaMark";
import useIsMobileLandscape from "@/hooks/useIsMobileLandscape";
import { classifyPaperAsset } from "@/lib/watchlist/format";
import useIsDesktopViewport from "@/hooks/useIsDesktopViewport";
import { toChartSymbol } from "@/lib/chart-symbols";
import type { CryptoVenue } from "@/lib/market-engine/types";
import { formatNormalizedSymbol } from "@/lib/market-engine/market-resolver";
import WorkstationDockLayout from "@/components/workstation/WorkstationDockLayout";
import { OverlayContainerProvider } from "@/components/ui/overlay-container";
import WorkstationPanelBoard, { type WorkstationPanelBoardHandle } from "@/components/workstation/WorkstationPanelBoard";
import WorkstationMarketPanel from "@/components/workstation/WorkstationMarketPanel";
import type { WorkspacePanelType } from "@/lib/workstation/panel-layout";

function PanelLoading() { return <div role="status" className="grid h-full min-h-20 place-items-center text-xs text-text-muted">Loading tool…</div>; }
// Tool bundles are requested when a panel is first opened, rather than all at route entry.
const AdvancedChart = dynamic(() => import("@/components/AdvancedChart"), { ssr: false, loading: PanelLoading });
const OrderTicket = dynamic(() => import("@/components/trade/OrderTicket"), { ssr: false, loading: PanelLoading });
const AlertDialog = dynamic(() => import("@/components/alerts/AlertDialog"), { ssr: false, loading: PanelLoading });
const WorkstationNews = dynamic(() => import("@/components/watchlist/WorkstationNews"), { ssr: false, loading: PanelLoading });
const AIAnalyst = dynamic(() => import("@/components/AIAnalyst"), { ssr: false, loading: PanelLoading });
const WorkstationPortfolio = dynamic(() => import("@/components/workstation/WorkstationPortfolio"), { ssr: false, loading: PanelLoading });
const MarketToolPanel = dynamic(() => import("@/components/market-engine/MarketToolPanel"), { ssr: false, loading: PanelLoading });
const BottomTerminalDock = dynamic(() => import("@/components/trade/BottomTerminalDock"), { ssr: false, loading: PanelLoading });
const DataWindow = dynamic(() => import("@/components/charts/DataWindow"), { ssr: false, loading: PanelLoading });

type ToolTab = "watchlist" | "portfolio" | "alerts" | "news" | "schema" | "market" | "datawindow";
type MobileView = "chart" | "watchlist" | "portfolio" | "trade" | "alerts" | "news" | "schema" | "market" | "datawindow";
type LandscapeDrawer = "watchlist" | "portfolio" | "trade" | "alerts" | "news" | "schema" | "market" | "datawindow";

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

  const panelBoardRef = useRef<WorkstationPanelBoardHandle>(null);
  const [activeSymbol, setActiveSymbol] = useState<string>(initialSymbol);
  const [activeChart, setActiveChart] = useState<unknown>(null);
  const [primaryVenue, setPrimaryVenue] = useState<CryptoVenue>("okx");
  const [panelOpen, setPanelOpen] = useState(true);
  const [tapeOpen, setTapeOpen] = useState(false);
  const [activeToolTab, setActiveToolTab] = useState<ToolTab>("watchlist");
  const [mobileView, setMobileView] = useState<MobileView>("chart");
  const [landscapeDrawer, setLandscapeDrawer] = useState<LandscapeDrawer | null>(null);
  const [visitedDrawers, setVisitedDrawers] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [dismissPill, setDismissPill] = useState(false);
  const hasUserExitedFullscreenRef = useRef(false);
  const isMobileLandscape = useIsMobileLandscape();
  const isDesktop = useIsDesktopViewport();
  const workstationRootRef = useRef<HTMLDivElement>(null);
  const [chartLayoutRequest, setChartLayoutRequest] = useState<{ id: string }>();
  const { ticket, registerOrderDock, openTicket, syncOpenTicketInstrument, closeTicket } = usePaperTrading();

  const handleDesktopPanelsChange = useCallback((types: WorkspacePanelType[]) => {
    setPanelOpen(types.includes("watchlist"));
    setTapeOpen(types.includes("tape"));
  }, []);


  // Helper to ensure order ticket is open for the active symbol
  const ensureOrderTicketOpen = useCallback((side: "buy" | "sell" = "buy") => {
    const assetType: AssetType = classifyPaperAsset({ symbol: activeSymbol });
    openTicket(activeSymbol, assetType, { presentation: "dock", side });
  }, [activeSymbol, openTicket]);

  const handleSelectPrimaryVenue = useCallback((venue: CryptoVenue) => {
    setPrimaryVenue(venue);
  }, []);

  const orderDockOpen = ticket.open && ticket.presentation === "dock";

  const toggleLandscapeDrawer = useCallback((drawer: LandscapeDrawer | null) => {
    const nextDrawer = landscapeDrawer === drawer ? null : drawer;

    startTransition(() => {
      setLandscapeDrawer(nextDrawer);
      if (nextDrawer) {
        setVisitedDrawers((visited) =>
          visited[nextDrawer] ? visited : { ...visited, [nextDrawer]: true },
        );
      }
    });

    if (nextDrawer && orderDockOpen && nextDrawer !== "trade") {
      closeTicket();
    }
  }, [landscapeDrawer, orderDockOpen, closeTicket]);

  const switchMobileView = useCallback((view: MobileView, toolTab?: ToolTab) => {
    startTransition(() => {
      if (view === "trade") {
        ensureOrderTicketOpen();
      } else if (orderDockOpen) {
        closeTicket();
      }
      if (view === "watchlist" || view === "portfolio" || view === "alerts" || view === "news" || view === "schema" || view === "market" || view === "datawindow") {
        setPanelOpen(true);
      }
      setMobileView(view);
      if (toolTab) {
        setActiveToolTab(toolTab);
      }
    });
  }, [closeTicket, ensureOrderTicketOpen, orderDockOpen]);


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
    return classifyPaperAsset({ symbol: activeSymbol });
  }, [activeSymbol]);

  // Keep an existing docked order tied to the instrument currently shown on
  // the chart. This updates the ticket in place; it never opens a closed one.
  useEffect(() => {
    if (orderDockOpen) {
      syncOpenTicketInstrument(activeSymbol, activeAssetType);
    }
  }, [activeAssetType, activeSymbol, orderDockOpen, syncOpenTicketInstrument]);

  // Reset landscape drawer when phone is rotated back to portrait
  useEffect(() => {
    if (!isMobileLandscape) {
      setLandscapeDrawer(null);
    }
  }, [isMobileLandscape]);

  // Auto-switch to trade tab or drawer when docked ticket is opened, return to chart when closed
  useEffect(() => {
    if (orderDockOpen) {
      if (isMobileLandscape) {
        setLandscapeDrawer("trade");
        setVisitedDrawers((visited) =>
          visited.trade ? visited : { ...visited, trade: true },
        );
      } else if (isDesktop === false) {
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
  }, [orderDockOpen, isMobileLandscape, isDesktop, mobileView, landscapeDrawer]);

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
        if (panelBoardRef.current) panelBoardRef.current.togglePanel("watchlist");
        else setPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Track native fullscreen state across mobile browsers (syncs with Chrome/Safari fullscreen events)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const doc = document as WebkitDocument;
      const inFs = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsNativeFullscreen(inFs);
      if (!inFs && isMobileLandscape) {
        hasUserExitedFullscreenRef.current = true;
      }
    };

    handleFullscreenChange();
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
    };
  }, [isMobileLandscape]);

  // Reset user-exited and dismiss flags whenever phone rotates into landscape
  useEffect(() => {
    if (isMobileLandscape) {
      hasUserExitedFullscreenRef.current = false;
      setDismissPill(false);
    }
  }, [isMobileLandscape]);

  const toggleNativeFullscreen = useCallback(() => {
    const doc = document as WebkitDocument;
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      hasUserExitedFullscreenRef.current = true;
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    } else {
      hasUserExitedFullscreenRef.current = false;
      const el = (workstationRootRef.current ?? document.documentElement) as WebkitHTMLElement;
      if (el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: "hide" } as FullscreenOptions).catch(() => {
          el.requestFullscreen?.().catch(() => {});
        });
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    }
  }, []);

  useEffect(() => {
    const symbols = (watchlistItems.length > 0
      ? watchlistItems.map((item) => item.symbol)
      : previewMovers?.map((item) => item.symbol) ?? chartSymbols
    ).filter(Boolean);
    const handleTerminalShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target && (target.matches('input, textarea, select, button') || target.isContentEditable)) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      const key = event.key.toLowerCase();
      if (event.key === ' ') {
        if (symbols.length === 0) return;
        event.preventDefault();
        const current = symbols.findIndex((symbol) => symbol.toUpperCase() === activeSymbol.toUpperCase());
        const direction = event.shiftKey ? -1 : 1;
        const next = (Math.max(current, 0) + direction + symbols.length) % symbols.length;
        setActiveSymbol(symbols[next]);
      } else if (key === 'b' || key === 's') {
        event.preventDefault();
        ensureOrderTicketOpen(key === 'b' ? 'buy' : 'sell');
      } else if (key === 'f') {
        event.preventDefault();
        toggleNativeFullscreen();
      }
    };
    window.addEventListener('keydown', handleTerminalShortcut);
    return () => window.removeEventListener('keydown', handleTerminalShortcut);
  }, [activeSymbol, chartSymbols, ensureOrderTicketOpen, previewMovers, toggleNativeFullscreen, watchlistItems]);

  // A successful watchlist removal refreshes the server props but preserves
  // this client component. Move the chart to a valid symbol only if the current symbol was removed.
  const prevWatchlistLenRef = useRef(watchlistItems.length);
  useEffect(() => {
    if (watchlistItems.length < prevWatchlistLenRef.current) {
      const stillInList = watchlistItems.some(
        (item) => item.symbol.toUpperCase() === activeSymbol.toUpperCase(),
      );
      if (!stillInList && watchlistItems.length > 0) {
        setActiveSymbol(watchlistItems[0].symbol);
      }
    }
    prevWatchlistLenRef.current = watchlistItems.length;
  }, [watchlistItems, activeSymbol]);

  const handleSelectSymbol = useCallback((symbol: string) => {
    setActiveSymbol(symbol);
    setMobileView("chart");
    if (isDesktop === false && !isMobileLandscape && orderDockOpen) closeTicket();
  }, [closeTicket, isDesktop, isMobileLandscape, orderDockOpen]);

  const cycleWatchlist = useCallback((direction: 1 | -1) => {
    const symbols = (watchlistItems.length > 0
      ? watchlistItems.map((item) => item.symbol)
      : previewMovers?.map((item) => item.symbol) ?? chartSymbols
    ).filter(Boolean);
    if (symbols.length === 0) return;
    const current = symbols.findIndex((symbol) => symbol.toUpperCase() === activeSymbol.toUpperCase());
    const next = (Math.max(current, 0) + direction + symbols.length) % symbols.length;
    setActiveSymbol(symbols[next]);
  }, [activeSymbol, chartSymbols, previewMovers, watchlistItems]);

  const handleActiveSymbolChange = useCallback((sym: string) => {
    if (sym && sym.toUpperCase() !== activeSymbol.toUpperCase()) {
      setActiveSymbol(sym);
    }
  }, [activeSymbol]);

  // Synchronize browser URL query parameter with the active ticker symbol
  useEffect(() => {
    if (!activeSymbol || typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      const currentParam = url.searchParams.get("symbol");
      if (currentParam?.toUpperCase() !== activeSymbol.toUpperCase()) {
        url.searchParams.set("symbol", activeSymbol.toUpperCase());
        window.history.replaceState(
          window.history.state,
          "",
          `${url.pathname}?${url.searchParams.toString()}${url.hash}`,
        );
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
        const rawSymbol = params.get("symbol");
        const sym = rawSymbol ? toChartSymbol(rawSymbol) : null;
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

  // Sync ONLY if initialTargetSymbol prop changes externally (e.g. Next.js navigation)
  const prevInitialTargetRef = useRef(initialTargetSymbol);
  useEffect(() => {
    if (initialTargetSymbol && initialTargetSymbol.toUpperCase() !== prevInitialTargetRef.current?.toUpperCase()) {
      prevInitialTargetRef.current = initialTargetSymbol;
      setActiveSymbol(initialTargetSymbol.toUpperCase());
    }
  }, [initialTargetSymbol]);

  // Stable symbol list for chart — preserve natural order so tickers stay in place without moving or rearranging
  const effectiveChartSymbols = useMemo(() => {
    if (!chartSymbols || chartSymbols.length === 0) return activeSymbol ? [activeSymbol] : ["AAPL"];
    if (activeSymbol && !chartSymbols.some(s => s.toUpperCase() === activeSymbol.toUpperCase())) {
      return [activeSymbol, ...chartSymbols];
    }
    return chartSymbols;
  }, [activeSymbol, chartSymbols]);

  const [visibleChartSymbols, setVisibleChartSymbols] = useState(effectiveChartSymbols);

  useEffect(() => {
    setVisibleChartSymbols(effectiveChartSymbols);
  }, [effectiveChartSymbols]);

  const handleVisibleChartSymbolsChange = useCallback((symbols: string[]) => {
    setVisibleChartSymbols(symbols.length > 0 ? symbols : effectiveChartSymbols);
  }, [effectiveChartSymbols]);

  const mobileFullscreenPill = useMemo(() => {
    if (!isMobileLandscape || isNativeFullscreen || dismissPill) return null;
    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            hasUserExitedFullscreenRef.current = false;
            toggleNativeFullscreen();
          }}
          className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-600/95 hover:bg-blue-500 text-white text-[10.5px] font-semibold shadow-xs backdrop-blur-md border border-blue-400/30 transition-all active:scale-95 whitespace-nowrap"
        >
          <Maximize2 className="h-3 w-3 shrink-0" />
          <span>Hide browser bar (Full Screen)</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissPill(true)}
          className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-2/90 text-zinc-400 hover:text-white border border-hairline transition-colors active:scale-95 shrink-0"
          title="Dismiss"
          aria-label="Dismiss fullscreen prompt"
        >
          <X className="h-2.5 w-2.5" />
        </button>
      </div>
    );
  }, [isMobileLandscape, isNativeFullscreen, dismissPill, toggleNativeFullscreen]);

  const chartPanel = (
    <AdvancedChart
      symbols={effectiveChartSymbols}
      layoutRequest={chartLayoutRequest}
      activeSymbol={activeSymbol}
      onActiveSymbolChange={handleActiveSymbolChange}
      onActiveChartChange={setActiveChart}
      connectedToWatchlist={panelOpen}
      onVisibleSymbolsChange={handleVisibleChartSymbolsChange}
      enableDockedTrading
      isWorkstationRoute={true}
      headerCenterSlot={mobileFullscreenPill}
      onTerminalShortcut={(action) => cycleWatchlist(action === 'next-symbol' ? 1 : -1)}
      primaryVenue={primaryVenue}
      onPrimaryVenueChange={handleSelectPrimaryVenue}
      tapeOpen={tapeOpen}
      onTapeOpenChange={(open) => { if (panelBoardRef.current) panelBoardRef.current.togglePanel("tape", open); else setTapeOpen(open); }}
      renderInternalTape={isDesktop !== true}
      fullscreenTargetRef={workstationRootRef}
    />
  );

  const renderWorkspacePanel = (type: WorkspacePanelType, openChart: () => void, closePanel: () => void) => {
    const selectSymbol = (symbol: string) => { handleSelectSymbol(symbol); openChart(); };
    switch (type) {
      case "chart": return chartPanel;
      case "stock-heatmap":
      case "crypto-heatmap":
      case "screener":
      case "crypto-screener":
      case "economy": return <WorkstationMarketPanel type={type} watchlistSymbols={watchlistItems.map((item) => item.symbol)} onSelectSymbol={selectSymbol} symbol={activeSymbol} venue={primaryVenue} isCrypto={activeAssetType === "crypto"} />;
      case "watchlist": return !isAuthenticated && previewMovers?.length
        ? <WatchlistPreview movers={previewMovers} activeSymbol={activeSymbol} onSelectSymbol={selectSymbol} className="h-full rounded-none border-0" />
        : <WOWSWatchlist watchlist={watchlistItems} activeSymbol={activeSymbol} onSelectSymbol={selectSymbol} newsSymbols={visibleChartSymbols} mobileFullBleed hideDockStrip className="h-full rounded-none border-0" />;
      case "news": return <WorkstationNews symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]} activeSymbol={activeSymbol} className="h-full w-full" />;
      case "portfolio": return <WorkstationPortfolio compact activeSymbol={activeSymbol} onSelectSymbol={selectSymbol} />;
      case "market": return <MarketToolPanel symbol={activeSymbol} primaryVenue={primaryVenue} onSelectPrimaryVenue={handleSelectPrimaryVenue} />;
      case "tape": return <BottomTerminalDock symbol={activeSymbol || "BTC/USDT"} venue={primaryVenue} onVenueChange={handleSelectPrimaryVenue} compact className="h-full rounded-none border-0" />;
      case "schema": return <AIAnalyst chatOnly activeSymbol={activeSymbol} />;
      case "datawindow": return <DataWindow activeChart={activeChart} />;
      case "alerts": return <AlertDialog inline open onOpenChange={(open) => { if (!open) closePanel(); }} symbol={activeStock.symbol} company={activeStock.company} assetType={activeAssetType} />;
      default: return <WorkstationMarketPanel type={type} watchlistSymbols={watchlistItems.map((item) => item.symbol)} onSelectSymbol={selectSymbol} symbol={activeSymbol} venue={primaryVenue} isCrypto={activeAssetType === "crypto"} />;
    }
  };

  const toolsPanel = (
    <div className="relative flex h-full w-full min-h-0 flex-1 flex-col overflow-hidden rounded-none">
      {activeToolTab === "watchlist" && (
        !isAuthenticated && previewMovers && previewMovers.length > 0 ? (
          <WatchlistPreview
            movers={previewMovers}
            activeSymbol={activeSymbol}
            onSelectSymbol={(sym) => {
              handleSelectSymbol(sym);
              if (mobileView === "watchlist") setMobileView("chart");
            }}
            onTogglePanel={() => setPanelOpen(false)}
            className="h-full rounded-none border-0 sm:rounded-none"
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
            hideDockStrip
            onTogglePanel={() => setPanelOpen(false)}
            className="h-full rounded-none border-0 sm:rounded-none"
          />
        )
      )}

      {activeToolTab === "portfolio" && (
        <WorkstationPortfolio
          activeSymbol={activeSymbol}
          onSelectSymbol={handleSelectSymbol}
          onClose={() => setPanelOpen(false)}
        />
      )}

      {activeToolTab === "alerts" && (
        <div className="relative flex min-h-0 h-full flex-1 flex-col overflow-hidden rounded-none bg-[var(--neu-bg)]">
          <AlertDialog
            inline={true}
            open={true}
            onOpenChange={(open) => {
              if (!open) {
                setPanelOpen(false);
              }
            }}
            symbol={activeStock.symbol}
            company={activeStock.company}
            assetType={activeAssetType}
          />
        </div>
      )}

      {activeToolTab === "news" && (
        <div className="relative flex min-h-0 h-full flex-1 flex-col overflow-hidden rounded-none bg-surface-1">
          <WorkstationNews
            symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]}
            activeSymbol={activeSymbol}
            onClose={() => setPanelOpen(false)}
            className="h-full w-full"
          />
        </div>
      )}

      {activeToolTab === "schema" && (
        <div className="relative flex min-h-0 h-full flex-1 flex-col overflow-hidden rounded-none bg-surface-1">
          <AIAnalyst
            chatOnly={true}
            activeSymbol={activeSymbol}
            onClose={() => setPanelOpen(false)}
          />
        </div>
      )}

      {activeToolTab === "market" && (
        <div className="relative flex min-h-0 h-full flex-1 flex-col overflow-hidden rounded-none bg-surface-1">
          <MarketToolPanel
            symbol={activeSymbol}
            primaryVenue={primaryVenue}
            onSelectPrimaryVenue={handleSelectPrimaryVenue}
            onClose={() => setPanelOpen(false)}
          />
        </div>
      )}

      {activeToolTab === "datawindow" && (
        <div className="relative flex min-h-0 h-full flex-1 flex-col overflow-hidden rounded-none bg-[var(--neu-bg)]">
          <DataWindow
            activeChart={activeChart}
            onClose={() => setPanelOpen(false)}
          />
        </div>
      )}
    </div>
  );


  return (
    <OverlayContainerProvider><div
      ref={workstationRootRef}
      className={`relative flex h-full min-h-0 w-full flex-col workstation-landscape-row gap-0 bg-surface-0 overflow-hidden ${
        isMobileLandscape ? 'flex-row' : ''
      }`}
    >

      {/* Main workstation area (chart + desktop panels) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-0 overflow-hidden lg:flex">
        {isDesktop === null ? <div role="status" className="grid h-full min-h-0 flex-1 place-items-center text-xs text-text-muted">Preparing workspace…</div> : isDesktop === true ? <>
          <WorkstationPanelBoard ref={panelBoardRef} activeSymbol={activeSymbol} renderPanel={renderWorkspacePanel} onPanelsChange={handleDesktopPanelsChange} onPresetApply={(preset) => { if (preset === "markets") setChartLayoutRequest({ id: "2-rows" }); }}
            orderTicket={orderDockOpen ? <div className="h-full min-h-0 w-[320px] shrink-0 border-l border-[var(--neu-rim-dark)]"><OrderTicket mode="dock" /></div> : null}
            controls={<button type="button" onClick={toggleNativeFullscreen} title={isNativeFullscreen ? "Exit fullscreen" : "Fullscreen workspace"} aria-label={isNativeFullscreen ? "Exit fullscreen" : "Fullscreen workspace"} className="rounded p-1.5 text-text-muted hover:text-blue-500">{isNativeFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}</button>}
          />
        </> : <WorkstationDockLayout
          chart={chartPanel}
          chartClassName={`min-w-0 flex-1 h-full min-h-0 overflow-hidden ${mobileView === "chart" ? "block" : "hidden lg:block"} workstation-landscape-block ${
            isMobileLandscape ? 'block' : ''
          }`}
          tools={toolsPanel}
          toolsOpen={panelOpen}
          toolsClassName={`min-h-0 min-w-0 w-full shrink-0 flex-col h-full overflow-hidden rounded-none ${
            mobileView === "watchlist" || mobileView === "portfolio" || mobileView === "alerts" || mobileView === "news" || mobileView === "schema" || mobileView === "market" || mobileView === "datawindow"
              ? "flex"
              : "hidden lg:flex"
          } workstation-landscape-hidden ${isMobileLandscape ? 'hidden' : ''}`}
          tape={(
              <BottomTerminalDock
                symbol={activeSymbol || "BTC/USDT"}
                venue={primaryVenue}
                onVenueChange={handleSelectPrimaryVenue}
                onClose={() => setTapeOpen(false)}
                compact
                className="h-full rounded-none border-0"
              />
            )}
          tapeOpen={false}
          tapeHeaderExtra={
            <div className="flex items-center gap-1.5 ml-1">
              <span className="text-[10px] px-2 py-0.5 rounded-md font-mono font-bold neu-inset-sm text-text-primary border border-[var(--neu-rim-dark)]">
                {formatNormalizedSymbol(activeSymbol || "BTC/USDT")}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border text-positive bg-emerald-500/10 border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                <span>Live</span>
              </span>
            </div>
          }
          desktop={isDesktop}
          orderTicket={
            (orderDockOpen || mobileView === "trade") ? (
              <div className={`flex min-h-0 h-full w-full shrink-0 flex-col lg:w-[320px] ${mobileView === "trade" ? "flex" : "hidden lg:flex"} workstation-landscape-hidden ${
                isMobileLandscape ? 'hidden' : ''
              }`}>
                <OrderTicket mode="dock" />
              </div>
            ) : null
          }
        />}
      </div>

      {/* Mobile Landscape Co-existing Side Panel */}
      {Object.keys(visitedDrawers).length > 0 && (
        <div
          aria-label={`Mobile landscape ${landscapeDrawer ?? 'tool'} tool`}
          className={`flex-col h-full min-h-0 overflow-hidden w-[min(280px,calc(100vw-200px))] shrink-0 border-l border-[var(--neu-rim-dark)] neu-surface z-20 ${
            landscapeDrawer
              ? (isMobileLandscape ? 'flex' : 'hidden workstation-landscape-flex')
              : 'hidden'
          }`}
        >
          {visitedDrawers["watchlist"] && (
            <div className={landscapeDrawer === "watchlist" ? "flex flex-col h-full min-h-0" : "hidden"}>
              <div className="flex h-8 sm:h-9 items-center justify-between border-b border-[var(--neu-rim-dark)] px-3 bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] shrink-0">
                <span className="text-xs font-bold text-gray-200">Watchlist</span>
                <button
                  type="button"
                  onClick={() => toggleLandscapeDrawer(null)}
                  className="neu-btn rounded-lg p-1 text-zinc-400 hover:text-gray-100 transition-colors cursor-pointer"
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
                    onSelectSymbol={handleSelectSymbol}
                    onTogglePanel={() => toggleLandscapeDrawer(null)}
                    className="rounded-none border-0 h-full"
                  />
                ) : (
                  <WOWSWatchlist
                    watchlist={watchlistItems}
                    activeSymbol={activeSymbol}
                    onSelectSymbol={handleSelectSymbol}
                    newsSymbols={visibleChartSymbols}
                    mobileFullBleed
                    hideDockStrip={true}
                    onTogglePanel={() => toggleLandscapeDrawer(null)}
                    className="rounded-none border-0 h-full"
                  />
                )}
              </div>
            </div>
          )}

          {visitedDrawers["trade"] && (
            <div className={landscapeDrawer === "trade" ? "flex h-full min-h-0 flex-col" : "hidden"}>
              <OrderTicket mode="dock" />
            </div>
          )}

          {visitedDrawers["portfolio"] && (
            <div className={landscapeDrawer === "portfolio" ? "flex h-full min-h-0 flex-col" : "hidden"}>
              <WorkstationPortfolio
                compact
                activeSymbol={activeSymbol}
                onSelectSymbol={handleSelectSymbol}
                onClose={() => toggleLandscapeDrawer(null)}
              />
            </div>
          )}

          {visitedDrawers["alerts"] && (
            <div className={landscapeDrawer === "alerts" ? "flex h-full min-h-0 flex-col" : "hidden"}>
              <AlertDialog
                inline={true}
                open={true}
                onOpenChange={(open) => { if (!open) toggleLandscapeDrawer(null); }}
                symbol={activeStock.symbol}
                company={activeStock.company}
                assetType={activeAssetType}
              />
            </div>
          )}

          {visitedDrawers["news"] && (
            <div className={landscapeDrawer === "news" ? "flex h-full min-h-0 flex-col overflow-hidden" : "hidden"}>
              <WorkstationNews
                symbols={visibleChartSymbols.length ? visibleChartSymbols : [activeSymbol]}
                activeSymbol={activeSymbol}
                onClose={() => toggleLandscapeDrawer(null)}
                className="h-full w-full"
              />
            </div>
          )}

          {visitedDrawers["schema"] && (
            <div className={landscapeDrawer === "schema" ? "flex h-full min-h-0 flex-col" : "hidden"}>
              <AIAnalyst
                chatOnly={true}
                activeSymbol={activeSymbol}
                onClose={() => toggleLandscapeDrawer(null)}
              />
            </div>
          )}

          {visitedDrawers["market"] && (
            <div className={landscapeDrawer === "market" ? "flex h-full min-h-0 flex-col" : "hidden"}>
              <MarketToolPanel
                symbol={activeSymbol}
                primaryVenue={primaryVenue}
                onSelectPrimaryVenue={handleSelectPrimaryVenue}
                onClose={() => toggleLandscapeDrawer(null)}
              />
            </div>
          )}

          {visitedDrawers["datawindow"] && (
            <div className={landscapeDrawer === "datawindow" ? "flex h-full min-h-0 flex-col" : "hidden"}>
              <DataWindow
                activeChart={activeChart}
                onClose={() => toggleLandscapeDrawer(null)}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile Landscape Right-Side Vertical Action Rail */}
      <aside
        aria-label="Mobile landscape workstation tools"
        className={`flex-col items-center justify-between w-11 shrink-0 h-full border-l border-[var(--neu-rim-dark)] neu-surface py-2 z-40 ${
          isMobileLandscape ? 'flex' : 'hidden workstation-landscape-flex'
        }`}
      >
        <div className="flex flex-col gap-1.5 w-full px-1">
          {/* Back to Dashboard */}
          <Link
            href="/dashboard"
            className="neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-gray-100 transition-all"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </Link>
        </div>

        <div className="flex flex-col gap-1.5 w-full px-1">
          {/* Main Chart Toggle */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer(null)}
            title="Chart"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              !landscapeDrawer
                ? "neu-btn-active text-gray-100 font-semibold"
                : "text-zinc-500 hover:text-gray-100"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Watchlist Drawer */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("watchlist")}
            title="Watchlist"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "watchlist"
                ? "neu-btn-active text-accent-ink font-semibold"
                : "text-zinc-500 hover:text-gray-100"
            }`}
          >
            <ListFilter className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("portfolio")}
            title="Portfolio"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "portfolio"
                ? "neu-btn-active text-blue-400 font-semibold"
                : "text-zinc-500 hover:text-blue-400"
            }`}
          >
            <BriefcaseBusiness className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Alerts Drawer */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("alerts")}
            title="Price Alerts"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "alerts"
                ? "neu-btn-active text-yellow-400 font-semibold"
                : "text-zinc-500 hover:text-yellow-400"
            }`}
          >
            <Bell className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Data Window Drawer */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("datawindow")}
            title="Data Window"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "datawindow"
                ? "neu-btn-active text-emerald-400 font-semibold"
                : "text-zinc-500 hover:text-emerald-400"
            }`}
          >
            <Table2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle News Drawer */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("news")}
            title="News"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "news"
                ? "neu-btn-active text-blue-400 font-semibold"
                : "text-zinc-500 hover:text-blue-400"
            }`}
          >
            <Newspaper className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Schema AI Drawer */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("schema")}
            title="Schema AI"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "schema"
                ? "neu-btn-active text-accent-ink font-semibold"
                : "text-zinc-500 hover:text-accent-ink"
            }`}
          >
            <SchemaMark className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Toggle Market Depth & Venues Drawer */}
          <button
            type="button"
            onClick={() => toggleLandscapeDrawer("market")}
            title="Market Depth & Venues"
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              landscapeDrawer === "market"
                ? "neu-btn-active text-indigo-400 font-semibold"
                : "text-zinc-500 hover:text-indigo-400"
            }`}
          >
            <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-1 w-full px-1">
          {/* Bottom: Native Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleNativeFullscreen}
            title={isNativeFullscreen ? "Exit Fullscreen" : "Full Screen (Hide browser URL bar)"}
            aria-label={isNativeFullscreen ? "Exit Fullscreen" : "Full Screen (Hide browser URL bar)"}
            className={`neu-btn tap-target flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
              isNativeFullscreen
                ? "neu-btn-active text-blue-400"
                : "text-zinc-400 hover:text-accent-ink"
            }`}
          >
            {isNativeFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile portrait bottom nav bar — permanent navigation with Alerts and News */}
      <nav
        aria-label="Mobile navigation"
        className={`sticky bottom-0 shrink-0 z-30 grid grid-cols-7 items-center pb-safe rounded-none border-t border-[var(--neu-rim-dark)] neu-surface backdrop-blur-md px-1 py-1.5 min-h-[52px] lg:hidden workstation-landscape-hidden ${
          isMobileLandscape ? 'hidden' : ''
        }`}
      >
        <Link
          href="/dashboard"
          className="neu-btn flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-zinc-500 transition-all hover:text-gray-100"
          title="Back to Dashboard"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">Back</span>
        </Link>
        <button
          type="button"
          onClick={() => switchMobileView("chart")}
          aria-pressed={mobileView === "chart"}
          className={`flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
            mobileView === "chart"
              ? "neu-btn-active text-accent-ink font-semibold"
              : "neu-btn text-zinc-500 hover:text-gray-200"
          }`}
        >
          <TrendingUp className="h-4 w-4 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">Chart</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("watchlist", "watchlist")}
          aria-pressed={mobileView === "watchlist"}
          className={`flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
            mobileView === "watchlist"
              ? "neu-btn-active text-accent-ink font-semibold"
              : "neu-btn text-zinc-500 hover:text-gray-200"
          }`}
        >
          <ListFilter className="h-4 w-4 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">Watchlist</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("portfolio", "portfolio")}
          aria-pressed={mobileView === "portfolio"}
          className={`flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
            mobileView === "portfolio"
              ? "neu-btn-active text-blue-400 font-semibold"
              : "neu-btn text-zinc-500 hover:text-blue-400"
          }`}
        >
          <BriefcaseBusiness className="h-4 w-4 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">Portfolio</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("alerts", "alerts")}
          aria-pressed={mobileView === "alerts"}
          className={`flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
            mobileView === "alerts"
              ? "neu-btn-active text-yellow-400 font-semibold"
              : "neu-btn text-zinc-500 hover:text-yellow-400"
          }`}
        >
          <Bell className="h-4 w-4 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">Alerts</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("news", "news")}
          aria-pressed={mobileView === "news"}
          className={`flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
            mobileView === "news"
              ? "neu-btn-active text-blue-400 font-semibold"
              : "neu-btn text-zinc-500 hover:text-blue-400"
          }`}
        >
          <Newspaper className="h-4 w-4 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">News</span>
        </button>
        <button
          type="button"
          onClick={() => switchMobileView("schema", "schema")}
          aria-pressed={mobileView === "schema"}
          className={`flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
            mobileView === "schema"
              ? "neu-btn-active text-accent-ink font-semibold"
              : "neu-btn text-zinc-500 hover:text-gray-200"
          }`}
        >
          <SchemaMark className="h-4 w-4 shrink-0 text-current" />
          <span className="max-w-full truncate px-0.5 text-[8px] font-medium leading-none">Schema</span>
        </button>
      </nav>


    </div></OverlayContainerProvider>
  );
}
