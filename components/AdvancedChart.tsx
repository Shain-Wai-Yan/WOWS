'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped charting-library API */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Link2, Link2Off, Maximize2, Minimize2, Layers, RotateCcw } from 'lucide-react';
import { UDFDatafeed } from '@/lib/udf-datafeed';
import ChartPane, { type ScaleReport, type ChartPaneHandle } from '@/components/charts/ChartPane';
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
import useResolvedTheme from '@/hooks/useResolvedTheme';
import useLiveSymbolStatus from '@/hooks/useLiveSymbolStatus';
import useIsDesktopViewport from '@/hooks/useIsDesktopViewport';
import useDeviceTier, { DEFAULT_PANES } from '@/hooks/useDeviceTier';
import { probeFrameRate, type FrameProbe } from '@/lib/frame-probe';
import { chartMetrics } from '@/lib/chart-metrics';
import { usePaperTrading } from '@/components/PaperTradingProvider';
import { getLivePrice } from '@/lib/actions/paperTrading.actions';
import { liveTicks } from '@/lib/live-ticks';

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
  { label: '1D', resolution: '1', days: 1 },
  { label: '5D', resolution: '5', days: 5 },
  { label: '1M', resolution: '30', days: 30 },
  { label: '3M', resolution: '60', days: 90 },
  { label: '1Y', resolution: 'D', days: 365 },
  { label: '5Y', resolution: 'W', days: 1825 },
];

/** Opens on a year of daily candles — the view that pans without touching the network. */
const DEFAULT_TIMEFRAME = TIMEFRAMES[4];

const CHART_STYLES = [
  { label: 'Candles', value: 1 },
  { label: 'Line', value: 2 },
  { label: 'Area', value: 3 },
];

/** The rungs automatic sizing moves between, ascending. */
const PANE_LADDER = [1, 2, 4, 6, 8];

/** How long the selection outline stays up after a pane is chosen. */
const RING_MS = 2200;

/** How long a pane count survives before the frame rate is measured. */
const SETTLE_MS = 2500;

/** Median frame time above which the grid sheds a pane: ~36fps sustained. */
const SLOW_FRAME_MS = 28;

/** A session sheds at most this many rungs, so an unrelated CPU spike cannot walk it to one. */
const MAX_DOWNGRADES = 3;

const DEFAULT_STORAGE_KEY = 'wows:multi-chart';

function chartAssetType(symbol: string) {
  return /(?:USD|USDT)$/i.test(symbol.trim()) ? 'crypto' as const : 'stock' as const;
}

/**
 * TradingView-style quick actions anchored to the chart, not the surrounding
 * page. The initial quote comes from the same execution-price source as the
 * order ticket; the shared tick source then keeps the displayed quote fresh
 * without opening another stream connection.
 */
