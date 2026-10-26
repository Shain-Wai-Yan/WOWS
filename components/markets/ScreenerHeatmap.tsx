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
} from 'lucide-react';
import SymbolIcon from '@/components/trade/SymbolIcon';
import HeatmapPanelToolbar, { heatmapSelect } from '@/components/workstation/HeatmapPanelToolbar';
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

  if (!stack.showLogo && !stack.showSymbol && !stack.showValue) {
    return null;
  }

  let iconSize: 'xs' | 'sm' | 'md' | 'lg' = 'xs';
  let iconClass = '!h-3.5 !w-3.5 rounded-full bg-white ring-1 ring-white/30 shadow-2xs shrink-0 pointer-events-none';

  if (stack.logoSize >= 56) {
    iconSize = 'lg';
    iconClass = '!h-9 !w-9 sm:!h-10 sm:!w-10 rounded-full bg-white ring-2 ring-white/60 shadow-md shrink-0 pointer-events-none';
  } else if (stack.logoSize >= 36) {
    iconSize = 'md';
    iconClass = '!h-7 !w-7 rounded-full bg-white ring-1 ring-white/50 shadow-sm shrink-0 pointer-events-none';
  } else if (stack.logoSize >= 22) {
    iconSize = 'sm';
    iconClass = '!h-5 !w-5 sm:!h-5.5 sm:!w-5.5 rounded-full bg-white ring-1 ring-white/40 shadow-xs shrink-0 pointer-events-none';
  } else if (stack.logoSize >= 14) {
    iconSize = 'xs';
    iconClass = '!h-3.5 !w-3.5 rounded-full bg-white ring-1 ring-white/30 shadow-2xs shrink-0 pointer-events-none';
  }

  return (
    <span
      className="flex h-full w-full min-w-0 flex-col items-center justify-center overflow-hidden px-1 py-0.5 text-center select-none"
      style={{
        color: textColor,
        textShadow: textColor === '#ffffff' ? '0 1px 2px rgba(0,0,0,0.75)' : 'none',
      }}
    >
      {stack.showLogo && (
        <SymbolIcon
          symbol={row.symbol}
          type="stock"
          size={iconSize}
          className={`${iconClass} ${stack.showSymbol || stack.showValue ? 'mb-1' : ''}`}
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
  );
}

export interface ScreenerHeatmapProps {
  embedded?: boolean;
  dataStatus?: { message: string; loading: boolean; onRetry?: () => void };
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
  const [universeSize, setUniverseSize] = useState<HeatmapUniverseSize>(initialUniverseSize);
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
        const w = Math.max(embedded ? 1 : 260, Math.floor(rect.width));
        const defaultH = isFullscreen
          ? (typeof window !== 'undefined' ? window.innerHeight - 110 : 700)
          : (customHeight ?? (w < 640 ? 460 : 540));
        const h = Math.max(embedded ? 1 : 260, Math.floor(embedded ? rect.height : (rect.height || defaultH)));
        setDimensions((curr) => (curr.width === w && curr.height === h ? curr : { width: w, height: h }));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, [isFullscreen, customHeight, embedded]);

  const { width, height } = dimensions;
  const metricConfig = STOCK_METRICS[metric] ?? STOCK_METRICS.overview;

  // Search query sanitization
  const cleanQuery = searchQuery.trim().toLowerCase();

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

  const selectedBandConfig = selectedBand
    ? metricConfig.bands.find((b) => b.id === selectedBand) ?? null
    : null;

  return (
    <section
      ref={containerRef}
      className={`relative bg-surface-1 border-x-0 sm:border border-hairline rounded-none sm:rounded-xl w-full h-full ${embedded ? 'min-h-0' : 'min-h-[380px] sm:min-h-[480px]'} overflow-hidden flex flex-col transition-all duration-200 ${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-hidden bg-surface-1 p-3 sm:p-5 rounded-none border-0'
          : 'w-full'
      } ${className ?? ''}`}
      aria-label="Stock market performance heatmap"
      aria-busy={dataStatus?.loading || undefined}
    >
      {dataStatus && <span role="status" aria-live="polite" className="sr-only">{dataStatus.message}</span>}
      {!embedded && dataStatus && <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-1 text-[10px] text-text-muted"><span>{dataStatus.message}</span>{dataStatus.onRetry && <button type="button" onClick={dataStatus.onRetry} className="text-blue-500">Retry missing data</button>}</div>}
      {/* ── 1. ULTRA-COMPACT RESPONSIVE TOOLBAR (TradingView High-Density Polish) ── */}
      {embedded ? <HeatmapPanelToolbar
        primary={<select aria-label="Stock heatmap metric" className={heatmapSelect} value={metric} onChange={(event) => handleMetricSelect(event.target.value as HeatmapMetric)}>{(Object.keys(STOCK_METRICS) as HeatmapMetric[]).map((key) => <option key={key} value={key}>{STOCK_METRICS[key].shortLabel}</option>)}</select>}
        search={searchQuery} onSearch={setSearchQuery}
        filterLabel={selectedSector}
        onClearFilter={() => { setSelectedSector(null); setHovered(null); }}
        summary={dataStatus?.message ?? `${activeRows.length} stocks · ${density.grouped ? 'sectors' : 'flat'}`}
        trailing={dataStatus?.onRetry ? <button type="button" onClick={dataStatus.onRetry} aria-label="Retry heatmap history" title="Retry missing historical data" className="grid h-6 w-6 shrink-0 place-items-center rounded text-text-muted hover:bg-surface-3"><RefreshCw className="h-3.5 w-3.5" /></button> : undefined}
      >
        <label className="flex items-center justify-between gap-3">Size by<select className={heatmapSelect} value={sizeBy} onChange={(event) => setSizeBy(event.target.value as HeatmapSizeMetric)}><option value="marketCap">Market cap</option><option value="volume">Volume</option><option value="equal">Equal weight</option></select></label>
        <label className="flex items-center justify-between gap-3">Universe<select className={heatmapSelect} value={universeSize} onChange={(event) => setUniverseSize(event.target.value === 'all' ? 'all' : Number(event.target.value) as HeatmapUniverseSize)}>{[50, 100, 200, 'all'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All stocks' : `Top ${value}`}</option>)}</select></label>
        <label className="flex items-center justify-between gap-3">Group by<select className={heatmapSelect} value={groupMode} onChange={(event) => setGroupMode(event.target.value as 'sector' | 'flat')}><option value="sector">Sector</option><option value="flat">None</option></select></label>
        {selectedSector && <button type="button" onClick={() => setSelectedSector(null)} className="text-blue-500">Clear {selectedSector} zoom</button>}
      </HeatmapPanelToolbar> : <div className="flex flex-wrap items-center justify-between gap-1 sm:gap-1.5 border-b border-hairline px-2 sm:px-3 py-1 sm:py-1.5 bg-surface-1 shrink-0">
        {/* Left: Sector Isolation Breadcrumb or Optional Compact Title */}
        {(selectedSector || !hideHeaderTitle) && (
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
            {selectedSector ? (
              <div className="flex items-center gap-1 text-[10px] sm:text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedSector(null)}
                  className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-medium text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors shadow-2xs"
                >
                  All
                </button>
                <ChevronRight className="h-2.5 w-2.5 text-text-muted shrink-0" />
                <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 font-semibold text-blue-600 dark:text-blue-400 border border-blue-500/20 truncate max-w-[90px] sm:max-w-[140px]">
                  {selectedSector}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSector(null)}
                  className="text-text-muted hover:text-text-primary text-[10px] ml-0.5"
                  title="Clear sector filter"
                >
                  ✕
                </button>
              </div>
            ) : (
              <h2 className="text-xs sm:text-sm font-bold text-text-primary flex items-center gap-1.5">
                <span>Heatmap</span>
                <span className="rounded-md bg-surface-3 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-semibold text-text-muted">
                  {activeRows.length}
                </span>
              </h2>
            )}
          </div>
        )}

        {/* Right / Main: Compact Segmented Controls (Always 1 single row on >= 520px) */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 ml-auto">
          {/* Metric Switcher (1D | 1M | RSI | EPS | Div) */}
          <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5 text-[10px] sm:text-xs shadow-2xs shrink-0">
            {(Object.keys(STOCK_METRICS) as HeatmapMetric[]).map((mKey) => {
              const conf = STOCK_METRICS[mKey];
              const active = metric === mKey;
              return (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => handleMetricSelect(mKey)}
                  className={`rounded-md px-1.5 sm:px-2 py-0.5 sm:py-1 font-medium transition-all duration-150 whitespace-nowrap text-[10px] sm:text-xs ${
                    active
                      ? 'bg-surface-1 text-text-primary font-bold shadow-xs border border-line/60'
                      : 'text-text-muted hover:text-text-primary hover:bg-surface-3/60'
                  }`}
                  title={conf.description}
                >
                  <span className={width < 1180 ? 'hidden' : 'inline'}>{conf.shortLabel}</span>
                  <span className={width < 1180 ? 'inline font-semibold' : 'hidden'}>{conf.ultraShortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Universe Size Selector (50 / 100 / 200 / All) */}
          <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5 text-[10px] sm:text-xs shadow-2xs shrink-0">
            <span className={`px-1.5 py-0.5 sm:py-1 text-[9px] font-semibold text-text-muted uppercase tracking-wider ${width < 1180 ? 'hidden' : 'inline'}`}>
              Qty
            </span>
            {([50, 100, 200, 'all'] as HeatmapUniverseSize[]).map((sz) => {
              if (width < 540 && sz === 200) return null;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setUniverseSize(sz)}
                  className={`rounded-md px-1.5 sm:px-2 py-0.5 sm:py-1 font-medium transition-all duration-150 whitespace-nowrap ${
                    universeSize === sz
                      ? 'bg-surface-1 text-text-primary font-bold shadow-xs border border-line/60'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                  title={`Show top ${sz} stocks`}
                >
                  {sz === 'all' ? 'All' : sz}
                </button>
              );
            })}
          </div>

          {/* Sizing Metric Selector (Cap / Vol / Equal) */}
          <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5 text-[10px] sm:text-xs shadow-2xs shrink-0">
            <button
              type="button"
              onClick={() => setSizeBy('marketCap')}
              className={`rounded-md px-1.5 sm:px-2 py-0.5 sm:py-1 font-medium transition-all duration-150 whitespace-nowrap ${
                sizeBy === 'marketCap'
                  ? 'bg-surface-1 text-text-primary font-bold shadow-xs border border-line/60'
                  : 'text-text-muted hover:text-text-primary'
              }`}
              title="Size blocks by Market Capitalization"
            >
              Cap
            </button>
            <button
              type="button"
              onClick={() => setSizeBy('volume')}
              className={`rounded-md px-1.5 sm:px-2 py-0.5 sm:py-1 font-medium transition-all duration-150 whitespace-nowrap ${
                sizeBy === 'volume'
                  ? 'bg-surface-1 text-text-primary font-bold shadow-xs border border-line/60'
                  : 'text-text-muted hover:text-text-primary'
              }`}
              title="Size blocks by Traded Dollar Volume"
            >
              Vol
            </button>
            {width >= 860 && (
              <button
                type="button"
                onClick={() => setSizeBy('equal')}
                className={`rounded-md px-1.5 sm:px-2 py-0.5 sm:py-1 font-medium transition-all duration-150 whitespace-nowrap ${
                  sizeBy === 'equal'
                    ? 'bg-surface-1 text-text-primary font-bold shadow-xs border border-line/60'
                    : 'text-text-muted hover:text-text-primary'
                }`}
                title="Equal block sizing"
              >
                Equal
              </button>
            )}
          </div>

          {/* Grouping Mode Toggle (Sector vs Flat) */}
          {!selectedSector && (
            <button
              type="button"
              onClick={() => setGroupMode((prev) => (prev === 'sector' ? 'flat' : 'sector'))}
              className={`rounded-lg border px-1.5 sm:px-2 py-0.5 sm:py-1 text-[10px] sm:text-xs font-medium flex items-center gap-1 transition-colors shadow-2xs shrink-0 whitespace-nowrap ${
                groupMode === 'sector'
                  ? 'bg-surface-2 border-line text-text-primary font-semibold'
                  : 'border-line/70 bg-surface-2/60 text-text-muted hover:text-text-primary hover:bg-surface-2'
              }`}
              title={groupMode === 'sector' ? 'Grouped by Sector (Click for flat view)' : 'Flat view (Click to group by sector)'}
            >
              <Layers className="h-3 w-3 text-text-muted" />
              <span className={width < 960 ? 'hidden' : 'inline'}>{groupMode === 'sector' ? 'Sector' : 'Flat'}</span>
            </button>
          )}

          {/* Quick Spotlight Search */}
          <div className="relative shrink-0">
            <Search className="h-3 w-3 absolute left-1.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            <input
              type="text"
              placeholder={width < 640 ? 'Find...' : 'Find ticker...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-6 sm:h-6.5 w-18 xs:w-22 sm:w-26 rounded-lg border border-line bg-surface-2 pl-5 sm:pl-5.5 pr-4 text-[10px] sm:text-[11px] text-text-primary placeholder:text-text-muted outline-none focus:border-line-strong focus:bg-surface-1 focus:w-32 transition-all shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          {/* Fullscreen Expand / Collapse Button */}
          {!hideFullscreenButton && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="h-6 sm:h-6.5 w-6 sm:w-6.5 rounded-lg border border-line bg-surface-2 hover:bg-surface-3 flex items-center justify-center text-text-muted hover:text-text-primary transition-colors shadow-2xs shrink-0 cursor-pointer"
              title={isFullscreen ? 'Exit fullscreen' : 'Expand to full screen'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand to full screen'}
            >
              {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          )}
        </div>
      </div>

      }

      {/* ── 2. SQUARIFIED TREEMAP WORKSPACE (TradingView Visual Polish) ── */}
      <div
        ref={hostRef}
        className={`relative flex-1 w-full ${embedded ? 'min-h-0' : 'min-h-[280px]'} overflow-hidden bg-[#eef1f6] dark:bg-[#0b0e14] border-x-0 sm:border border-hairline rounded-none sm:rounded-lg select-none transition-colors duration-200`}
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
                      aria-label={`${row.symbol}, ${row.name}, ${metricConfig.label} ${metricConfig.format(value)}`}
                    >
                      {renderStockTileInner(row, value, metricConfig, tile.width, tile.height, bgColor)}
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
                aria-label={`${row.symbol}, ${row.name}, ${metricConfig.label} ${metricConfig.format(value)}`}
              >
                {renderStockTileInner(row, value, metricConfig, tile.width, tile.height, bgColor)}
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
                  className="rounded-full bg-white shadow-xs shrink-0 ring-1 ring-line"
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
      <div className="flex items-center justify-between gap-y-1.5 gap-x-2 sm:gap-x-3 px-2 sm:px-3 py-1 sm:py-1.5 border-t border-hairline bg-surface-1/95 text-[10px] text-text-muted select-none shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar">
          {/* Continuous Connected Spectrum Bar */}
          <div
            className="flex items-stretch rounded-md p-0.5 bg-surface-2/80 border border-line shadow-2xs"
            role="toolbar"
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
                  className={`group relative flex flex-col items-center justify-center min-w-[26px] sm:min-w-[36px] transition-all cursor-pointer ${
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
        <div className="flex items-center gap-1.5 sm:gap-2.5 ml-auto text-[9px] sm:text-[10px] text-text-muted shrink-0">
          {(metric === 'overview' || metric === 'performance' || metric === 'valuation') && (
            <div className="flex items-center gap-1 sm:gap-1.5 font-medium px-1.5 py-0.5 rounded-md bg-surface-2/60 border border-line/50">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block shadow-xs" />
                {positiveCount} <span className="hidden xs:inline">gain</span>
              </span>
              <span className="text-text-muted/40">/</span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 inline-block shadow-xs" />
                {negativeCount} <span className="hidden xs:inline">loss</span>
              </span>
            </div>
          )}

          {metricValues.some((value) => value == null) && <span className={width < 440 ? "hidden" : undefined} title="No data for the selected metric">{metricValues.filter((value) => value == null).length} unavailable</span>}
          <div className={`items-center gap-1 font-mono ${width < 440 ? 'hidden' : 'flex'}`}>
            <span>{activeRows.length} stocks</span>
            {width >= 720 && <span className="text-text-muted/60">· Squarified</span>}
          </div>
        </div>
      </div>
    </section>
  );
}
