'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped charting-library API */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import Link from 'next/link';
import { Maximize2, Minimize2, Layers, RotateCcw, ChartCandlestick, ChartLine, ChartArea, Activity } from 'lucide-react';
import ChartPane, { type ScaleReport, type ChartPaneHandle } from '@/components/charts/ChartPane';
import ChartTradeOverlay from '@/components/charts/ChartTradeOverlay';
import BottomTerminalDock from '@/components/trade/BottomTerminalDock';
import type { CryptoVenue } from '@/lib/market-engine/types';
import { detectCryptoVenueAndSymbol } from '@/lib/stream/symbols';
import { IndicatorModal } from '@/components/charts/IndicatorModal';
import LayoutPicker from '@/components/charts/LayoutPicker';
import {
  layoutById,
  primaryLayout,
  stackedLayout,
  templateAreas,
  templateDimensions,
  SLOTS,
  type ChartLayout,
} from '@/lib/chart-layouts';
import { RangeSync } from '@/lib/chart-sync';
import { TradingViewCrosshairSyncEngine } from '@/lib/tradingview-crosshair-sync';
import useResolvedTheme from '@/hooks/useResolvedTheme';
import { useTheme } from 'next-themes';
import useLiveSymbolStatus from '@/hooks/useLiveSymbolStatus';
import useIsDesktopViewport from '@/hooks/useIsDesktopViewport';
import useDeviceTier, { DEFAULT_PANES } from '@/hooks/useDeviceTier';
import useIsMobileLandscape from '@/hooks/useIsMobileLandscape';
import { chartMetrics } from '@/lib/chart-metrics';
import { toast } from 'sonner';
import WorkspaceMenu from '@/components/charts/WorkspaceMenu';
import type { ChartWorkspaceState, WorkspacePaneState } from '@/lib/chart-workspaces';
import { UDFDatafeed } from '@/lib/udf-datafeed';

/** Fallback when no symbol list is supplied — see the `symbols` prop. */
const DEFAULT_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'BTCUSD', 'ETHUSD'];

/**
 * A range and the candle size that suits it, the way a terminal pairs them.
 *
 * The old buttons were resolutions wearing range labels: `1D` meant daily
 * candles, not one day of data, so picking it on a chart already showing years
 * changed the candles and nothing else. TradingView pairs the two, and so does
 * this — one button sets both.
 *
 * `days` is the opening view only. Scrolling past it pages older bars in; how
 * far back that can go is the provider's business, not this table's — see
 * `maxHistorySeconds` in lib/udf-datafeed.ts.
 */
const TIMEFRAMES = [
  { label: '5y', resolution: 'W', days: 1825 },
  { label: '1y', resolution: 'D', days: 365 },
  { label: '3m', resolution: '60', days: 90 },
  { label: '1m', resolution: '30', days: 30 },
  { label: '5d', resolution: '5', days: 5 },
  { label: '1d', resolution: '1', days: 1 },
];

/** Opens on a year of daily candles — the view that pans without touching the network. */
const DEFAULT_TIMEFRAME = TIMEFRAMES[1];

const CHART_STYLES = [
  { label: 'Candles', value: 1, icon: ChartCandlestick },
  { label: 'Line', value: 2, icon: ChartLine },
  { label: 'Area', value: 3, icon: ChartArea },
];

const DEFAULT_STORAGE_KEY = 'wows:multi-chart';

/**
 * The visitor's own layout choice.
 *
 * Tolerates the pane count this key used to hold, so an existing preference
 * becomes that count's default arrangement rather than being discarded.
 */
function readStoredLayout(key: string): ChartLayout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const byId = layoutById(raw);
    if (byId) return byId;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 1 && n <= 8 ? primaryLayout(n) : null;
  } catch {
    // Storage disabled (Safari private mode, embedded webviews) — the choice
    // simply stops surviving a reload.
    return null;
  }
}

function writeStoredLayout(key: string, id: string): void {
  try { window.localStorage.setItem(key, id); } catch { /* see readStoredLayout */ }
}

interface AdvancedChartProps {
  /**
   * Symbols to open, one per pane, in order.
   *
   * Supplied by the dashboard: the signed-in visitor's watchlist, or the day's
   * most-active symbols for everyone else. The list also caps the grid — three
   * symbols means three panes, never three charts and five duplicates.
   */
  symbols?: string[];
  /**
   * Panes to open before the visitor chooses. The dashboard leaves this at four
   * because its symbol list is a feed it happens to be showing; the compare
   * page passes its symbol count, because there every symbol was asked for by
   * name and showing three of four would be dropping one.
   */
  defaultPanes?: number;
  /**
   * Where the layout choice is remembered. Separate keys keep pages from
   * overwriting each other — a two-pane choice on the dashboard should not
   * silently hide half of a four-symbol comparison.
   */
  storageKey?: string;
  /** Header label. */
  title?: string;
  /**
   * Connect the chart's right edge to a docked watchlist panel. The chart keeps
   * its left-side rounding while the shared desktop seam stays square.
   */
  connectedToWatchlist?: boolean;
  /** Optional parent element to fullscreen when the chart is embedded in a workstation. */
  fullscreenTargetRef?: RefObject<HTMLElement | null>;
  /** Reports the exact symbols currently rendered in the visible chart panes. */
  onVisibleSymbolsChange?: (symbols: string[]) => void;
  /**
   * What a viewport too narrow to place panes side by side should do.
   *
   * `collapse` shows the first chart only, which suits a dashboard where the
   * grid is a convenience. `stack` keeps every chart at full width, one per
   * row, which is the only honest option where the comparison is the page.
   */
  narrowBehaviour?: 'collapse' | 'stack';
  /** Only the dashboard workstation owns a dock column. */
  enableDockedTrading?: boolean;
  /** Whether the chart is rendered inside the dedicated /workstation route */
  isWorkstationRoute?: boolean;
  /** Externally controlled active symbol */
  activeSymbol?: string;
  /** Notifies parent when the active symbol or active pane changes */
  onActiveSymbolChange?: (symbol: string) => void;
  /** Primary venue for live crypto streaming */
  primaryVenue?: CryptoVenue;
  /** Callback when primary venue changes in docked tools */
  onPrimaryVenueChange?: (venue: CryptoVenue) => void;
  /** Optional slot rendered between the ticker indicator and chart controls in the header */
  headerCenterSlot?: React.ReactNode;
  /** Terminal navigation forwarded from shortcuts pressed inside chart iframes. */
  onTerminalShortcut?: (action: 'next-symbol' | 'previous-symbol') => void;
  /** Optional controlled state used when the workstation owns the tape dock. */
  tapeOpen?: boolean;
  /** Notifies the workstation when the Tape toolbar button is toggled. */
  onTapeOpenChange?: (open: boolean) => void;
  /** False when the tape is rendered by an outer dock layout. */
  renderInternalTape?: boolean;
  /** Notifies parent when active chart API instance changes */
  onActiveChartChange?: (chart: any, widget: any) => void;
}