function ChartTradeOverlay({ symbol, isSplitMode, canDock }: { symbol: string, isSplitMode: boolean, canDock: boolean }) {
  const { openTicket, authenticated } = usePaperTrading();
  const [price, setPrice] = useState<number | null>(null);
  const assetType = chartAssetType(symbol);

  useEffect(() => {
    if (!authenticated) {
      setPrice(null);
      return;
    }

    let active = true;
    const refresh = async () => {
      try {
        const next = await getLivePrice(symbol, assetType);
        if (active && next !== null) setPrice(next);
      } catch {
        // The chart remains usable when quote lookup is unavailable
      }
    };

    void refresh();
    const release = liveTicks.subscribe(symbol, (tick) => {
      if (active && Number.isFinite(tick.price) && tick.price > 0) setPrice(tick.price);
    });
    const timer = window.setInterval(() => { void refresh(); }, 30_000);

    return () => {
      active = false;
      release();
      window.clearInterval(timer);
    };
  }, [assetType, authenticated, symbol]);

  // Hide the overlay if the user is not authenticated
  if (!authenticated) return null;

  const quote = price === null ? '—' : price.toFixed(2);

  // Dynamic positioning based on whether the TradingView toolbars are visible
  const topClass = isSplitMode ? 'top-[34px]' : 'top-[92px] sm:top-[70px]';
  const leftClass = isSplitMode ? 'left-[108px]' : 'left-[116px] sm:left-[162px]';

  return (
    <div
      className={`pointer-events-none absolute ${leftClass} ${topClass} z-20 flex items-stretch overflow-hidden rounded-[4px] border border-hairline bg-surface-1 shadow-sm transition-all`}
      aria-label={`Trade ${symbol}`}
    >
      <button
        type="button"
        onClick={() => openTicket(symbol, assetType, { presentation: canDock ? 'dock' : 'modal', side: 'sell' })}
        className="pointer-events-auto flex min-w-[48px] sm:min-w-[64px] flex-col items-center justify-center gap-0 sm:gap-0.5 px-2 py-[3px] sm:px-3 sm:py-1.5 text-center transition-colors bg-[#f23645] hover:bg-[#d62835] text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#f23645]"
        title={`Sell ${symbol}`}
      >
        <span className="font-mono text-[10px] sm:text-[12px] font-bold leading-none">{quote}</span>
        <span className="text-[7px] sm:text-[9px] font-bold uppercase tracking-wider leading-none opacity-90 mt-[2px] sm:mt-0">Sell</span>
      </button>
      <div className="flex items-center justify-center px-1 sm:px-1.5 bg-surface-1 text-[8px] sm:text-[10px] font-mono text-zinc-400 border-x border-hairline">
        0.00
      </div>
      <button
        type="button"
        onClick={() => openTicket(symbol, assetType, { presentation: canDock ? 'dock' : 'modal', side: 'buy' })}
        className="pointer-events-auto flex min-w-[48px] sm:min-w-[64px] flex-col items-center justify-center gap-0 sm:gap-0.5 px-2 py-[3px] sm:px-3 sm:py-1.5 text-center transition-colors bg-[#2962ff] hover:bg-[#1e4ebd] text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#2962ff]"
        title={`Buy ${symbol}`}
      >
        <span className="font-mono text-[10px] sm:text-[12px] font-bold leading-none">{quote}</span>
        <span className="text-[7px] sm:text-[9px] font-bold uppercase tracking-wider leading-none opacity-90 mt-[2px] sm:mt-0">Buy</span>
      </button>
    </div>
  );
}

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

/** The next rung below `n`, or `n` when it is already at the bottom. */
function stepDown(n: number): number {
  const lower = PANE_LADDER.filter((v) => v < n);
  return lower.length ? lower[lower.length - 1] : n;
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
}

