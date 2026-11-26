'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Maximize2,
  Minimize2,
  Search,
  X,
  Layers,
  RefreshCw,
  FlaskConical,
  SlidersHorizontal,
} from 'lucide-react';
import SymbolLogo from '@/components/SymbolLogo';
import SymbolIcon from '@/components/trade/SymbolIcon';
import HeatmapPanelToolbar, { heatmapSelect } from '@/components/workstation/HeatmapPanelToolbar';
import { OverlayContainerProvider } from '@/components/ui/overlay-container';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { heatmapDensity } from '@/lib/workstation/heatmap-density';
import useResolvedTheme from '@/hooks/useResolvedTheme';
import { isCryptoTicker, type ScreenerResult } from '@/lib/markets/tracked-screener';
import {
  type HeatmapMetric,
  type HeatmapSizeMetric,
  type MetricConfig,
  STOCK_METRICS,
  getStockMetricColor,
  formatCompactUSD,
  formatVolume,
  buildHeatmapLayout,
  computeTileContentStack,
  getContrastingTextColor,
} from '@/lib/market-engine/stock-heatmap-engine';

export type HeatmapUniverseSize = 50 | 100 | 200 | 'all';

const universes = [
  { value: 50, label: '50' }, { value: 100, label: '100' }, { value: 200, label: '200' }, { value: 'all', label: 'All' },
] as const;
const sizes = [
  { value: 'marketCap', label: 'Cap', title: 'Market capitalization' },
  { value: 'volume', label: 'Vol', title: 'Trading volume' },
  { value: 'equal', label: 'Equal', title: 'Equal size' },
] as const;
const metrics = (Object.entries(STOCK_METRICS) as [HeatmapMetric, MetricConfig][]).map(([value, config]) => ({
  value, label: config.ultraShortLabel, title: config.description,
}));

const toolbarButton = 'inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-1 px-2.5 text-xs font-medium text-text-secondary hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink';