const AdvancedChart = ({
  symbols,
  defaultPanes = DEFAULT_PANES,
  storageKey = DEFAULT_STORAGE_KEY,
  fullscreenTargetRef,
  onVisibleSymbolsChange,
  narrowBehaviour = 'collapse',
  enableDockedTrading = false,
  isWorkstationRoute = false,
  activeSymbol: controlledActiveSymbol,
  onActiveSymbolChange,
  primaryVenue: controlledPrimaryVenue = 'okx',
  onPrimaryVenueChange,
  headerCenterSlot,
  onTerminalShortcut,
  tapeOpen: controlledTapeOpen,
  onTapeOpenChange,
  renderInternalTape = true,
  onActiveChartChange,
}: AdvancedChartProps) => {
  const paneSymbols = symbols?.length ? symbols : DEFAULT_SYMBOLS;
  const symbolsKey = paneSymbols.join(',');


  const [timeframe, setTimeframe] = useState(DEFAULT_TIMEFRAME);
  const [timeframeVersion, setTimeframeVersion] = useState(0);
  const [chartStyle, setChartStyle] = useState(1);
  const [activeIndex, setActiveIndex] = useState(0);
  const [layout, setLayout] = useState<ChartLayout | null>(null);
  const [syncSymbol, setSyncSymbol] = useState(false);
  const [syncInterval, setSyncInterval] = useState(false);
  const [syncCrosshairs, setSyncCrosshairs] = useState(true);
  const [syncTime, setSyncTime] = useState(true);
  const [syncDateRange, setSyncDateRange] = useState(true);
  const [intervalOverrides, setIntervalOverrides] = useState<Record<number, typeof TIMEFRAMES[number]>>({});
  const [maximized, setMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [internalTapeOpen, setInternalTapeOpen] = useState(false);
  const [tapeHeight, setTapeHeight] = useState<'compact' | 'standard' | 'tall'>('standard');
  const [internalPrimaryVenue, setInternalPrimaryVenue] = useState<CryptoVenue>(controlledPrimaryVenue);

  useEffect(() => {
    setInternalPrimaryVenue(controlledPrimaryVenue);
  }, [controlledPrimaryVenue]);

  const effectivePrimaryVenue = onPrimaryVenueChange ? controlledPrimaryVenue : internalPrimaryVenue;

  const handlePrimaryVenueChange = (newVenue: CryptoVenue) => {
    setInternalPrimaryVenue(newVenue);
    onPrimaryVenueChange?.(newVenue);
  };
  const [workspaceChangeVersion, setWorkspaceChangeVersion] = useState(0);
  const restoringWorkspaceRef = useRef(false);
  const restoreGenerationRef = useRef(0);
  const restoreTimerRef = useRef<number | null>(null);
  const pendingWorkspacePanesRef = useRef(new Map<number, Record<string, unknown>>());
  const preservedWorkspacePanesRef = useRef(new Map<number, WorkspacePaneState>());

  const rootRef = useRef<HTMLDivElement>(null);
  const paneHandlesRef = useRef(new Map<number, ChartPaneHandle>());
  const paneRefCallbacks = useMemo(
    () => SLOTS.map((_, index) => (handle: ChartPaneHandle | null) => {
      if (handle) paneHandlesRef.current.set(index, handle);
      else paneHandlesRef.current.delete(index);
    }),
    [],
  );

  const theme = useResolvedTheme();
  const { setTheme, resolvedTheme } = useTheme();
  const desktop = useIsDesktopViewport();
  const isMobileLandscape = useIsMobileLandscape();
  const ceiling = useDeviceTier();

  const isDark = (theme ?? resolvedTheme) === 'dark';
  const handleToggleTheme = useCallback(() => {
    const nextTheme = (theme === 'dark' || resolvedTheme === 'dark') ? 'light' : 'dark';
    setTheme(nextTheme);
  }, [theme, resolvedTheme, setTheme]);


  /**
   * One datafeed for the whole grid, created in an effect rather than in render
   * so StrictMode's double-invoke cannot leave an orphan holding subscriptions.
   * Panes are not rendered until it exists.
   */
  const [datafeed, setDatafeed] = useState<UDFDatafeed | null>(null);

  const showTape = controlledTapeOpen ?? internalTapeOpen;
  const setTapeOpen = useCallback((open: boolean) => {
    if (controlledTapeOpen === undefined) setInternalTapeOpen(open);
    onTapeOpenChange?.(open);
  }, [controlledTapeOpen, onTapeOpenChange]);
  useEffect(() => {
    const df = new UDFDatafeed('/api/tradingview');
    setDatafeed(df);
    chartMetrics.markChartMount();
    return () => {
      // Cancels every poll, subscription and in-flight request the panes cannot
      // reach themselves.
      df.destroy();
      setDatafeed(null);
    };
  }, []);

  /** Most panes this visitor can be offered: the device ceiling, bounded by how many symbols exist. */
  const maxPanes = Math.min(ceiling ?? 1, paneSymbols.length, 8);
  const canSplit = desktop === true && maxPanes > 1;

  /**
   * How `count` panes should be arranged *here*, given the viewport.
   *
   * Every path that sets a layout goes through this, and that is the point.
   * The automatic downgrade used to call `primaryLayout` directly, which always
   * returns a side-by-side arrangement — so a phone that had correctly stacked
   * three charts silently ended up with two of them across a 390px screen the
   * moment the frame probe fired. A pane count and an arrangement are different
   * decisions, and only one of them is the probe's to make.
   */
  const arrange = useCallback(
    (count: number): ChartLayout => (
      desktop === false && narrowBehaviour === 'stack'
        ? stackedLayout(count)
        : primaryLayout(count)
    ),
    [desktop, narrowBehaviour],
  );

  // Resolves the layout, and re-resolves it whenever the viewport class or the
  // device ceiling changes.
  //
  // Deliberately not a run-once effect. Gating the grid only at mount meant a
  // window dragged narrow — or a tablet rotated to portrait — kept whatever
  // grid it was built with, leaving eight unreadable charts on a phone-width
  // screen. The viewport is not a fact established at startup.
  useEffect(() => {
    if (desktop === null || ceiling === null) return;

    // Below desktop width the panes cannot sit beside each other, and the
    // choice is deliberately not persisted: this is the viewport talking, not
    // the visitor. Widening the window restores whatever they actually picked.
    if (!desktop) {
      setLayout(narrowBehaviour === 'stack'
        ? arrange(Math.min(defaultPanes, maxPanes))
        : primaryLayout(1));
      return;
    }

    const stored = readStoredLayout(storageKey);
    const wanted = stored ?? arrange(Math.min(defaultPanes, maxPanes));
    setLayout(wanted.count <= maxPanes ? wanted : arrange(maxPanes));
  }, [desktop, ceiling, maxPanes, defaultPanes, storageKey, narrowBehaviour, arrange]);

  const visible = layout?.count ?? 1;
  const isSplit = visible > 1;
  const isMultiChart = isSplit && !maximized;

  /**
   * Per-pane symbol changes made from the shared picker, by pane index.
   *
   * The pane's own header search can change its symbol too; this only records
   * what the strip above did, so the grid's default assignment stays intact for
   * every pane the user has not touched.
   */
  const [overrides, setOverrides] = useState<Record<number, string>>({});

  // When external symbols prop changes (e.g. watchlist item selected), reset overrides for activeIndex
  const prevFirstSymbolRef = useRef(paneSymbols[0]);
  useEffect(() => {
    if (paneSymbols[0] && paneSymbols[0] !== prevFirstSymbolRef.current) {
      prevFirstSymbolRef.current = paneSymbols[0];
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[activeIndex];
        return next;
      });
    }
  }, [paneSymbols, activeIndex]);

  // When the controlled symbol genuinely changes, move the selected pane to it.
  //
  // Do not also run this merely because `activeIndex` changed. Pane activation
  // updates the parent and child in separate React commits; treating the old
  // controlled value as a fresh command during that gap made the newly selected
  // pane flash back to the previously active symbol (and could race two
  // `setSymbol` calls inside TradingView).
  const previousControlledSymbolRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!controlledActiveSymbol) {
      previousControlledSymbolRef.current = controlledActiveSymbol;
      return;
    }

    const previous = previousControlledSymbolRef.current;
    previousControlledSymbolRef.current = controlledActiveSymbol;
    if (previous?.toUpperCase() === controlledActiveSymbol.toUpperCase()) return;

    setOverrides((prev) => {
      if (syncSymbol) {
        const next: Record<number, string> = { ...prev };
        for (let i = 0; i < visible; i++) next[i] = controlledActiveSymbol;
        return next;
      }
      if (prev[activeIndex]?.toUpperCase() === controlledActiveSymbol.toUpperCase()) return prev;
      return { ...prev, [activeIndex]: controlledActiveSymbol };
    });
  }, [controlledActiveSymbol, activeIndex, syncSymbol, visible]);

  const shownSymbols = useMemo(
    () => paneSymbols.slice(0, visible).map((s, i) => overrides[i] ?? s),
    // `symbolsKey` stands in for `paneSymbols`, which is a new array on every
    // render of the server component above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [symbolsKey, visible, overrides],
  );

  // Responsive collapse and a lower device ceiling can reduce the pane count
  // without going through `chooseLayout`. Keep the
  // selected pane inside the rendered range or Focus/Replay/Indicators would
  // target a missing handle and maximizing could render an entirely blank grid.
  useEffect(() => {
    if (activeIndex < visible) return;
    const nextIndex = Math.max(0, visible - 1);
    setActiveIndex(nextIndex);
    const nextSymbol = shownSymbols[nextIndex];
    if (nextSymbol) onActiveSymbolChange?.(nextSymbol);
  }, [activeIndex, onActiveSymbolChange, shownSymbols, visible]);

  useEffect(() => {
    onVisibleSymbolsChange?.(shownSymbols);
  }, [onVisibleSymbolsChange, shownSymbols]);

  // Warming every pane's symbol in one burst is not only a latency win.
  // `lib/live-ticks.ts` rebuilds its EventSource whenever the symbol set
  // changes, debounced by 250ms, and each pane's own `subscribeBars` fires only
  // after that pane has resolved its symbol and loaded history — seconds apart.
  // Left alone, eight panes would tear the shared connection down and rebuild it
  // eight times, dropping ticks for every pane each time. Subscribing here puts
  // the whole set inside one debounce window.
  //
  // Capped at four because `prefetch` pulls a full history window per symbol,
  // and eight at once is a bandwidth and memory spike on exactly the machines a
  // large grid already asks a lot of. The rest load on demand.
  useEffect(() => {
    if (!datafeed || layout === null) return;

    // Every symbol on screen, in one pass, before anything else. This is what
    // puts the whole set inside `live-ticks`'s single 250ms debounce window, so
    // the shared EventSource opens once already carrying all of them. Warming
    // only some of them measured four connections opened and three torn down
    // for an eight-pane grid, each teardown dropping ticks for the panes
    // already connected. It also releases symbols the grid no longer shows.
    datafeed.retainLiveWarm(shownSymbols);

    // History is the expensive half — a full window per symbol — so only the
    // first few panes get a head start and the rest load on demand.
    for (const s of shownSymbols.slice(0, 4)) datafeed.prefetch(s, timeframe.resolution);
    // Track the rendered symbol array so a pane override also releases the old
    // warm subscription and opens the new symbol promptly. A resolution change
    // needs a new history key, so warm that key too; the datafeed deduplicates
    // this with ChartPane's own request.
  }, [datafeed, shownSymbols, layout, timeframe.resolution]);

  // ── Synced zoom and pan ────────────────────────────────────────────────────
  const chartsRef = useRef(new Map<number, any>());

  /**
   * The follow engine. All of the ordering — echoes, coalescing, learning which
   * panes cannot follow — lives in `lib/chart-sync.ts`, where it can be tested
   * against a clock this file does not have to fake.
   *
   * Built in an effect and replaced rather than revived, exactly as the datafeed
   * above is, and for the same reason: StrictMode mounts, unmounts and mounts
   * again, so anything created once and destroyed in a cleanup is destroyed for
   * good. Holding it in `useState` cost an afternoon — the panes re-attached to
   * an engine that had already been shut down, and every pane sat perfectly
   * still while the one being dragged moved alone.
   */
  const [sync, setSync] = useState<RangeSync | null>(null);
  useEffect(() => {
    const engine = new RangeSync();
    setSync(engine);
    return () => {
      engine.destroy();
      setSync(null);
    };
  }, []);

  useEffect(() => {
    sync?.setSyncOptions({ syncTime, syncDateRange });
  }, [sync, syncTime, syncDateRange]);

  // Every belief the engine holds is about a series that no longer exists once
  // the timeframe or the symbol set changes — including which panes had run out
  // of history, since that answer is per resolution.
  useEffect(() => { sync?.reset(); }, [sync, timeframe, shownSymbols, timeframeVersion, intervalOverrides]);

  // ── Synced Crosshair Engine (TradingView native crosshair pipeline) ────────
  const [crosshairSync, setCrosshairSync] = useState<TradingViewCrosshairSyncEngine | null>(null);
  useEffect(() => {
    const engine = new TradingViewCrosshairSyncEngine({
      syncTime: true,
      syncPrice: true,
      enableCrossTabSync: true,
    });
    setCrosshairSync(engine);
    return () => {
      engine.destroy();
      setCrosshairSync(null);
    };
  }, []);

  useEffect(() => {
    if (!crosshairSync) return;
    crosshairSync.setEnabled(syncCrosshairs);
    for (const [index, chart] of chartsRef.current.entries()) {
      const widget = paneHandlesRef.current.get(index)?.getWidget();
      crosshairSync.attach(index, chart, widget);
    }
  }, [crosshairSync, syncCrosshairs]);

  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const onActiveChartChangeRef = useRef(onActiveChartChange);
  onActiveChartChangeRef.current = onActiveChartChange;

  const handleReady = useCallback((index: number, chart: any) => {
    chartsRef.current.set(index, chart);
    sync?.attach(index, chart);
    const widget = paneHandlesRef.current.get(index)?.getWidget();
    crosshairSync?.attach(index, chart, widget);
    if (index === activeIndexRef.current) {
      onActiveChartChangeRef.current?.(chart, widget);
    }
    const pending = pendingWorkspacePanesRef.current.get(index);
    if (pending && widget) {
      pendingWorkspacePanesRef.current.delete(index);
      void widget.load(pending).catch((error: unknown) => console.warn('[charts] workspace pane restore failed', error));
    }
    if (index === 0) chartMetrics.markChartReady();
    // A handle on the live charts for debugging the sync, which is otherwise
    // invisible: the visible range lives on the chart API, and the legend and
    // axes are canvas-drawn, so from outside there is no way to tell a pane
    // that followed a pan from one that silently did not. Stripped from
    // production builds by the constant condition.
    if (process.env.NODE_ENV !== 'production') {
      (window as unknown as { __wowsPanes?: Map<number, any> }).__wowsPanes = chartsRef.current;
      (window as unknown as { __wowsSync?: RangeSync | null }).__wowsSync = sync;
      (window as unknown as { __wowsCrosshairSync?: TradingViewCrosshairSyncEngine | null }).__wowsCrosshairSync = crosshairSync;
    }
  }, [sync, crosshairSync]);

  const handleRemoved = useCallback((index: number) => {
    chartsRef.current.delete(index);
    sync?.detach(index);
    crosshairSync?.detach(index);
    if (index === activeIndexRef.current) {
      onActiveChartChangeRef.current?.(null, null);
    }
  }, [sync, crosshairSync]);

  // Stable identity, so `React.memo` on ChartPane is not defeated by a fresh
  // closure per pane per render. The pane passes its own index back.
  const handleActivate = useCallback((index: number) => {
    setActiveIndex(index);
    const nextSymbol = shownSymbols[index];
    if (nextSymbol) onActiveSymbolChange?.(nextSymbol);
    const nextChart = chartsRef.current.get(index);
    const nextWidget = paneHandlesRef.current.get(index)?.getWidget();
    onActiveChartChange?.(nextChart, nextWidget);
  }, [onActiveChartChange, onActiveSymbolChange, shownSymbols]);

  useEffect(() => {
    const chart = chartsRef.current.get(activeIndex);
    const widget = paneHandlesRef.current.get(activeIndex)?.getWidget();
    if (chart) {
      onActiveChartChange?.(chart, widget);
    }
  }, [activeIndex, onActiveChartChange, workspaceChangeVersion]);

  /** Asked by a pane before it pays for a cross-iframe read of its own range. */
  const shouldReportRange = useCallback((index: number) => sync?.shouldReport(index) ?? true, [sync]);

  const handleRangeChange = useCallback((event: ScaleReport) => sync?.report(event), [sync]);

  const handlePaneSymbolChange = useCallback((paneIdx: number, newSymbol: string) => {
    if (syncSymbol) {
      setOverrides((prev) => {
        const next: Record<number, string> = { ...prev };
        for (let i = 0; i < visible; i++) next[i] = newSymbol;
        return next;
      });
      onActiveSymbolChange?.(newSymbol);
      return;
    }
    setOverrides((prev) => ({ ...prev, [paneIdx]: newSymbol }));
    if (paneIdx === activeIndex) {
      onActiveSymbolChange?.(newSymbol);
    }
  }, [activeIndex, onActiveSymbolChange, syncSymbol, visible]);

  const markWorkspaceChanged = useCallback(() => {
    if (!restoringWorkspaceRef.current) setWorkspaceChangeVersion((version) => version + 1);
  }, []);

  const handleTimeframeChange = useCallback((nextTf: typeof TIMEFRAMES[number]) => {
    if (syncInterval) {
      setTimeframe(nextTf);
      setIntervalOverrides({});
    } else {
      setIntervalOverrides((prev) => ({ ...prev, [activeIndex]: nextTf }));
    }
    setTimeframeVersion((v) => v + 1);
    markWorkspaceChanged();
  }, [activeIndex, markWorkspaceChanged, syncInterval]);

  const handlePaneIntervalChange = useCallback((paneIdx: number, res: string) => {
    const matchingTf = TIMEFRAMES.find((t) => t.resolution === res) ?? {
      label: res,
      resolution: res,
      days: res === '1' ? 1 : res === '5' ? 5 : res === '15' ? 15 : res === '60' ? 90 : res === 'D' ? 365 : 30,
    };
    if (syncInterval) {
      setTimeframe(matchingTf);
      setIntervalOverrides({});
      setTimeframeVersion((v) => v + 1);
    } else {
      setIntervalOverrides((prev) => ({ ...prev, [paneIdx]: matchingTf }));
    }
    markWorkspaceChanged();
  }, [markWorkspaceChanged, syncInterval]);

  const handleSyncSymbolChange = useCallback((enabled: boolean) => {
    setSyncSymbol(enabled);
    markWorkspaceChanged();
    if (enabled) {
      const curSymbol = shownSymbols[activeIndex] ?? (shownSymbols[0] || 'BTCUSDT');
      if (curSymbol) {
        setOverrides((prev) => {
          const next: Record<number, string> = { ...prev };
          for (let i = 0; i < visible; i++) next[i] = curSymbol;
          return next;
        });
        onActiveSymbolChange?.(curSymbol);
      }
    }
  }, [activeIndex, markWorkspaceChanged, onActiveSymbolChange, shownSymbols, visible]);

  const handleSyncIntervalChange = useCallback((enabled: boolean) => {
    setSyncInterval(enabled);
    markWorkspaceChanged();
    if (enabled) {
      const curTf = intervalOverrides[activeIndex] ?? timeframe;
      setTimeframe(curTf);
      setIntervalOverrides({});
      setTimeframeVersion((v) => v + 1);
    }
  }, [activeIndex, intervalOverrides, markWorkspaceChanged, timeframe]);

  const handleSyncCrosshairChange = useCallback((enabled: boolean) => {
    setSyncCrosshairs(enabled);
    markWorkspaceChanged();
  }, [markWorkspaceChanged]);

  const handleSyncTimeChange = useCallback((enabled: boolean) => {
    setSyncTime(enabled);
    markWorkspaceChanged();
    if (enabled) {
      sync?.syncActivePane(activeIndex);
    }
  }, [activeIndex, markWorkspaceChanged, sync]);

  const handleSyncDateRangeChange = useCallback((enabled: boolean) => {
    setSyncDateRange(enabled);
    markWorkspaceChanged();
    if (enabled) {
      sync?.syncActivePane(activeIndex);
    }
  }, [activeIndex, markWorkspaceChanged, sync]);

  // ── Fullscreen for the whole grid ──────────────────────────────────────────
  // The browser's own fullscreen on the grid container, not the library's
  // per-widget `startFullscreen()`: that would blow up one pane and hide the
  // rest, where the point is to see them all together.
  useEffect(() => {
    const sync = () => {
      const target = fullscreenTargetRef?.current ?? rootRef.current;
      const doc = document as any;
      const fsElement = document.fullscreenElement || doc.webkitFullscreenElement;
      setIsFullscreen(fsElement === target);
    };
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [fullscreenTargetRef]);




  const captureWorkspace = useCallback(async (): Promise<ChartWorkspaceState> => {
    if ([...paneHandlesRef.current.values()].some((handle) => handle.isReplayActive())) {
      throw new Error('Exit bar replay before saving a workspace.');
    }
    const mountedPanes = await Promise.all([...paneHandlesRef.current.entries()].map(async ([index, handle]) => {
      const widget = handle.getWidget();
      const chart = handle.getChart();
      const paneTf = syncInterval ? timeframe : (intervalOverrides[index] ?? timeframe);
      return {
        index,
        symbol: shownSymbols[index] ?? '',
        interval: String(chart?.resolution?.() ?? paneTf.resolution),
        chartState: await widget.save({ includeDrawings: true }) as Record<string, unknown>,
      };
    }));
    mountedPanes.forEach((pane) => preservedWorkspacePanesRef.current.set(pane.index, pane));
    const panes = [...preservedWorkspacePanesRef.current.values()].sort((a, b) => a.index - b.index);
    return {
      layoutId: layout?.id ?? '1',
      activePane: activeIndex,
      chartStyle,
      syncRanges: syncTime && syncDateRange,
      syncSymbol,
      syncInterval,
      syncCrosshair: syncCrosshairs,
      syncTime,
      syncDateRange,
      panes,
    } as ChartWorkspaceState;
  }, [activeIndex, chartStyle, intervalOverrides, layout?.id, shownSymbols, syncCrosshairs, syncDateRange, syncInterval, syncSymbol, syncTime, timeframe]);

  const applyWorkspace = useCallback(async (state: ChartWorkspaceState): Promise<void> => {
    const generation = ++restoreGenerationRef.current;
    if (restoreTimerRef.current !== null) window.clearTimeout(restoreTimerRef.current);
    restoringWorkspaceRef.current = true;
    const nextLayout = layoutById(state.layoutId) ?? primaryLayout(Math.max(1, Math.min(8, state.panes.length)));
    preservedWorkspacePanesRef.current = new Map(state.panes.map((pane) => [pane.index, pane]));
    pendingWorkspacePanesRef.current = new Map(state.panes.map((pane) => [pane.index, pane.chartState]));
    setLayout(nextLayout);
    writeStoredLayout(storageKey, nextLayout.id);
    setActiveIndex(Math.min(state.activePane, nextLayout.count - 1));
    setChartStyle(state.chartStyle);

    const extState = state as any;
    setSyncTime(extState.syncTime ?? state.syncRanges ?? true);
    setSyncDateRange(extState.syncDateRange ?? state.syncRanges ?? true);
    if (extState.syncSymbol !== undefined) setSyncSymbol(extState.syncSymbol);
    if (extState.syncInterval !== undefined) setSyncInterval(extState.syncInterval);
    if (extState.syncCrosshair !== undefined) setSyncCrosshairs(extState.syncCrosshair);

    setOverrides(Object.fromEntries(state.panes.map((pane) => [pane.index, pane.symbol])));
    const restoredIntervalOverrides: Record<number, typeof TIMEFRAMES[number]> = {};
    for (const pane of state.panes) {
      if (pane.interval) {
        const matchingTf = TIMEFRAMES.find((t) => t.resolution === pane.interval) ?? {
          label: pane.interval,
          resolution: pane.interval,
          days: pane.interval === '1' ? 1 : pane.interval === '5' ? 5 : pane.interval === '15' ? 15 : pane.interval === '60' ? 90 : pane.interval === 'D' ? 365 : 30,
        };
        restoredIntervalOverrides[pane.index] = matchingTf;
      }
    }
    setIntervalOverrides(restoredIntervalOverrides);
    if (state.panes[0]?.interval) {
      const matchingTf = TIMEFRAMES.find((t) => t.resolution === state.panes[0].interval);
      if (matchingTf) setTimeframe(matchingTf);
    }
    try {
      await Promise.all(state.panes.map(async (pane) => {
        const widget = paneHandlesRef.current.get(pane.index)?.getWidget();
        if (!widget) return;
        pendingWorkspacePanesRef.current.delete(pane.index);
        await widget.load(pane.chartState);
      }));
    } finally {
      restoreTimerRef.current = window.setTimeout(() => {
        if (generation === restoreGenerationRef.current) restoringWorkspaceRef.current = false;
        restoreTimerRef.current = null;
      }, 600);
    }
  }, [storageKey]);

  useEffect(() => () => {
    restoreGenerationRef.current += 1;
    if (restoreTimerRef.current !== null) window.clearTimeout(restoreTimerRef.current);
  }, []);

  const chooseLayout = async (next: ChartLayout) => {
    if (layout && next.count < layout.count) {
      try { await captureWorkspace(); }
      catch (error) { toast.error(error instanceof Error ? error.message : 'Could not preserve hidden panes.'); return; }
    }
    setMaximized(false);
    setActiveIndex((i) => Math.min(i, next.count - 1));
    setLayout(next);
    writeStoredLayout(storageKey, next.id);
    markWorkspaceChanged();
  };

  const activeSymbol = controlledActiveSymbol || (shownSymbols[activeIndex] ?? shownSymbols[0] ?? paneSymbols[0]);

  useEffect(() => {
    if (activeSymbol && !controlledActiveSymbol) {
      onActiveSymbolChange?.(activeSymbol);
    }
  }, [activeSymbol, controlledActiveSymbol, onActiveSymbolChange]);

  const quickSymbols = useMemo(() => {
    if (!paneSymbols || paneSymbols.length === 0) return activeSymbol ? [activeSymbol] : [];
    if (activeSymbol && !paneSymbols.some((s) => s.toUpperCase() === activeSymbol.toUpperCase())) {
      return [activeSymbol, ...paneSymbols].slice(0, 8);
    }
    return paneSymbols.slice(0, 8);
  }, [activeSymbol, paneSymbols]);

  /**
   * Reported for the SELECTED pane, not the grid.
   *
   * The badge sits beside `activeSymbol` in the header and reads as a claim
   * about that symbol, so it has to be derived from it. The previous
   * grid-wide flag made this actively wrong on a mixed grid: one accepted
   * crypto pair held it at "Live" while the equity pane it was labelling had
   * not ticked since the closing bell.
   */
  const live = useLiveSymbolStatus(activeSymbol);
  const isCryptoActive = useMemo(() => detectCryptoVenueAndSymbol(activeSymbol).isCrypto, [activeSymbol]);

  // Height: one pane keeps the original fixed sizing. A grid grows with its rows
  // instead, so panes are never squeezed below a readable height, and fills the
  // screen outright in fullscreen.
  //
  // Row height has to be set on the grid itself, not with a utility class:
  // `grid-template-areas` makes the rows explicit, and an explicit row with no
  // declared size collapses to its content — which for a chart that sizes
  // itself to its container is zero. `auto-rows` never applies here.
  //
  // A split pane is almost all plot area, its header, drawing rail and bottom
  // bars stripped, so it reads well far shorter than a full chart needs.
  const { columns: columnCount, rows: rowCount } = layout
    ? templateDimensions(layout)
    : { columns: 1, rows: 1 };
  const rowSize = isFullscreen || isWorkstationRoute ? 'minmax(0, 1fr)' : 'minmax(300px, 1fr)';
  const gridRows = `repeat(${rowCount}, ${rowSize})`;
  const gridColumns = `repeat(${columnCount}, minmax(0, 1fr))`;

  // The container only needs a height of its own when the rows do not give it
  // one: a single chart keeps its original fixed sizing, and fullscreen fills.
  const gridSizing = isFullscreen || isWorkstationRoute
    ? 'h-full'
    : isSplit
      ? ''
      : 'h-[420px] sm:h-[520px] md:h-[600px] xl:h-[680px]';

  const btn = (on: boolean, accent?: string) =>
    `h-6 sm:h-[26px] px-2.5 rounded-lg text-[11px] font-semibold leading-none flex items-center justify-center transition-all cursor-pointer ${
      isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
    } ${
      on
        ? `neu-btn-active font-bold ${accent || 'text-accent-ink'}`
        : 'neu-btn text-text-secondary hover:text-text-primary'
    }`;

  const isSquare = isFullscreen || isWorkstationRoute;
  const shellRadius = isSquare
    ? 'rounded-none'
    : 'rounded-xl sm:rounded-2xl';
  const glowRadius = isSquare
    ? 'rounded-none'
    : 'rounded-xl sm:rounded-2xl';

  return (
    <div className={`advanced-chart-root relative w-full ${isFullscreen || isWorkstationRoute ? 'flex h-full min-h-0 flex-col' : ''}`}>
      {/* Ambient glow layers - only for standalone dashboard card */}
      {!isWorkstationRoute && !isFullscreen && (
        <>
          <div className={`pointer-events-none absolute inset-0 sm:-inset-px ${glowRadius} bg-gradient-to-br from-blue-600/10 via-transparent to-yellow-400/5 blur-2xl`} />
          <div className={`pointer-events-none absolute inset-0 ${glowRadius} ring-1 ring-hairline`} />
        </>
      )}

      <div
        ref={rootRef}
        className={`relative overflow-hidden border-y border-[var(--neu-rim-dark)] bg-[var(--neu-bg)] shadow-elev-2 ${shellRadius} sm:border ${
          isFullscreen || isWorkstationRoute ? 'flex h-full min-h-0 flex-col border-0 rounded-none sm:rounded-none shadow-none' : ''
        }`}
      >
        {/* Header — compact single-row HUD optimized for mobile and desktop */}
        <div className={`h-10 sm:h-11 min-h-[40px] flex flex-row items-center justify-between gap-2 sm:gap-3 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] px-2.5 sm:px-4 py-0 backdrop-blur-md shrink-0 workstation-landscape-header ${
          isMobileLandscape ? '!h-[30px] !min-h-[30px] !py-0 !px-2 !border-b-0' : ''
        }`}>

          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5 shrink-0">
            <div
              className={`h-7 sm:h-7.5 flex items-center gap-1.5 px-2.5 rounded-lg neu-inset-sm border border-[var(--neu-rim-dark)] ${
                isMobileLandscape ? '!h-5 !px-1.5' : ''
              }`}
              title={live.detail}
            >
              <span
                className={
                  live.status === 'live'
                    ? 'live-indicator shrink-0'
                    : 'live-indicator live-indicator-idle shrink-0'
                }
                aria-hidden="true"
              />
              <span className={`whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider ${
                isMobileLandscape ? 'hidden' : 'hidden sm:inline'
              } ${live.status === 'live' ? 'text-positive font-bold' : 'text-text-muted'}`}>
                {live.label}
              </span>
            </div>
          </div>

          {headerCenterSlot && (
            <div className="flex items-center shrink-0 mx-1 sm:mx-1.5">
              {headerCenterSlot}
            </div>
          )}

          {/* Controls — single row with no wrap */}
          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto overflow-x-auto no-scrollbar py-0.5">

            {isMultiChart ? (
              /* Timeframe Selector — active when multiple charts are open, synchronizing all panes */
              <div role="group" aria-label="Timeframe" className={`h-7 sm:h-7.5 flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl neu-inset-sm p-0.5 sm:p-1 border border-[var(--neu-rim-dark)] ${
                isMobileLandscape ? '!h-5 !gap-0.5 !p-0.5' : ''
              }`}>
                {TIMEFRAMES.map((tf) => {
                  const currentActiveTf = syncInterval ? timeframe : (intervalOverrides[activeIndex] ?? timeframe);
                  const isActive = currentActiveTf.label.toLowerCase() === tf.label.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={tf.label}
                      onClick={() => handleTimeframeChange(tf)}
                      aria-pressed={isActive}
                      className={btn(isActive)}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Quick Symbols — desktop xl+ only to prevent mobile crowding in single-chart mode */
              <div role="group" aria-label="Symbol" className={`h-7 sm:h-7.5 hidden xl:flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-xl neu-inset-sm p-0.5 sm:p-1 border border-[var(--neu-rim-dark)] ${
                isMobileLandscape ? '!h-5 !gap-0.5 !p-0.5' : ''
              }`}>
                {quickSymbols.map((s) => {
                  const isActive = activeSymbol?.toUpperCase() === s.toUpperCase();
                  return (
                    <button
                      type="button"
                      key={s}
                      onClick={() => {
                        setOverrides((prev) => ({ ...prev, [activeIndex]: s }));
                        markWorkspaceChanged();
                        onActiveSymbolChange?.(s);
                      }}
                      aria-pressed={isActive}
                      className={`h-6 sm:h-[26px] px-2.5 rounded-lg text-[11px] leading-none flex items-center justify-center transition-all cursor-pointer select-none ${
                        isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
                      } ${
                        isActive
                          ? 'neu-convex text-text-primary shadow-xs font-bold'
                          : 'text-text-muted hover:text-text-primary font-medium'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Chart style */}
            <div role="group" aria-label="Chart style" className={`h-7 sm:h-7.5 flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-xl neu-inset-sm p-0.5 sm:p-1 border border-[var(--neu-rim-dark)] ${
              isMobileLandscape ? '!h-5 !gap-0.5 !p-0.5' : ''
            }`}>
              {CHART_STYLES.map((cs) => {
                const isActive = chartStyle === cs.value;
                return (
                  <button
                    type="button"
                    key={cs.value}
                    onClick={() => { setChartStyle(cs.value); markWorkspaceChanged(); }}
                    aria-pressed={isActive}
                    title={cs.label}
                    className={`h-6 sm:h-[26px] px-2 rounded-lg transition-all flex items-center justify-center gap-1.5 text-[11px] leading-none cursor-pointer select-none ${
                      isMobileLandscape ? '!h-5 !px-1.5' : ''
                    } ${
                      isActive
                        ? 'neu-convex text-text-primary shadow-xs font-bold'
                        : 'text-text-muted hover:text-text-primary font-medium'
                    }`}
                  >
                    <cs.icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-text-primary' : ''}`} aria-hidden="true" />
                    <span className="hidden 2xl:inline">{cs.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Dark Mode Toggle */}
            <div className={`flex shrink-0 items-center px-2 sm:px-3 h-7 sm:h-7.5 border-l border-r border-[var(--neu-rim-dark)] ${
              isMobileLandscape ? '!h-5 !px-1.5' : ''
            }`}>
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                onClick={handleToggleTheme}
                title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="flex items-center gap-2 sm:gap-2.5 cursor-pointer select-none group focus:outline-none"
              >
                <span className={`text-[12px] sm:text-[13px] font-medium leading-none text-[#131722] dark:text-[#f0f3fa] group-hover:opacity-80 transition-opacity whitespace-nowrap ${
                  isMobileLandscape ? '!text-[10px]' : ''
                }`}>
                  Dark Mode
                </span>
                <div
                  className={`relative inline-flex items-center shrink-0 rounded-full transition-colors duration-200 ease-in-out ${
                    isMobileLandscape ? '!h-4 !w-7 !p-[1.5px]' : 'h-5 w-9 p-0.5'
                  } ${
                    isDark ? 'bg-[#2962FF]' : 'bg-[#949aa3] dark:bg-zinc-600'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block rounded-full bg-white shadow-xs transition-transform duration-200 ease-in-out ${
                      isMobileLandscape
                        ? `!size-3 ${isDark ? 'translate-x-3' : 'translate-x-0'}`
                        : `size-4 ${isDark ? 'translate-x-4' : 'translate-x-0'}`
                    }`}
                  />
                </div>
              </button>
            </div>

            {/* Analysis & Replay tools */}
            <div role="group" aria-label="Analysis tools" className={`h-7 sm:h-7.5 flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-xl neu-inset-sm p-0.5 sm:p-1 border border-[var(--neu-rim-dark)] ${
              isMobileLandscape ? '!h-5 !gap-0.5 !p-0.5' : ''
            }`}>
              <button
                type="button"
                onClick={() => setIndicatorModalOpen(true)}
                title="Indicators & Presets"
                aria-pressed={indicatorModalOpen}
                className={`h-6 sm:h-[26px] px-2 sm:px-2.5 rounded-md text-[11px] font-semibold leading-none flex items-center gap-1.5 transition-all cursor-pointer ${
                  isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
                } ${
                  indicatorModalOpen
                    ? 'neu-btn-active text-accent-ink font-bold'
                    : 'neu-btn text-text-secondary hover:text-text-primary'
                }`}
              >
                <Layers className={`h-3.5 w-3.5 shrink-0 ${indicatorModalOpen ? 'text-accent-ink' : 'text-blue-500 dark:text-blue-400'}`} aria-hidden="true" />
                <span className={isMobileLandscape ? "inline" : "hidden md:inline"}>Indicators</span>
              </button>
              <div className="h-3.5 w-px bg-[var(--neu-rim-dark)] shrink-0 my-auto" />
              <button
                type="button"
                onClick={() => {
                  const handle = paneHandlesRef.current.get(activeIndex);
                  if (handle) {
                    void handle.startReplay();
                  }
                }}
                title="Bar Replay"
                className={`h-6 sm:h-[26px] px-2 sm:px-2.5 rounded-md text-[11px] font-semibold leading-none flex items-center gap-1.5 neu-btn text-text-secondary hover:text-text-primary transition-all cursor-pointer ${
                  isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                <span className={isMobileLandscape ? "inline" : "hidden md:inline"}>Replay</span>
              </button>
              <div className="h-3.5 w-px bg-[var(--neu-rim-dark)] shrink-0 my-auto" />
              <button
                type="button"
                onClick={() => setTapeOpen(!showTape)}
                aria-pressed={showTape}
                title="Time & Sales (Live Trade Tape)"
                className={`h-6 sm:h-[26px] px-2 sm:px-2.5 rounded-md text-[11px] font-semibold leading-none flex items-center gap-1.5 transition-all cursor-pointer ${
                  isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
                } ${
                  showTape
                    ? 'neu-btn-active text-accent-ink font-bold'
                    : 'neu-btn text-text-secondary hover:text-text-primary'
                }`}
              >
                <Activity className={`h-3.5 w-3.5 ${showTape ? 'text-accent-ink' : 'text-indigo-400'} shrink-0`} aria-hidden="true" />
                <span className={isMobileLandscape ? "inline" : "hidden md:inline"}>Tape</span>
                {isCryptoActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </button>
            </div>

            {/* Layout Picker (desktop only) */}
            <WorkspaceMenu
              capture={captureWorkspace}
              apply={applyWorkspace}
              isSaveSuspended={() => [...paneHandlesRef.current.values()].some((handle) => handle.isReplayActive())}
              changeVersion={workspaceChangeVersion}
              mobile={desktop === false}
            />

            {canSplit && layout && (
              <LayoutPicker
                value={layout.id}
                maxPanes={maxPanes}
                onChange={(next) => { void chooseLayout(next); }}
                isMobileLandscape={isMobileLandscape}
                syncSymbol={syncSymbol}
                onSyncSymbolChange={handleSyncSymbolChange}
                syncInterval={syncInterval}
                onSyncIntervalChange={handleSyncIntervalChange}
                syncCrosshair={syncCrosshairs}
                onSyncCrosshairChange={handleSyncCrosshairChange}
                syncTime={syncTime}
                onSyncTimeChange={handleSyncTimeChange}
                syncDateRange={syncDateRange}
                onSyncDateRangeChange={handleSyncDateRangeChange}
              />
            )}

            {/* Split view controls */}
            {isSplit && (
              <div role="group" aria-label="View" className={`h-7 sm:h-7.5 flex shrink-0 items-center gap-0.5 rounded-lg neu-inset-sm p-0.5 border border-[var(--neu-rim-dark)] ${
                isMobileLandscape ? '!h-5' : ''
              }`}>
                <button
                  type="button"
                  onClick={() => setMaximized((v) => !v)}
                  aria-pressed={maximized}
                  title={maximized ? 'Show all charts' : 'Focus selected chart'}
                  className={btn(maximized)}
                >
                  {maximized
                    ? <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    : <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              </div>
            )}


            {/* Open Workstation Link on Dashboard (omitted on Workstation where fullscreen dock button exists) */}
            {!isWorkstationRoute && (
              <div className={`h-7 sm:h-7.5 flex shrink-0 items-center rounded-lg neu-inset-sm p-0.5 border border-[var(--neu-rim-dark)] ${
                isMobileLandscape ? '!h-5' : ''
              }`}>
                <Link
                  href={`/workstation${activeSymbol ? `?symbol=${encodeURIComponent(activeSymbol)}` : ''}`}
                  title="Open Workstation"
                  className={`h-6 sm:h-[26px] px-2 sm:px-2.5 rounded-md text-[11px] font-semibold leading-none flex items-center gap-1.5 neu-btn text-text-secondary hover:text-text-primary transition-all cursor-pointer ${
                    isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
                  }`}
                >
                  <Maximize2 className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                  <span className="hidden lg:inline">Workstation</span>
                </Link>
              </div>
            )}
          </div>
        </div>

        <div
          className={`relative w-full ${isWorkstationRoute ? 'p-0' : 'p-0 sm:p-1.5'} ${
            isMobileLandscape ? 'flex flex-row' : 'flex flex-col'
          } ${isFullscreen || isWorkstationRoute ? 'min-h-0 flex-1' : ''}`}
        >
          <div
            className={`relative flex-1 min-w-0 ${
              isFullscreen || isWorkstationRoute
                ? isMobileLandscape
                  ? 'h-full flex flex-col'
                  : 'min-h-0 flex flex-col'
                : ''
            }`}
          >
            {datafeed && theme && layout && sync ? (
              <div
                className={`grid ${isWorkstationRoute ? 'gap-0' : 'gap-1.5'} ${
                  maximized && !isFullscreen && !isWorkstationRoute ? 'h-[520px] md:h-[640px]' : gridSizing
                } ${isFullscreen || isWorkstationRoute ? 'min-h-0 flex-1' : ''}`}
                // Areas rather than a column count, because the arrangements are
                // not all uniform grids — "one left, three right" and "one top,
                // three below" cannot be expressed as a column count at all. One
                // description drives the grid here and the preview icon in the
                // picker, so the two can never disagree.
                style={maximized
                  ? undefined
                  : {
                      gridTemplateAreas: templateAreas(layout),
                      gridTemplateColumns: gridColumns,
                      gridTemplateRows: gridRows,
                    }}
              >
                {shownSymbols.map((sym, i) => {
                  const currentPaneTf = syncInterval ? timeframe : (intervalOverrides[i] ?? timeframe);
                  return (!maximized || i === activeIndex) && (
                    <div
                      // Keyed by position, not symbol: a symbol change should move
                      // a live chart, not throw away its iframe and build another.
                      key={i}
                      data-chart-trade-host
                      className="min-h-0 min-w-0 relative"
                      style={{
                        ...(maximized ? {} : { gridArea: SLOTS[i] }),
                        containerName: 'chart-pane',
                        containerType: 'inline-size',
                      }}
                    >
                      <ChartPane
                        ref={paneRefCallbacks[i]}
                        index={i}
                        symbol={sym}
                        interval={currentPaneTf.resolution}
                        rangeDays={currentPaneTf.days}
                        timeframeVersion={timeframeVersion}
                        chartStyle={chartStyle}
                        theme={theme}
                        datafeed={datafeed}
                        isActive={i === activeIndex}
                        isSplit={isSplit && !maximized}
                        isWorkstationRoute={isWorkstationRoute}
                        onActivate={handleActivate}
                        onReady={handleReady}
                        onRangeChange={handleRangeChange}
                        onRemoved={handleRemoved}
                        shouldReportRange={shouldReportRange}
                        onSymbolChange={handlePaneSymbolChange}
                        onIntervalChange={handlePaneIntervalChange}
                        onWorkspaceChange={markWorkspaceChanged}
                        onTerminalShortcut={onTerminalShortcut}
                      />
                      <ChartTradeOverlay
                        symbol={sym}
                        isSplitMode={isSplit && !maximized}
                        totalRows={maximized || !layout ? 1 : templateDimensions(layout).rows}
                        canDock={enableDockedTrading}
                        isUnder={indicatorModalOpen}
                        observeChartChrome
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className={gridSizing} />
            )}
          </div>

          {/* Docked Multi-Tab Terminal Panel (Trades, Data Log, Market Depth, Pair Info) */}
          {showTape && renderInternalTape && (
            <div
              className={`shrink-0 bg-surface-1 flex flex-col z-20 transition-all duration-150 ${
                isMobileLandscape
                  ? 'h-full border-l border-hairline'
                  : 'w-full border-t border-hairline'
              }`}
              style={
                isMobileLandscape
                  ? { width: 'clamp(280px, 38vw, 360px)' }
                  : { height: tapeHeight === 'tall' ? 380 : tapeHeight === 'compact' ? 220 : 280 }
              }
            >
              <BottomTerminalDock
                symbol={activeSymbol || 'BTC/USDT'}
                venue={effectivePrimaryVenue}
                onVenueChange={handlePrimaryVenueChange}
                compact={true}
                className="h-full rounded-none border-0"
                onClose={() => setTapeOpen(false)}
                onToggleHeight={() =>
                  setTapeHeight((curr) =>
                    curr === 'compact' ? 'standard' : curr === 'standard' ? 'tall' : 'compact'
                  )
                }
                isExpanded={tapeHeight === 'tall'}
              />
            </div>
          )}
        </div>

        {/* Footer — hidden on mobile devices to preserve maximum chart canvas space, visible on desktop */}
        <div className="hidden lg:flex workstation-landscape-hidden items-center justify-between border-t border-hairline bg-tint px-4 py-1.5">
          <span className="text-[10px] uppercase tracking-wide text-gray-500">
            WOWS Market Terminal
            {isSplit && (
              <span className="ml-2 normal-case tracking-normal text-gray-600">
                {visible} charts · {[
                  syncSymbol && 'symbol',
                  syncInterval && 'interval',
                  syncCrosshairs && 'crosshair',
                  syncTime && 'time',
                  syncDateRange && 'range',
                ].filter(Boolean).join(', ') || 'independent'}
              </span>
            )}
          </span>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-gray-500 transition-colors hover:text-accent-ink"
          >
            Powered by TradingView
          </a>
        </div>
      </div>

      {/* Indicators & Presets Suite Modal */}
      <IndicatorModal
        open={indicatorModalOpen}
        onClose={() => setIndicatorModalOpen(false)}
        widget={paneHandlesRef.current.get(activeIndex)?.getWidget() ?? null}
        chart={paneHandlesRef.current.get(activeIndex)?.getChart() ?? null}
        isWorkstationRoute={isWorkstationRoute}
        isFullscreen={isFullscreen}
      />
    </div>
  );
};

export default memo(AdvancedChart);