const AdvancedChart = ({
  symbols,
  defaultPanes = DEFAULT_PANES,
  storageKey = DEFAULT_STORAGE_KEY,
  title = 'Advanced Chart',
  connectedToWatchlist = false,
  fullscreenTargetRef,
  onVisibleSymbolsChange,
  narrowBehaviour = 'collapse',
  enableDockedTrading = false,
}: AdvancedChartProps) => {
  const paneSymbols = symbols?.length ? symbols : DEFAULT_SYMBOLS;
  const symbolsKey = paneSymbols.join(',');

  const [timeframe, setTimeframe] = useState(DEFAULT_TIMEFRAME);
  const [chartStyle, setChartStyle] = useState(1);
  const [activeIndex, setActiveIndex] = useState(0);
  const [layout, setLayout] = useState<ChartLayout | null>(null);
  const [ringVisible, setRingVisible] = useState(false);
  const [syncRanges, setSyncRanges] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);

  const paneHandlesRef = useRef(new Map<number, ChartPaneHandle>());

  const theme = useResolvedTheme();
  const desktop = useIsDesktopViewport();
  const ceiling = useDeviceTier();

  const rootRef = useRef<HTMLDivElement>(null);
  const downgradesRef = useRef(0);

  /**
   * One datafeed for the whole grid, created in an effect rather than in render
   * so StrictMode's double-invoke cannot leave an orphan holding subscriptions.
   * Panes are not rendered until it exists.
   */
  const [datafeed, setDatafeed] = useState<UDFDatafeed | null>(null);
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

  // The selection outline is transient: raised whenever the active pane
  // changes, then lowered so the grid is not permanently framed. `activeIndex`
  // alone drives it, so the timer restarts on each selection.
  useEffect(() => {
    if (!isSplit) return;
    setRingVisible(true);
    const t = window.setTimeout(() => setRingVisible(false), RING_MS);
    return () => window.clearTimeout(t);
  }, [activeIndex, isSplit, visible]);

  /**
   * Per-pane symbol changes made from the shared picker, by pane index.
   *
   * The pane's own header search can change its symbol too; this only records
   * what the strip above did, so the grid's default assignment stays intact for
   * every pane the user has not touched.
   */
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const shownSymbols = useMemo(
    () => paneSymbols.slice(0, visible).map((s, i) => overrides[i] ?? s),
    // `symbolsKey` stands in for `paneSymbols`, which is a new array on every
    // render of the server component above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [symbolsKey, visible, overrides],
  );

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

  useEffect(() => { sync?.setEnabled(syncRanges); }, [sync, syncRanges]);

  // Every belief the engine holds is about a series that no longer exists once
  // the timeframe or the symbol set changes — including which panes had run out
  // of history, since that answer is per resolution.
  useEffect(() => { sync?.reset(); }, [sync, timeframe, symbolsKey]);

  const handleReady = useCallback((index: number, chart: any) => {
    chartsRef.current.set(index, chart);
    sync?.attach(index, chart);
    if (index === 0) chartMetrics.markChartReady();
    // A handle on the live charts for debugging the sync, which is otherwise
    // invisible: the visible range lives on the chart API, and the legend and
    // axes are canvas-drawn, so from outside there is no way to tell a pane
    // that followed a pan from one that silently did not. Stripped from
    // production builds by the constant condition.
    if (process.env.NODE_ENV !== 'production') {
      (window as unknown as { __wowsPanes?: Map<number, any> }).__wowsPanes = chartsRef.current;
      (window as unknown as { __wowsSync?: RangeSync | null }).__wowsSync = sync;
    }
  }, [sync]);

  const handleRemoved = useCallback((index: number) => {
    chartsRef.current.delete(index);
    paneHandlesRef.current.delete(index);
    sync?.detach(index);
  }, [sync]);

  // Stable identity, so `React.memo` on ChartPane is not defeated by a fresh
  // closure per pane per render. The pane passes its own index back.
  const handleActivate = useCallback((index: number) => setActiveIndex(index), []);

  /** Asked by a pane before it pays for a cross-iframe read of its own range. */
  const shouldReportRange = useCallback((index: number) => sync?.shouldReport(index) ?? true, [sync]);

  const handleRangeChange = useCallback((event: ScaleReport) => sync?.report(event), [sync]);

  // ── Automatic downgrade on a struggling machine ────────────────────────────
  useEffect(() => {
    if (layout === null || !datafeed) return;
    if (layout.count <= 1 || downgradesRef.current >= MAX_DOWNGRADES) return;

    let cancelled = false;
    let probe: FrameProbe | null = null;

    const settle = window.setTimeout(() => {
      if (cancelled) return;
      probe = probeFrameRate();
      probe.result.then((r) => {
        // `null` is "no opinion" — a hidden tab or too few samples — and must
        // never be read as slow.
        if (cancelled || !r || r.medianFrameMs <= SLOW_FRAME_MS) return;
        downgradesRef.current += 1;
        // The arrangement this viewport would have been given at the smaller
        // count, not a nearest-shape match: the visitor did not ask for this
        // change, so it should land where they would have started anyway.
        setLayout((prev) => (prev === null ? prev : arrange(stepDown(prev.count))));
      });
    }, SETTLE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(settle);
      probe?.cancel();
    };
  }, [layout, datafeed, arrange]);

  // ── Fullscreen for the whole grid ──────────────────────────────────────────
  // The browser's own fullscreen on the grid container, not the library's
  // per-widget `startFullscreen()`: that would blow up one pane and hide the
  // rest, where the point is to see them all together.
  useEffect(() => {
    const sync = () => {
      const target = fullscreenTargetRef?.current ?? rootRef.current;
      setIsFullscreen(document.fullscreenElement === target);
    };
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [fullscreenTargetRef]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    const target = fullscreenTargetRef?.current ?? rootRef.current;
    target?.requestFullscreen?.().catch(() => {});
  }, [fullscreenTargetRef]);

  const chooseLayout = (next: ChartLayout) => {
    downgradesRef.current = 0;
    setMaximized(false);
    setActiveIndex((i) => Math.min(i, next.count - 1));
    setLayout(next);
    writeStoredLayout(storageKey, next.id);
  };

  const activeSymbol = shownSymbols[activeIndex] ?? shownSymbols[0] ?? paneSymbols[0];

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
  const rowCount = layout ? templateDimensions(layout).rows : 1;
  const rowSize = isFullscreen ? 'minmax(0, 1fr)' : 'minmax(300px, 1fr)';
  const gridRows = `repeat(${rowCount}, ${rowSize})`;

  // The container only needs a height of its own when the rows do not give it
  // one: a single chart keeps its original fixed sizing, and fullscreen fills.
  const gridSizing = isFullscreen
    ? 'h-full'
    : isSplit
      ? ''
      : 'h-[420px] sm:h-[520px] md:h-[600px] xl:h-[680px]';

  const btn = (on: boolean, accent: string) =>
    `rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
      on ? accent : 'text-gray-400 hover:bg-tint-hover hover:text-gray-100'
    }`;

  const shellRadius = isFullscreen
    ? 'rounded-none'
    : connectedToWatchlist
      ? 'sm:rounded-l-2xl sm:rounded-r-none'
      : 'sm:rounded-2xl';
  const glowRadius = connectedToWatchlist
    ? 'sm:rounded-l-2xl sm:rounded-r-none'
    : 'sm:rounded-2xl';

  return (
    <div className={`advanced-chart-root relative w-full ${isFullscreen ? 'h-full min-h-0' : ''}`}>
      {/* Ambient glow layers */}
      {/* `inset-0` below sm, not `-inset-px`. The chart is full-bleed on a
          phone (the parent cancels the container gutter with `-mx-4`), so a
          bloom that reaches one pixel past its own box reaches one pixel past
          the viewport — enough to give the whole page a horizontal scrollbar. */}
      <div className={`pointer-events-none absolute inset-0 sm:-inset-px ${glowRadius} bg-gradient-to-br from-blue-600/10 via-transparent to-yellow-400/5 blur-2xl`} />
      <div className={`pointer-events-none absolute inset-0 ${glowRadius} ring-1 ring-hairline`} />

      <div
        ref={rootRef}
        className={`relative overflow-hidden border-y border-hairline bg-surface-1 shadow-elev-2 ${shellRadius} sm:border ${
          isFullscreen ? 'flex h-full min-h-0 flex-col border-0' : ''
        }`}
      >
        {/* Header */}
        <div className="flex flex-col gap-2.5 border-b border-hairline bg-tint px-3 py-2.5 backdrop-blur-sm sm:gap-3 sm:px-4 sm:py-3 lg:flex-row lg:items-center">

          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {/* Describes the SELECTED symbol's feed, not the connection.
                Three states, because "Delayed" is as misleading as "Live" for
                a stock outside its session: the feed relays executed trades,
                and a shut exchange produces none, so nothing is arriving and
                nothing is late either. See hooks/useLiveSymbolStatus.ts. */}
            <div className="flex items-center gap-2" title={live.detail}>
              <span
                className={
                  live.status === 'live'
                    ? 'live-indicator'
                    : 'live-indicator live-indicator-idle'
                }
                aria-hidden="true"
              />
              <span className={`whitespace-nowrap text-[10px] font-semibold uppercase tracking-widest ${
                live.status === 'live' ? 'text-emerald-400' : 'text-gray-500'
              }`}>
                {live.label}
              </span>
            </div>
            <div className="h-4 w-px bg-tint-strong" />
            <h2 className="truncate text-sm font-semibold tracking-wide text-gray-200">
              {title}
              <span className="ml-2 font-mono text-accent-ink">{activeSymbol}</span>
            </h2>
          </div>

          {/* Controls. Below lg the groups sit on one horizontally scrollable
              strip with comfortable 32px-tall targets. */}
          <div className="scroll-x scroll-x-fade -mx-3 gap-2 px-3 sm:-mx-4 sm:px-4 lg:mx-0 lg:ml-auto lg:flex-nowrap lg:px-0">

            {/* Symbol — the one control that is per-pane, applying to whichever
                pane is selected. Interval and style below apply to all. */}
            <div role="group" aria-label="Symbol" className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1">
              {paneSymbols.map((s) => (
                <button
                  key={s}
                  onClick={() => setOverrides((prev) => ({ ...prev, [activeIndex]: s }))}
                  aria-pressed={activeSymbol === s}
                  className={btn(activeSymbol === s, 'bg-yellow-400 text-ink shadow-sm shadow-yellow-400/30')}
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Timeframe — sets both the candle size and the opening range, on every pane */}
            <div role="group" aria-label="Timeframe" className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.label}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  aria-pressed={timeframe.label === tf.label}
                  title={`${tf.label} of ${tf.resolution === 'D' ? 'daily' : tf.resolution === 'W' ? 'weekly' : `${tf.resolution}-minute`} candles`}
                  className={btn(timeframe.label === tf.label, 'bg-blue-600 text-white shadow-sm shadow-blue-600/30')}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            {/* Chart style — applies to every pane */}
            <div role="group" aria-label="Chart style" className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1">
              {CHART_STYLES.map((cs) => (
                <button
                  key={cs.value}
                  onClick={() => setChartStyle(cs.value)}
                  aria-pressed={chartStyle === cs.value}
                  className={btn(chartStyle === cs.value, 'bg-purple-600 text-white shadow-sm shadow-purple-600/30')}
                >
                  {cs.label}
                </button>
              ))}
            </div>

            {/* Analysis & Replay tools */}
            <div role="group" aria-label="Analysis tools" className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1">
              <button
                type="button"
                onClick={() => setIndicatorModalOpen(true)}
                title="Indicators & Presets (Moving Averages, RSI, MACD, etc.)"
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-gray-300 transition-colors hover:bg-tint-hover hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-hairline"
              >
                <Layers className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                <span>Indicators</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const handle = paneHandlesRef.current.get(activeIndex);
                  if (handle) {
                    void handle.startReplay();
                  }
                }}
                title="Bar Replay — select historical candle to simulate forward playback"
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-gray-300 transition-colors hover:bg-tint-hover hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-hairline"
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Replay</span>
              </button>
            </div>

            {/* Layout. Hidden on phones, and on machines whose ceiling is one
                pane — offering a split that would stutter is worse than not
                offering it. */}
            {canSplit && layout && (
              <LayoutPicker value={layout.id} maxPanes={maxPanes} onChange={chooseLayout} />
            )}

            {/* View: link zoom across panes, focus one, go fullscreen */}
            <div role="group" aria-label="View" className="flex shrink-0 items-center gap-1 rounded-lg bg-tint-strong p-1">
              {isSplit && (
                <>
                  <button
                    onClick={() => setSyncRanges((v) => !v)}
                    aria-pressed={syncRanges}
                    title={syncRanges ? 'Zoom and pan move every chart together' : 'Each chart zooms independently'}
                    className={btn(syncRanges, 'bg-amber-500 text-ink shadow-sm shadow-amber-500/30')}
                  >
                    {syncRanges
                      ? <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      : <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span className="sr-only">Link zoom across charts</span>
                  </button>
                  <button
                    onClick={() => setMaximized((v) => !v)}
                    aria-pressed={maximized}
                    title={maximized
                      ? 'Show all charts'
                      : 'Focus the selected chart — restores its toolbars and drawing tools'}
                    className={btn(maximized, 'bg-emerald-500 text-ink shadow-sm shadow-emerald-500/30')}
                  >
                    {maximized
                      ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span className="sr-only">Focus selected chart</span>
                  </button>
                </>
              )}
              <button
                onClick={toggleFullscreen}
                aria-pressed={isFullscreen}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className={btn(isFullscreen, 'bg-accent-ink text-ink shadow-sm')}
              >
                {isFullscreen ? 'Exit' : 'Full'}
              </button>
            </div>
          </div>
        </div>

        {/* Chart body */}
        <div className={`relative w-full p-1.5 ${isFullscreen ? 'min-h-0 flex-1' : ''}`}>
          {datafeed && theme && layout && sync ? (
            <div
              className={`grid gap-1.5 ${
                maximized && !isFullscreen ? 'h-[520px] md:h-[640px]' : gridSizing
              }`}
              // Areas rather than a column count, because the arrangements are
              // not all uniform grids — "one left, three right" and "one top,
              // three below" cannot be expressed as a column count at all. One
              // description drives the grid here and the preview icon in the
              // picker, so the two can never disagree.
              style={maximized
                ? undefined
                : { gridTemplateAreas: templateAreas(layout), gridTemplateRows: gridRows }}
            >
              {shownSymbols.map((sym, i) => (
                (!maximized || i === activeIndex) && (
                  <div
                    // Keyed by position, not symbol: a symbol change should move
                    // a live chart, not throw away its iframe and build another.
                    key={i}
                    className="min-h-0 min-w-0 relative"
                    style={maximized ? undefined : { gridArea: SLOTS[i] }}
                  >
                    <ChartPane
                      ref={(el) => {
                        if (el) paneHandlesRef.current.set(i, el);
                        else paneHandlesRef.current.delete(i);
                      }}
                      index={i}
                      symbol={sym}
                      interval={timeframe.resolution}
                      rangeDays={timeframe.days}
                      chartStyle={chartStyle}
                      theme={theme}
                      datafeed={datafeed}
                      isActive={i === activeIndex}
                      showRing={ringVisible}
                      isSplit={isSplit && !maximized}
                      onActivate={handleActivate}
                      onReady={handleReady}
                      onRangeChange={handleRangeChange}
                      onRemoved={handleRemoved}
                      shouldReportRange={shouldReportRange}
                    />
                    <ChartTradeOverlay symbol={sym} isSplitMode={isSplit && !maximized} canDock={enableDockedTrading} />
                  </div>
                )
              ))}
            </div>
          ) : (
            <div className={gridSizing} />
          )}
        </div>

        {/* Footer */}
        {/* `bg-tint`, not `bg-black/20`: a footer strip inside a card, not a
            scrim over imagery — a 20% black wash turns a white card grey. */}
        <div className="flex items-center justify-between border-t border-hairline bg-tint px-4 py-2">
          <span className="text-[10px] uppercase tracking-wide text-gray-500">
            WOWS Market Terminal
            {isSplit && (
              <span className="ml-2 normal-case tracking-normal text-gray-600">
                {visible} charts · {syncRanges ? 'zoom linked' : 'zoom independent'}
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
      />
    </div>
  );
};

export default AdvancedChart;