function HeatmapChoices<T extends string | number>({ label, options, value, onChange, grow = false }: {
  label: string;
  options: readonly { value: T; label: string; title?: string }[];
  value: T;
  onChange: (value: T) => void;
  grow?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`flex shrink-0 items-stretch rounded-lg border border-hairline bg-surface-2 p-0.5 ${grow ? 'min-w-0 grow' : ''}`}>
      {options.map((option) => (
        <button key={option.value} type="button" onClick={() => onChange(option.value)} aria-pressed={value === option.value} title={option.title}
          className="min-h-8 grow rounded-md px-2 text-xs font-medium whitespace-nowrap text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink aria-pressed:bg-surface-1 aria-pressed:font-semibold aria-pressed:text-text-primary aria-pressed:shadow-xs">
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Renders tile contents according to TradingView's exact adaptive hierarchy (Module 539570 / fe):
 * Evaluates visibility and discrete sizes for Logo, Symbol, and Metric Value.
 * Applies vertical centering (yCenter = centerY - totalHeight / 2) and contrast luminance.
 */
function renderStockTileInner(
  row: ScreenerResult,
  value: number | null,
  metricConfig: MetricConfig,
  tileW: number,
  tileH: number,
  bgColor: string,
) {
  const formattedVal = metricConfig.format(value);
  const stack = computeTileContentStack(tileW, tileH, row.symbol, formattedVal);
  const textColor = getContrastingTextColor(bgColor);

  const visible = [stack.showSymbol && stack.truncatedSymbol, stack.showValue && stack.truncatedValue].filter(Boolean).join(" ");
  const description = `${row.name} (${row.symbol}), ${metricConfig.label} ${formattedVal}`;
  const label = visible ? `${visible} · ${description}` : description;

  if (!stack.showLogo && !stack.showSymbol && !stack.showValue) {
    return { label, content: null };
  }

  let iconSize = 14;
  let iconClass = '';

  if (stack.logoSize >= 56) {
    iconSize = 36;
    iconClass = 'sm:size-10';
  } else if (stack.logoSize >= 36) {
    iconSize = 28;
  } else if (stack.logoSize >= 22) {
    iconSize = 20;
    iconClass = 'sm:size-5.5';
  }

  return { label, content: (
    <span aria-hidden
      className="flex h-full w-full min-w-0 flex-col items-center justify-center overflow-hidden px-1 py-0.5 text-center select-none"
      style={{
        color: textColor,
        textShadow: textColor === '#ffffff' ? '0 1px 2px rgba(0,0,0,0.75)' : 'none',
      }}
    >
      {stack.showLogo && (
        <SymbolLogo
          symbol={row.symbol}
          type="stock"
          size={iconSize}
          appearance="compact"
          className={`pointer-events-none ${iconClass} ${stack.showSymbol || stack.showValue ? 'mb-1' : ''}`}
        />
      )}
      {stack.showSymbol && (
        <span
          className="font-bold tracking-tight leading-none font-sans truncate max-w-full"
          style={{ fontSize: `${stack.symbolFontSize}px` }}
        >
          {stack.truncatedSymbol}
        </span>
      )}
      {stack.showValue && (
        <span
          className="font-semibold font-mono mt-0.5 leading-none opacity-95 truncate max-w-full"
          style={{ fontSize: `${stack.valueFontSize}px` }}
        >
          {stack.truncatedValue}
        </span>
      )}
    </span>
  ) };
}

export interface ScreenerHeatmapProps {
  embedded?: boolean;
  dataStatus?: { message: string; loading: boolean; onRetry?: () => void; retryLabel?: string };
  sampleData?: boolean;
  rows: ScreenerResult[];
  onOpen: (symbol: string) => void;
  metric?: HeatmapMetric;
  initialMetric?: HeatmapMetric;
  onMetricChange?: (metric: HeatmapMetric) => void;
  initialSizeBy?: HeatmapSizeMetric;
  initialUniverseSize?: HeatmapUniverseSize;
  customHeight?: number;
  hideHeaderTitle?: boolean;
  hideFullscreenButton?: boolean;
  className?: string;
}

export default function ScreenerHeatmap({
  embedded = false,
  dataStatus,
  sampleData = false,
  rows,
  onOpen,
  metric: controlledMetric,
  initialMetric,
  onMetricChange,
  initialSizeBy = 'marketCap',
  initialUniverseSize = 'all',
  customHeight,
  hideHeaderTitle = false,
  hideFullscreenButton = false,
  className,
}: ScreenerHeatmapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const resolvedTheme = useResolvedTheme();
  const mounted = resolvedTheme !== null;
  const isLight = resolvedTheme === 'light';

  // Toolbar & Filter states
  const [metric, setMetric] = useState<HeatmapMetric>(controlledMetric ?? initialMetric ?? 'overview');
  const [sizeBy, setSizeBy] = useState<HeatmapSizeMetric>(initialSizeBy);
  const [selectedUniverse, setUniverseSize] = useState<HeatmapUniverseSize>();
  const [groupMode, setGroupMode] = useState<'sector' | 'flat'>('sector');
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Native HTML5 Fullscreen Handler (CryptoHeatmap & TradingView standard)
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current
        .requestFullscreen?.()
        .then(() => setIsFullscreen(true))
        .catch(() => {
          setIsFullscreen((prev) => !prev);
        });
    } else {
      document
        .exitFullscreen?.()
        .then(() => setIsFullscreen(false))
        .catch(() => {
          setIsFullscreen(false);
        });
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Dynamic measured dimensions matching parent container (CryptoHeatmap/TradingView standard)
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 960,
    height: customHeight ?? 560,
  });

  // Floating hover tooltip
  const [hovered, setHovered] = useState<{
    row: ScreenerResult;
    x: number;
    y: number;
  } | null>(null);

  // Sync controlled metric from parent (e.g. Screener tab)
  useEffect(() => {
    if (controlledMetric) {
      setMetric(controlledMetric);
      setSelectedBand(null);
    }
  }, [controlledMetric]);

  const handleMetricSelect = (newMetric: HeatmapMetric) => {
    setMetric(newMetric);
    setSelectedBand(null);
    onMetricChange?.(newMetric);
  };

  // ResizeObserver for dynamic width AND height directly on host workspace
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width > 0) {
        const w = Math.max(1, Math.floor(rect.width));
        const defaultH = isFullscreen
          ? (typeof window !== 'undefined' ? window.innerHeight - 110 : 700)
          : (customHeight ?? (w < 640 ? 460 : 540));
        const h = Math.max(1, Math.floor(embedded ? rect.height : (rect.height || defaultH)));
        setDimensions((curr) => (curr.width === w && curr.height === h ? curr : { width: w, height: h }));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, [isFullscreen, customHeight, embedded]);

  const { width, height } = dimensions;
  const compactToolbar = width < 780;
  const metricConfig = STOCK_METRICS[metric] ?? STOCK_METRICS.overview;

  // Search query sanitization
  const cleanQuery = searchQuery.trim().toLowerCase();
  const useSmallUniverse = !embedded && width < 440 && initialUniverseSize === 'all' && !cleanQuery;
  const universeSize = selectedUniverse ?? (useSmallUniverse ? 50 : initialUniverseSize);

  // Strictly filter for stocks only (guarantees zero crypto and zero futures in stock heatmap)
  const stockOnlyRows = useMemo(() => {
    return rows.filter((r) => {
      if (r.instrumentType === 'crypto' || isCryptoTicker(r.symbol)) return false;
      if (r.instrumentType === 'future' || r.symbol.endsWith('=F')) return false;
      return true;
    });
  }, [rows]);

  const density = heatmapDensity(width, height, universeSize === 'all' ? stockOnlyRows.length : universeSize, groupMode === 'sector');
  const shownCount = embedded && !searchQuery && !selectedSector ? density.count : universeSize;

  // Universe size slicing (Top 50 / 100 / 200 / All) with stable tie-break
  const activeRows = useMemo(() => {
    if (shownCount === 'all' || stockOnlyRows.length <= shownCount) return stockOnlyRows;
    const sorted = [...stockOnlyRows].sort((a, b) => {
      const wa = sizeBy === 'volume' ? (a.volume ?? 0) * (a.price ?? 1) : (a.marketCap ?? 0);
      const wb = sizeBy === 'volume' ? (b.volume ?? 0) * (b.price ?? 1) : (b.marketCap ?? 0);
      return (wb - wa) || a.symbol.localeCompare(b.symbol);
    });
    return sorted.slice(0, shownCount);
  }, [stockOnlyRows, shownCount, sizeBy]);

  // Sizing fallback for flat layout
  const fallbackWeight = useMemo(() => {
    const weights = activeRows
      .map((r) =>
        sizeBy === 'volume'
          ? (r.volume ?? 0) * (r.price ?? 1)
          : sizeBy === 'equal'
            ? 1
            : (r.marketCap ?? 0)
      )
      .filter((w) => w > 0)
      .sort((a, b) => a - b);
    const median = weights.length > 0 ? weights[Math.floor(weights.length / 2)] : 1e9;
    return Math.max(1, median * 0.15);
  }, [activeRows, sizeBy]);

  // TradingView 2-Level Hierarchical Layout Engine (Module 895838)
  const layout = useMemo(() => {
    return buildHeatmapLayout({
      rows: activeRows,
      width,
      height,
      sizeBy,
      fallbackWeight,
      grouped: groupMode === 'sector' && (!embedded || density.grouped) && !selectedSector,
      isolatedSector: selectedSector,
      monoSize: sizeBy === 'equal',
    });
  }, [activeRows, width, height, sizeBy, fallbackWeight, groupMode, selectedSector, embedded, density.grouped]);

  // Color band counters
  const metricValues = activeRows.map((r) => metricConfig.value(r));
  const positiveCount = metricValues.filter((v) => (v ?? 0) > 0).length;
  const negativeCount = metricValues.filter((v) => (v ?? 0) < 0).length;
  const unavailableCount = metricValues.filter((value) => value == null).length;

  const selectedBandConfig = selectedBand
    ? metricConfig.bands.find((b) => b.id === selectedBand) ?? null
    : null;

  return (
    <section
      ref={containerRef}
      className={`relative bg-surface-1 rounded-xl border border-hairline w-full h-full ${embedded ? 'min-h-0' : 'min-h-[360px] sm:min-h-[440px]'} overflow-hidden flex flex-col ${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-hidden bg-surface-1 p-3 sm:p-5 rounded-none border-0'
          : 'w-full'
      } ${className ?? ''}`}
      aria-label="Stock market performance heatmap"
      aria-busy={dataStatus?.loading || undefined}
    >
      {sampleData && (
        <p className="flex shrink-0 items-center gap-1.5 border-b border-hairline bg-brand-400/10 px-3 py-1.5 text-xs font-medium text-accent-ink">
          <FlaskConical className="size-3.5 shrink-0" aria-hidden />
          Sample data for testing
        </p>
      )}
      {dataStatus && <span role="status" aria-live="polite" className="sr-only">{dataStatus.message}</span>}
      {!embedded && dataStatus && <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-1 text-[10px] text-text-muted"><span>{dataStatus.message}</span>{dataStatus.onRetry && <button type="button" onClick={dataStatus.onRetry} aria-label={dataStatus.retryLabel} className="text-blue-500">Retry missing data</button>}</div>}
      {/* ── 1. ULTRA-COMPACT RESPONSIVE TOOLBAR (TradingView High-Density Polish) ── */}
      {embedded ? <HeatmapPanelToolbar
        primary={<select aria-label="Stock heatmap metric" className={heatmapSelect} value={metric} onChange={(event) => handleMetricSelect(event.target.value as HeatmapMetric)}>{(Object.keys(STOCK_METRICS) as HeatmapMetric[]).map((key) => <option key={key} value={key}>{STOCK_METRICS[key].shortLabel}</option>)}</select>}
        search={searchQuery} onSearch={setSearchQuery}
        filterLabel={selectedSector}
        onClearFilter={() => { setSelectedSector(null); setHovered(null); }}
        summary={dataStatus?.message ?? `${activeRows.length} stocks · ${density.grouped ? 'sectors' : 'flat'}`}
        trailing={dataStatus?.onRetry ? <button type="button" onClick={dataStatus.onRetry} aria-label={dataStatus.retryLabel ?? "Retry heatmap history"} title={dataStatus.retryLabel ?? "Retry missing historical data"} className="grid h-6 w-6 shrink-0 place-items-center rounded text-text-muted hover:bg-surface-3"><RefreshCw className="h-3.5 w-3.5" /></button> : undefined}
      >
        <label className="flex items-center justify-between gap-3">Size by<select className={heatmapSelect} value={sizeBy} onChange={(event) => setSizeBy(event.target.value as HeatmapSizeMetric)}><option value="marketCap">Market cap</option><option value="volume">Volume</option><option value="equal">Equal weight</option></select></label>
        <label className="flex items-center justify-between gap-3">Universe<select className={heatmapSelect} value={universeSize} onChange={(event) => setUniverseSize(event.target.value === 'all' ? 'all' : Number(event.target.value) as HeatmapUniverseSize)}>{[50, 100, 200, 'all'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All stocks' : `Top ${value}`}</option>)}</select></label>
        <label className="flex items-center justify-between gap-3">Group by<select className={heatmapSelect} value={groupMode} onChange={(event) => setGroupMode(event.target.value as 'sector' | 'flat')}><option value="sector">Sector</option><option value="flat">None</option></select></label>
        {selectedSector && <button type="button" onClick={() => setSelectedSector(null)} className="text-blue-500">Clear {selectedSector} zoom</button>}
      </HeatmapPanelToolbar> : (
        <div className="shrink-0 space-y-2 border-b border-hairline bg-surface-1 px-2.5 py-2.5 sm:px-3">
          {(selectedSector || !hideHeaderTitle) && (
            <div className="flex min-w-0 items-center gap-2 text-xs">
              {selectedSector ? (
                <>
                  <button type="button" onClick={() => setSelectedSector(null)} className="min-h-7 shrink-0 font-medium text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink">All sectors</button>
                  <ChevronRight className="size-3 shrink-0 text-text-muted" aria-hidden />
                  <span className="truncate font-semibold text-text-primary">{selectedSector}</span>
                </>
              ) : (
                <h2 className="font-semibold text-text-primary">Heatmap</h2>
              )}
            </div>
          )}

          <div className={compactToolbar ? 'grid gap-2' : 'flex items-center gap-2'}>
            <div className="flex min-w-0 items-center gap-2">
              <HeatmapChoices label="Heatmap metric" options={metrics} value={metric} onChange={handleMetricSelect} grow={compactToolbar} />
              {compactToolbar && !hideFullscreenButton && (
                <button type="button" onClick={toggleFullscreen} className={toolbarButton + ' w-9 px-0'} aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand to full screen'} title={isFullscreen ? 'Exit fullscreen' : 'Expand to full screen'}>
                  {isFullscreen ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
                </button>
              )}
            </div>

            {!compactToolbar && (
              <>
                <HeatmapChoices label="Number of stocks" options={universes} value={universeSize} onChange={setUniverseSize} />
                <HeatmapChoices label="Tile size" options={sizes} value={sizeBy} onChange={setSizeBy} />
                {!selectedSector && (
                  <button type="button" onClick={() => setGroupMode((prev) => (prev === 'sector' ? 'flat' : 'sector'))} className={toolbarButton} aria-label="Group by sector" aria-pressed={groupMode === 'sector'} title={groupMode === 'sector' ? 'Grouped by sector' : 'Flat view'}>
                    <Layers className="size-3.5" aria-hidden />
                    {groupMode === 'sector' ? 'Sector' : 'Flat'}
                  </button>
                )}
              </>
            )}

            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="relative flex min-w-0 flex-1 items-center rounded-lg border border-hairline-strong bg-surface-2 focus-within:border-accent-ink">
                <Search className="pointer-events-none absolute left-2.5 size-3.5 text-text-muted" aria-hidden />
                <input
                  type="text"
                  aria-label="Find a ticker"
                  placeholder="Find a ticker"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="min-h-9 w-full min-w-0 rounded-lg bg-transparent pr-7 pl-8 text-xs text-text-primary outline-none! placeholder:text-text-muted"
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear ticker search" className="absolute right-0.5 grid size-7 place-items-center rounded-md text-text-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink">
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
              {compactToolbar && (
                <OverlayContainerProvider>
                  <Popover>
                    <PopoverTrigger asChild>
                      <button type="button" className={toolbarButton} aria-label="Heatmap display options">
                        <SlidersHorizontal className="size-3.5" aria-hidden />
                        Display
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="end" sideOffset={8} aria-label="Heatmap display options" className="w-[min(18rem,calc(100vw-2rem))] space-y-3 rounded-xl border-hairline-strong bg-surface-1 p-3 text-sm shadow-elev-overlay">
                      <label className="flex items-center justify-between gap-4 font-medium text-text-secondary">
                        Stocks
                        <select aria-label="Stocks" value={universeSize} onChange={(event) => setUniverseSize(event.target.value === 'all' ? 'all' : Number(event.target.value) as HeatmapUniverseSize)} className={heatmapSelect + ' h-9 px-2 text-xs'}>
                          {universes.map((option) => <option key={option.value} value={option.value}>{option.value === 'all' ? 'All stocks' : `Top ${option.value}`}</option>)}
                        </select>
                      </label>
                      <label className="flex items-center justify-between gap-4 font-medium text-text-secondary">
                        Tile size
                        <select value={sizeBy} onChange={(event) => setSizeBy(event.target.value as HeatmapSizeMetric)} className={heatmapSelect + ' h-9 px-2 text-xs'}>
                          {sizes.map((option) => <option key={option.value} value={option.value}>{option.title}</option>)}
                        </select>
                      </label>
                      {!selectedSector && (
                        <label className="flex items-center justify-between gap-4 font-medium text-text-secondary">
                          Group by
                          <select value={groupMode} onChange={(event) => setGroupMode(event.target.value as 'sector' | 'flat')} className={heatmapSelect + ' h-9 px-2 text-xs'}>
                            <option value="sector">Sector</option>
                            <option value="flat">None</option>
                          </select>
                        </label>
                      )}
                    </PopoverContent>
                  </Popover>
                </OverlayContainerProvider>
              )}
              {!compactToolbar && !hideFullscreenButton && (
                <button type="button" onClick={toggleFullscreen} className={toolbarButton + ' w-9 px-0'} aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand to full screen'} title={isFullscreen ? 'Exit fullscreen' : 'Expand to full screen'}>
                  {isFullscreen ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 2. SQUARIFIED TREEMAP WORKSPACE (TradingView Visual Polish) ── */}
      <div
        ref={hostRef}
        className={`relative flex-1 w-full ${embedded ? 'min-h-0' : 'min-h-[180px]'} overflow-hidden bg-surface-deep select-none`}
        style={customHeight ? { minHeight: customHeight } : undefined}
      >
        {/* A. Sector Grouped View */}
        {mounted && layout.groups &&
          Object.values(layout.groups).map((group) => {
            const headerHeight = group.headerHeight ?? (width >= 768 ? 24 : 18);
            const symbolTiles = Object.values(group.symbols);

            return (
              <div
                key={group.id}
                className="absolute overflow-hidden rounded-none sm:rounded-xs border border-[#e1e4ea] dark:border-[#2a2e39] bg-[#f8f9fc] dark:bg-[#12151c] transition-all duration-200"
                style={{
                  left: group.x,
                  top: group.y,
                  width: group.width,
                  height: group.height,
                }}
              >
                {/* Sector Header: Clean Minimal TradingView Typography with Chevron */}
                <div
                  className="w-full flex items-center justify-between px-1.5 py-0.5 select-none"
                  style={{ height: headerHeight }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSector(group.name)}
                    className="flex items-center gap-1 min-w-0 max-w-full text-left cursor-pointer group hover:opacity-80 transition-opacity"
                    title={`Isolate sector: ${group.name}`}
                  >
                    <span className={`${headerHeight <= 16 ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'} font-semibold text-text-primary tracking-tight truncate group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors`}>
                      {group.name}
                    </span>
                    {headerHeight > 16 && (
                      <ChevronRight className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-text-muted group-hover:text-blue-500 dark:group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    )}
                  </button>
                </div>

                {/* Inner Stock Tiles (Calculated by TradingView buildHeatmapLayout) */}
                {symbolTiles.map((tile) => {
                  const row = tile.data;
                  const value = metricConfig.value(row);
                  const isBandMatch = selectedBandConfig
                    ? selectedBandConfig.matches(value)
                    : true;
                  const isSearchMatch = cleanQuery
                    ? row.symbol.toLowerCase().includes(cleanQuery) ||
                      row.name.toLowerCase().includes(cleanQuery)
                    : true;
                  const isSpotlight = cleanQuery && isSearchMatch;
                  const isDimmed = !isBandMatch || (cleanQuery && !isSearchMatch);
                  const bgColor = getStockMetricColor(metricConfig, value, isLight);
                  const tileContent = renderStockTileInner(row, value, metricConfig, tile.width, tile.height, bgColor);

                  return (
                    <button
                      key={row.symbol}
                      type="button"
                      onClick={() => onOpen(row.symbol)}
                      onPointerEnter={(e) => {
                        const bounds = hostRef.current?.getBoundingClientRect();
                        if (!bounds) return;
                        setHovered({
                          row,
                          x: e.clientX - bounds.left,
                          y: e.clientY - bounds.top,
                        });
                      }}
                      onPointerLeave={() => setHovered(null)}
                      onFocus={() =>
                        setHovered({
                          row,
                          x: tile.x + tile.width / 2,
                          y: tile.y + tile.height / 2,
                        })
                      }
                      onBlur={() => setHovered(null)}
                      className={`absolute overflow-hidden rounded-none text-white outline-none ring-1 ring-black/15 dark:ring-black/35 transition-[background-color,filter,opacity,box-shadow,transform] duration-200 ease-out hover:z-30 hover:scale-[1.015] hover:brightness-110 hover:shadow-lg hover:ring-2 hover:ring-white/90 ${
                        isSpotlight
                          ? 'z-30 ring-2 ring-blue-400 scale-[1.02] shadow-xl brightness-110'
                          : isDimmed
                            ? 'opacity-20 grayscale-[40%]'
                            : 'opacity-100'
                      }`}
                      style={{
                        left: tile.x - group.x,
                        top: tile.y - group.y,
                        width: tile.width,
                        height: tile.height,
                        backgroundColor: bgColor,
                      }}
                      aria-label={tileContent.label}
                    >
                      {tileContent.content}
                    </button>
                  );
                })}
              </div>
            );
          })}

        {/* B. Flat or Isolated Sector Layout */}
        {mounted && layout.symbols &&
          Object.values(layout.symbols).map((tile) => {
            const row = tile.data;
            const value = metricConfig.value(row);
            const isBandMatch = selectedBandConfig
              ? selectedBandConfig.matches(value)
              : true;
            const isSearchMatch = cleanQuery
              ? row.symbol.toLowerCase().includes(cleanQuery) ||
                row.name.toLowerCase().includes(cleanQuery)
              : true;
            const isSpotlight = cleanQuery && isSearchMatch;
            const isDimmed = !isBandMatch || (cleanQuery && !isSearchMatch);
            const bgColor = getStockMetricColor(metricConfig, value, isLight);
            const tileContent = renderStockTileInner(row, value, metricConfig, tile.width, tile.height, bgColor);

            return (
              <button
                key={row.symbol}
                type="button"
                onClick={() => onOpen(row.symbol)}
                onPointerEnter={(e) => {
                  const bounds = hostRef.current?.getBoundingClientRect();
                  if (!bounds) return;
                  setHovered({
                    row,
                    x: e.clientX - bounds.left,
                    y: e.clientY - bounds.top,
                  });
                }}
                onPointerLeave={() => setHovered(null)}
                className={`absolute overflow-hidden rounded-none text-white outline-none ring-1 ring-black/15 dark:ring-black/35 transition-[background-color,filter,opacity,box-shadow,transform] duration-200 ease-out hover:z-30 hover:scale-[1.015] hover:brightness-110 hover:shadow-lg hover:ring-2 hover:ring-white/90 ${
                  isSpotlight
                    ? 'z-30 ring-2 ring-blue-400 scale-[1.02] shadow-xl brightness-110'
                    : isDimmed
                      ? 'opacity-20 grayscale-[40%]'
                      : 'opacity-100'
                }`}
                style={{
                  left: tile.x,
                  top: tile.y,
                  width: tile.width,
                  height: tile.height,
                  backgroundColor: bgColor,
                }}
                aria-label={tileContent.label}
              >
                {tileContent.content}
              </button>
            );
          })}

        {/* ── 3. FLOATING RICH HOVER TOOLTIP (Smart Viewport Boundary Flipping) ── */}
        {hovered && (() => {
          const TOOLTIP_WIDTH = 224;
          const TOOLTIP_HEIGHT = 188;

          // Flip horizontally if tooltip would overflow right edge
          const flipX = hovered.x + 16 + TOOLTIP_WIDTH > width - 12;
          const left = flipX
            ? Math.max(10, hovered.x - TOOLTIP_WIDTH - 12)
            : Math.max(10, Math.min(hovered.x + 16, width - TOOLTIP_WIDTH - 10));

          // Flip vertically if tooltip would overflow bottom edge
          const flipY = hovered.y + 16 + TOOLTIP_HEIGHT > height - 12;
          const top = flipY
            ? Math.max(10, hovered.y - TOOLTIP_HEIGHT - 12)
            : Math.max(10, Math.min(hovered.y + 16, height - TOOLTIP_HEIGHT - 10));

          return (
            <div
              className="pointer-events-none absolute z-50 min-w-[220px] rounded-2xl border border-line bg-surface-1/95 p-3.5 text-text-primary shadow-2xl backdrop-blur-md transition-all duration-75 animate-in fade-in"
              style={{ left, top }}
            >
              {/* Header: Logo, Symbol, Name, Sector */}
              <div className="flex items-center gap-2.5 pb-2.5 border-b border-line">
                <SymbolIcon
                  symbol={hovered.row.symbol}
                  type={hovered.row.instrumentType === 'crypto' ? 'crypto' : 'stock'}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-text-primary tracking-tight">
                      {hovered.row.symbol}
                    </span>
                    {hovered.row.exchange && (
                      <span className="rounded bg-surface-3 px-1.5 py-0.2 text-[8px] font-mono text-text-muted">
                        {hovered.row.exchange}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] text-text-muted max-w-[150px]">
                    {hovered.row.name}
                  </div>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="mt-2.5 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-text-muted">Price</span>
                  <span className="font-mono font-semibold text-text-primary">
                    {hovered.row.price != null ? `$${hovered.row.price.toFixed(2)}` : '—'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-text-muted">{metricConfig.label}</span>
                  <span
                    className={`font-mono font-bold ${
                      (metricConfig.value(hovered.row) ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {metricConfig.format(metricConfig.value(hovered.row))}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-text-muted">Market Cap</span>
                  <span className="font-mono text-text-secondary">
                    {formatCompactUSD(hovered.row.marketCap)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-text-muted">Volume</span>
                  <span className="font-mono text-text-secondary">
                    {formatVolume(hovered.row.volume)}
                  </span>
                </div>

                {hovered.row.sector && (
                  <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-line text-[10px]">
                    <span className="text-text-muted">Sector</span>
                    <span className="truncate max-w-[130px] font-medium text-text-secondary">
                      {hovered.row.sector}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── 4. TRADINGVIEW SIGNATURE CONTINUOUS SPECTRUM BOTTOM BAR (Module 276275) ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-hairline bg-surface-1 px-2.5 py-2 text-[11px] text-text-secondary select-none sm:px-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {/* Continuous Connected Spectrum Bar */}
          <div
            className="flex items-stretch rounded-md p-0.5 bg-surface-2/80 border border-line shadow-2xs"
            role="group"
            aria-label="Filter heatmap by performance spectrum"
          >
            {metricConfig.bands.map((band, idx) => {
              const isSelected = selectedBand === band.id;
              const isFirst = idx === 0;
              const isLast = idx === metricConfig.bands.length - 1;
              const bandColor = isLight ? band.colorLight : band.colorDark;
              const shortLabel = band.shortLabel ?? band.label;

              return (
                <button
                  key={band.id}
                  type="button"
                  onClick={() =>
                    setSelectedBand((curr) => (curr === band.id ? null : band.id))
                  }
                  className={`group relative flex min-h-6 min-w-[26px] flex-col items-center justify-center rounded-sm transition-opacity focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-accent-ink sm:min-w-8 ${
                    selectedBand && !isSelected
                      ? 'opacity-30 hover:opacity-75'
                      : 'opacity-100'
                  }`}
                  title={`${band.label} · Click to isolate`}
                  aria-pressed={isSelected}
                >
                  {/* Tick label above the segment */}
                  <span
                    className={`text-[8px] sm:text-[9px] font-mono leading-tight mb-0.5 transition-colors ${
                      isSelected
                        ? 'text-text-primary font-bold'
                        : 'text-text-muted group-hover:text-text-primary'
                    }`}
                  >
                    {shortLabel}
                  </span>

                  {/* Connected bar segment */}
                  <span
                    className={`h-1.5 sm:h-2 w-full transition-all ${
                      isFirst ? 'rounded-l-xs' : ''
                    } ${isLast ? 'rounded-r-xs' : ''} ${
                      isSelected
                        ? 'ring-2 ring-blue-500 scale-y-125 z-10 shadow-xs'
                        : 'group-hover:brightness-110'
                    }`}
                    style={{ backgroundColor: bandColor }}
                  />
                </button>
              );
            })}
          </div>

          {/* Quick Clear Band Filter Button */}
          {selectedBandConfig && (
            <button
              type="button"
              onClick={() => setSelectedBand(null)}
              className="text-[9px] sm:text-[10px] font-semibold text-text-secondary hover:text-text-primary bg-surface-2 hover:bg-surface-3 px-1.5 py-0.5 rounded-md border border-line transition-colors shadow-2xs whitespace-nowrap"
              title="Reset band filter"
            >
              Reset ✕
            </button>
          )}
        </div>

        {/* Advance/Decline Counts & Universe Stock Count */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
          {(metric === 'overview' || metric === 'performance') && unavailableCount < activeRows.length && (
            <div className="flex items-center gap-2 font-semibold">
              <span className="flex items-center gap-1 text-positive">
                <span className="size-1.5 rounded-full bg-positive" aria-hidden />
                {positiveCount} up
              </span>
              <span className="flex items-center gap-1 text-negative">
                <span className="size-1.5 rounded-full bg-negative" aria-hidden />
                {negativeCount} down
              </span>
            </div>
          )}
          {unavailableCount > 0 && <span title="No data for the selected metric">{unavailableCount} unavailable</span>}
          <span>{activeRows.length} stocks</span>
        </div>
      </div>
    </section>
  );
}
