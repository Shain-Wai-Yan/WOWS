'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Maximize2,
  Minimize2,
  RefreshCw,
  ChevronRight,
  Layers,
  Search,
  X,
  ChevronLeft,
} from 'lucide-react';
import SymbolLogo from '@/components/SymbolLogo';
import HeatmapPanelToolbar, { heatmapSelect } from '@/components/workstation/HeatmapPanelToolbar';
import { heatmapDensity } from '@/lib/workstation/heatmap-density';
import useResolvedTheme from '@/hooks/useResolvedTheme';
import {
  CryptoScreenerRow,
  formatTvCompact,
} from '@/lib/market-engine/crypto-screener';
import {
  Rect,
  Weighted,
  BANDS,
  getTileColor,
  formatChange,
  squarifyTreemap,
} from '@/lib/market-engine/crypto-heatmap-engine';

export type HeatmapTimeframe = '24h' | '1h' | '7d';
export type HeatmapSizeMetric = 'marketCap' | 'tradedVolume';
export type HeatmapGroupMode = 'category' | 'flat';
export type HeatmapUniverseSize = 50 | 100 | 200;

interface CategoryGroup {
  name: string;
  rows: CryptoScreenerRow[];
  weight: number;
  totalMarketCap: number;
  totalVolume: number;
  avgChange: number;
}

export default function CryptoHeatmap({ embedded = false, onSelectSymbol }: {
  embedded?: boolean;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const treemapBoxRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const requestGenerationRef = useRef(0);

  // Theme resolution (light / dark aware)
  const resolvedTheme = useResolvedTheme();
  const isLight = resolvedTheme === 'light';

  const [rows, setRows] = useState<CryptoScreenerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Controls & Filters
  const [timeframe, setTimeframe] = useState<HeatmapTimeframe>('24h');
  const [sizeBy, setSizeBy] = useState<HeatmapSizeMetric>('marketCap');
  const [groupMode, setGroupMode] = useState<HeatmapGroupMode>('category');
  const [universeSize, setUniverseSize] = useState<HeatmapUniverseSize>(100);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Canvas Dimensions
  const [dimensions, setDimensions] = useState({ width: 880, height: 560 });

  // Floating Hover Tooltip
  const [hovered, setHovered] = useState<{
    row: CryptoScreenerRow;
    x: number;
    y: number;
  } | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const generation = ++requestGenerationRef.current;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadFailed(false);

    try {
      const res = await fetch('/api/crypto/screener', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json.data) && generation === requestGenerationRef.current) {
        setRows(json.data);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.warn('[CryptoHeatmap] Failed to load data:', err);
        if (generation === requestGenerationRef.current) setLoadFailed(true);
      }
    } finally {
      if (generation === requestGenerationRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidates whichever request is current at cleanup time
      requestGenerationRef.current++;
      requestRef.current?.abort();
    };
  }, [loadData]);

  // Dynamic ResizeObserver matching parent container
  useEffect(() => {
    const node = treemapBoxRef.current;
    if (!node) return;
    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.max(embedded ? 1 : 280, Math.floor(rect.width));
      const defaultHeight = isFullscreen ? window.innerHeight - 110 : 560;
      const h = Math.max(embedded ? 1 : 380, Math.floor(embedded ? rect.height : (rect.height || defaultHeight)));
      setDimensions((current) => current.width === w && current.height === h ? current : { width: w, height: h });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [isFullscreen, embedded]);

  // Fullscreen Handler
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const density = heatmapDensity(dimensions.width, dimensions.height, universeSize, groupMode === 'category');
  const shownCount = embedded && !searchQuery && !selectedCategory ? density.count : universeSize;

  // Filter universe by user-selected size (50, 100, 200)
  const universeRows = useMemo(() => {
    return rows.slice(0, shownCount);
  }, [rows, shownCount]);

  // Active rows (filtered by selected category if zoomed in)
  const activeRows = useMemo(() => {
    if (selectedCategory) {
      return universeRows.filter((r) => r.category === selectedCategory);
    }
    return universeRows;
  }, [universeRows, selectedCategory]);

  const getMetricValue = useCallback(
    (row: CryptoScreenerRow) => {
      if (timeframe === '1h') return row.change1h;
      if (timeframe === '7d') return row.change7d;
      return row.change24h;
    },
    [timeframe],
  );

  // Market Breadth counts
  const positiveCount = useMemo(() => {
    return activeRows.filter((r) => (getMetricValue(r) ?? 0) > 0).length;
  }, [activeRows, getMetricValue]);

  const negativeCount = useMemo(() => {
    return activeRows.filter((r) => (getMetricValue(r) ?? 0) < 0).length;
  }, [activeRows, getMetricValue]);

  // Power-scaling ensures mega caps (BTC/ETH) command attention while mid-caps remain clearly legible
  const getScaledWeight = useCallback(
    (r: CryptoScreenerRow) => {
      const raw = sizeBy === 'tradedVolume' ? r.tradedVolume : r.marketCap;
      return Math.pow(Math.max(1_000, raw || 1_000), 0.64);
    },
    [sizeBy],
  );

  // Squarified Treemap Construction
  const { positionedGroups, flatTiles } = useMemo(() => {
    const { width, height } = dimensions;
    if (activeRows.length === 0 || width <= 0 || height <= 0) {
      return { positionedGroups: [], flatTiles: [] };
    }

    // Flat mode or isolated single category view
    if (groupMode === 'flat' || (embedded && !density.grouped) || selectedCategory) {
      const items: Weighted<CryptoScreenerRow>[] = activeRows.map((r) => ({
        item: r,
        weight: getScaledWeight(r),
      }));
      const tiles = squarifyTreemap(items, { x: 0, y: 0, width, height }, 2);
      return { positionedGroups: [], flatTiles: tiles };
    }

    // Sector grouped mode
    const byCategory = new Map<string, CryptoScreenerRow[]>();
    for (const r of activeRows) {
      const cat = r.category || 'Other';
      const list = byCategory.get(cat) ?? [];
      list.push(r);
      byCategory.set(cat, list);
    }

    const groups: CategoryGroup[] = Array.from(byCategory.entries())
      .map(([name, catRows]) => {
        const sortedRows = catRows.sort((a, b) => getScaledWeight(b) - getScaledWeight(a));
        const groupWeight = sortedRows.reduce((sum, r) => sum + getScaledWeight(r), 0);
        const totalMarketCap = sortedRows.reduce((sum, r) => sum + (r.marketCap || 0), 0);
        const totalVolume = sortedRows.reduce((sum, r) => sum + (r.tradedVolume || 0), 0);
        const validChanges = sortedRows
          .map((r) => getMetricValue(r))
          .filter((v): v is number => v != null && Number.isFinite(v));
        const avgChange = validChanges.length > 0
          ? validChanges.reduce((s, v) => s + v, 0) / validChanges.length
          : 0;

        return {
          name,
          rows: sortedRows,
          weight: groupWeight,
          totalMarketCap,
          totalVolume,
          avgChange,
        };
      })
      .sort((a, b) => b.weight - a.weight);

    // 1. Squarify sectors across the canvas
    const groupWeights: Weighted<CategoryGroup>[] = groups.map((g) => ({
      item: g,
      weight: g.weight,
    }));
    const posGroups = squarifyTreemap(groupWeights, { x: 0, y: 0, width, height }, 4);

    return { positionedGroups: posGroups, flatTiles: [] };
  }, [activeRows, dimensions, groupMode, selectedCategory, getScaledWeight, getMetricValue, embedded, density.grouped]);

  const selectedBandConfig = useMemo(() => {
    return selectedBand ? BANDS.find((b) => b.id === selectedBand) ?? null : null;
  }, [selectedBand]);

  const timeframeLabel =
    timeframe === '1h' ? '1H Change' : timeframe === '7d' ? '7D Change' : '24H Change';

  // Search filter query normalized
  const cleanQuery = searchQuery.trim().toLowerCase();

  return (
    <section
      ref={containerRef}
      className={`neu-card rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden flex flex-col w-full transition-colors duration-200 ${
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none bg-surface-0 p-3 sm:p-4 overflow-hidden'
          : embedded ? 'h-full min-h-0' : 'h-full min-h-[520px] sm:min-h-[580px] lg:min-h-[640px]'
      }`}
      aria-label="Cryptocurrency market performance heatmap"
    >
      {/* ─────────────────────────────────────────────────────────────
          1. HEADER WITH METRIC SUMMARY & SEGMENTED CONTROLS (TV standard)
          ───────────────────────────────────────────────────────────── */}
      {embedded ? <HeatmapPanelToolbar
        primary={<select aria-label="Crypto heatmap timeframe" className={heatmapSelect} value={timeframe} onChange={(event) => setTimeframe(event.target.value as HeatmapTimeframe)}>{(['24h', '1h', '7d'] as const).map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select>}
        search={searchQuery} onSearch={setSearchQuery}
        filterLabel={selectedCategory}
        onClearFilter={() => { setSelectedCategory(null); setHovered(null); }}
        summary={`${activeRows.length} assets · ${density.grouped ? 'sectors' : 'flat'}${selectedCategory ? ` · ${selectedCategory}` : ''}`}
      >
        <label className="flex items-center justify-between gap-3">Size by<select className={heatmapSelect} value={sizeBy} onChange={(event) => setSizeBy(event.target.value as HeatmapSizeMetric)}><option value="marketCap">Market cap</option><option value="tradedVolume">24h volume</option></select></label>
        <label className="flex items-center justify-between gap-3">Universe<select className={heatmapSelect} value={universeSize} onChange={(event) => setUniverseSize(Number(event.target.value) as HeatmapUniverseSize)}>{[50, 100, 200].map((count) => <option key={count} value={count}>Top {count}</option>)}</select></label>
        <label className="flex items-center justify-between gap-3">Group by<select className={heatmapSelect} value={groupMode} onChange={(event) => setGroupMode(event.target.value as HeatmapGroupMode)}><option value="category">Sector</option><option value="flat">None</option></select></label>
        {selectedCategory && <button type="button" onClick={() => setSelectedCategory(null)} className="text-blue-500">Clear {selectedCategory} zoom</button>}
        <div className="flex gap-1" aria-label="Crypto performance filters">{BANDS.map((band) => <button type="button" key={band.id} aria-label={`Highlight ${band.label}`} aria-pressed={selectedBand === band.id} title={band.label} onClick={() => setSelectedBand((value) => value === band.id ? null : band.id)} className={`h-4 flex-1 rounded-sm ${selectedBand === band.id ? 'ring-2 ring-blue-500' : ''}`} style={{ backgroundColor: isLight ? band.colorLight : band.colorDark }} />)}</div>
        <button type="button" disabled={refreshing} onClick={() => void loadData(true)} className="text-blue-500">{refreshing ? 'Refreshing…' : 'Refresh prices'}</button>
      </HeatmapPanelToolbar> : <div className="flex flex-col gap-2.5 border-b border-[var(--neu-rim-dark)] px-3 py-2.5 sm:px-4 sm:py-3 bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Title, Live Indicator, & Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-text-primary tracking-tight flex items-center gap-1.5">
              <span>Crypto Heatmap</span>
              <span className="live-indicator shrink-0" title="Live multi-exchange pricing active" />
            </h2>

            {/* Asset count badge */}
            <span className="neu-pill-inset text-[9px] sm:text-[10px] font-mono px-2 py-0.5 text-text-muted font-semibold">
              {activeRows.length} assets
            </span>

            {/* Metric pill */}
            <span className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[9px] sm:text-[10px] font-semibold text-amber-500 dark:text-amber-400">
              {timeframeLabel}
            </span>

            {/* Breadcrumb when zoomed into a sector */}
            {selectedCategory && (
              <div className="flex items-center gap-1 rounded-xl neu-convex px-2.5 py-1 text-[10px] font-medium text-text-secondary shadow-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="flex items-center gap-1 hover:text-text-primary transition-colors cursor-pointer"
                  title="Return to all sectors"
                >
                  <ChevronLeft className="h-3 w-3" />
                  <span className="font-semibold text-text-primary">{selectedCategory}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="ml-0.5 text-text-muted hover:text-text-primary cursor-pointer"
                  title="Clear sector zoom"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {/* Right Action Tools */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ml-auto">
            {/* Quick Search / Coin Spotlight */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find coin..."
                className="h-7.5 w-24 sm:w-32 pl-7.5 pr-6 text-[11px] rounded-xl neu-inset-sm text-text-primary placeholder:text-text-muted outline-none border-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                  title="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Timeframe Toggles */}
            <div className="flex items-center rounded-xl neu-inset-sm p-1 text-[11px]">
              {(['24h', '1h', '7d'] as HeatmapTimeframe[]).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`rounded-lg px-2 py-0.5 font-semibold transition-all ${
                    timeframe === tf
                      ? 'neu-convex text-text-primary shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Sizing Metric */}
            <div className="flex items-center rounded-xl neu-inset-sm p-1 text-[11px]">
              <button
                onClick={() => setSizeBy('marketCap')}
                className={`rounded-lg px-2 py-0.5 font-semibold transition-all ${
                  sizeBy === 'marketCap'
                    ? 'neu-convex text-text-primary shadow-xs'
                    : 'text-text-muted hover:text-text-primary'
                }`}
                title="Size blocks by market cap"
              >
                Cap
              </button>
              <button
                onClick={() => setSizeBy('tradedVolume')}
                className={`rounded-lg px-2 py-0.5 font-semibold transition-all ${
                  sizeBy === 'tradedVolume'
                    ? 'neu-convex text-text-primary shadow-xs'
                    : 'text-text-muted hover:text-text-primary'
                }`}
                title="Size blocks by 24h traded volume"
              >
                Vol
              </button>
            </div>

            {/* Grouping Toggle */}
            <button
              onClick={() => setGroupMode(groupMode === 'category' ? 'flat' : 'category')}
              className={`flex items-center gap-1.5 h-7.5 px-2.5 rounded-xl text-[11px] font-semibold transition-all neu-btn ${
                groupMode === 'category'
                  ? 'text-amber-500 dark:text-amber-400 font-bold'
                  : 'text-text-muted hover:text-text-primary'
              }`}
              title="Toggle sector grouping vs all coins view"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{groupMode === 'category' ? 'Sectors' : 'All'}</span>
            </button>

            {/* Asset count toggle */}
            <div className="hidden sm:flex items-center rounded-xl neu-inset-sm p-1 text-[11px]">
              {([50, 100, 200] as HeatmapUniverseSize[]).map((count) => (
                <button
                  key={count}
                  onClick={() => setUniverseSize(count)}
                  className={`rounded-lg px-2 py-0.5 font-semibold transition-all ${
                    universeSize === count
                      ? 'neu-convex text-text-primary shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                  title={`Show top ${count} assets`}
                >
                  {count}
                </button>
              ))}
            </div>

            {/* Refresh */}
            <button
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-xl neu-btn text-text-muted hover:text-text-primary transition-all disabled:opacity-50"
              title="Refresh heatmap data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-amber-500' : ''}`} />
            </button>

            {/* Fullscreen */}
            <button
              onClick={toggleFullscreen}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-xl neu-btn text-text-muted hover:text-text-primary transition-all"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            2. SEGMENTED LEGEND STRIP & BREADTH COUNTS (ScreenerHeatmap style)
            ───────────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[10px] text-text-muted">
          <div className="flex items-center gap-2">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{positiveCount} positive</span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold">{negativeCount} negative</span>
            <span className="text-text-muted hidden md:inline">
              · {groupMode === 'category' && !selectedCategory ? 'grouped by sector · ' : ''}
              sized by {sizeBy === 'tradedVolume' ? '24h volume' : 'market cap'}
            </span>
          </div>

          {/* Segmented Color Filter Bands (Theme-Aware) */}
          <div className="flex items-center gap-0.5 ml-auto neu-inset-sm p-1 rounded-xl" aria-label="Performance color filters">
            {BANDS.map((band) => {
              const isSelected = selectedBand === band.id;
              const color = isLight ? band.colorLight : band.colorDark;
              return (
                <button
                  key={band.id}
                  type="button"
                  onClick={() => setSelectedBand((curr) => (curr === band.id ? null : band.id))}
                  className={`h-3 w-7 sm:w-8 border transition-[transform,opacity,box-shadow] duration-150 first:rounded-l-sm last:rounded-r-sm hover:-translate-y-0.5 ${
                    isSelected
                      ? 'z-10 scale-110 border-text-primary shadow-md ring-1 ring-amber-500'
                      : selectedBand
                        ? 'border-transparent opacity-30'
                        : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                  title={`${band.label} · click to highlight`}
                  aria-label={`Highlight ${band.label}`}
                  aria-pressed={isSelected}
                />
              );
            })}
            {selectedBandConfig && (
              <button
                type="button"
                onClick={() => setSelectedBand(null)}
                className="ml-1 text-[9px] font-medium text-text-secondary hover:text-text-primary px-1"
                title="Clear color filter"
              >
                {selectedBandConfig.label} ×
              </button>
            )}
          </div>
        </div>
      </div>

      }

      {/* ─────────────────────────────────────────────────────────────
          3. TREEMAP CANVAS (Squarified Layout Engine, Light/Dark Aware)
          ───────────────────────────────────────────────────────────── */}
      <div
        ref={treemapBoxRef}
        className="relative flex-1 w-full bg-[#f0f3fa] dark:bg-[#0c0d10] overflow-hidden select-none p-1 sm:p-1.5 transition-colors duration-200"
        onMouseLeave={() => setHovered(null)}
      >
        {loading ? (
          // Loading Skeleton
          <div className="grid grid-cols-4 grid-rows-3 gap-1.5 h-full w-full animate-pulse p-1">
            <div className="col-span-2 row-span-2 bg-surface-3/70 rounded-none border border-hairline" />
            <div className="col-span-1 row-span-2 bg-surface-3/50 rounded-none border border-hairline" />
            <div className="col-span-1 row-span-1 bg-surface-3/60 rounded-none border border-hairline" />
            <div className="col-span-1 row-span-1 bg-surface-3/40 rounded-none border border-hairline" />
            <div className="col-span-2 row-span-1 bg-surface-3/50 rounded-none border border-hairline" />
            <div className="col-span-2 row-span-1 bg-surface-3/60 rounded-none border border-hairline" />
          </div>
        ) : loadFailed && rows.length === 0 ? (
          <div className="flex h-full min-h-96 flex-col items-center justify-center gap-3 text-center text-xs text-text-muted">
            <p>Heatmap data is temporarily unavailable.</p>
            <button type="button" onClick={() => void loadData(true)} className="rounded-md border border-hairline bg-surface-2 px-3 py-1.5 font-semibold text-text-primary hover:bg-surface-3">
              Try again
            </button>
          </div>
        ) : positionedGroups.length > 0 ? (
          // ── Sector Grouped View ──
          positionedGroups.map((groupRect) => {
            const group = groupRect.item;
            const headerHeight = Math.min(26, Math.max(20, groupRect.height * 0.12));
            const innerTileRect: Rect = {
              x: 0,
              y: headerHeight,
              width: groupRect.width,
              height: Math.max(0, groupRect.height - headerHeight),
            };

            const innerCoins: Weighted<CryptoScreenerRow>[] = group.rows.map((r) => ({
              item: r,
              weight: getScaledWeight(r),
            }));

            const innerTiles = squarifyTreemap(innerCoins, innerTileRect, 2);

            return (
              <div
                key={group.name}
                className="absolute rounded-none border border-[#e1e6ef] dark:border-white/10 bg-white/95 dark:bg-[#12151c]/90 overflow-hidden shadow-2xs transition-all duration-300"
                style={{
                  left: groupRect.x,
                  top: groupRect.y,
                  width: groupRect.width,
                  height: groupRect.height,
                }}
              >
                {/* Sector Header Banner */}
                <button
                  type="button"
                  onClick={() => setSelectedCategory(group.name)}
                  className="w-full flex items-center justify-between px-2 py-0.5 bg-[#f8f9fc] hover:bg-[#eef2f8] dark:bg-[#181c26] dark:hover:bg-[#202534] text-left transition-colors border-b border-[#e1e6ef] dark:border-white/5 cursor-pointer group"
                  style={{ height: headerHeight }}
                  title={`Sector: ${group.name} (Click to isolate)`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] sm:text-[11px] font-bold text-text-primary uppercase tracking-wider truncate group-hover:text-primary-600 dark:group-hover:text-white transition-colors">
                      {group.name}
                    </span>
                    <span className="text-[9px] font-semibold text-text-secondary px-1 py-0.2 rounded bg-surface-3">
                      {group.rows.length}
                    </span>
                    <span
                      className={`text-[9px] font-mono font-semibold hidden xs:inline ${
                        group.avgChange >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {group.avgChange >= 0 ? '+' : ''}
                      {group.avgChange.toFixed(1)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {groupRect.width > 120 && (
                      <span className="text-[9px] font-mono text-text-muted hidden sm:inline">
                        ${formatTvCompact(group.totalMarketCap)}
                      </span>
                    )}
                    <ChevronRight className="h-3 w-3 text-text-muted group-hover:text-text-primary group-hover:translate-x-0.5 transition-all" />
                  </div>
                </button>

                {/* Inner Coins (Squarified) */}
                {innerTiles.map((tile) => {
                  const row = tile.item;
                  const value = getMetricValue(row);
                  const isBandMatch = selectedBandConfig ? selectedBandConfig.matches(value) : true;
                  const isSearchMatch = cleanQuery
                    ? row.symbol.toLowerCase().includes(cleanQuery) ||
                      row.name.toLowerCase().includes(cleanQuery)
                    : true;
                  const isSpotlight = cleanQuery && isSearchMatch;
                  const isDimmed = !isBandMatch || (cleanQuery && !isSearchMatch);

                  const tileW = tile.width;
                  const tileH = tile.height;
                  const area = tileW * tileH;

                  // Adaptive content thresholds
                  const showSymbol = tileW >= 30 && tileH >= 20;
                  const showChange = tileW >= 42 && tileH >= 34;
                  const showPrice = tileW >= 64 && tileH >= 50;
                  const showLogo = area >= 6_000 && tileW >= 60 && tileH >= 54;
                  const prominent = area >= 17_000 && tileW >= 95 && tileH >= 85;

                  return (
                    <Link
                      key={row.symbol}
                      href={`/crypto/${row.symbol.toLowerCase()}`}
                      onClick={(event) => { if (onSelectSymbol && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onSelectSymbol(`${row.symbol.toUpperCase()}/USDT`); } }}
                      onPointerEnter={(e) => {
                        const bounds = treemapBoxRef.current?.getBoundingClientRect();
                        if (!bounds) return;
                        setHovered({ row, x: e.clientX - bounds.left, y: e.clientY - bounds.top });
                      }}
                      onPointerLeave={() => setHovered(null)}
                      className={`absolute rounded-none overflow-hidden text-white outline-none transition-[left,top,width,height,background-color,filter,opacity,box-shadow,transform] duration-200 ease-out hover:z-30 hover:brightness-110 hover:ring-2 hover:ring-white/80 dark:hover:ring-white/70 ${
                        isSpotlight
                          ? 'z-30 ring-2 ring-primary-500 scale-[1.03] shadow-xl brightness-110'
                          : isDimmed
                            ? 'opacity-20 grayscale-[40%]'
                            : 'opacity-100'
                      }`}
                      style={{
                        left: tile.x,
                        top: tile.y,
                        width: tileW,
                        height: tileH,
                        backgroundColor: getTileColor(value, isLight),
                      }}
                      aria-label={`${row.symbol}, ${row.name}, ${timeframeLabel} ${formatChange(value)}`}
                    >
                      <span className="flex h-full min-w-0 flex-col items-center justify-center overflow-hidden px-1 text-center [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]">
                        {showLogo && (
                          <SymbolLogo
                            symbol={row.symbol}
                            size={prominent ? 'md' : 'xs'}
                            type="crypto"
                            circular
                            logoUrl={row.logoUrl}
                            className={`${
                              prominent
                                ? '!h-9 !w-9 sm:!h-10 sm:!w-10'
                                : '!h-5.5 !w-5.5 sm:!h-6 sm:!w-6'
                            } mb-0.5 rounded-full bg-white ring-1 ring-white/30 dark:ring-white/20 shadow-xs shrink-0`}
                          />
                        )}

                        {showSymbol && (
                          <span
                            className={`${
                              prominent
                                ? 'text-base sm:text-lg font-black'
                                : area >= 7_500
                                  ? 'text-xs sm:text-sm font-bold'
                                  : 'text-[10px] font-bold'
                            } max-w-full truncate font-mono tracking-tight text-white leading-tight`}
                          >
                            {row.symbol}
                          </span>
                        )}

                        {showChange && (
                          <span
                            className={`${
                              prominent
                                ? 'mt-0.5 text-sm sm:text-base font-bold'
                                : 'mt-0.2 text-[9px] sm:text-[11px] font-semibold'
                            } font-mono leading-none text-white`}
                          >
                            {formatChange(value)}
                          </span>
                        )}

                        {showPrice && (
                          <span className="mt-0.5 text-[8px] sm:text-[9px] font-mono text-white/85 leading-none truncate max-w-full">
                            ${row.priceFormatted}
                          </span>
                        )}
                      </span>
                    </Link>
                  );
                })}
              </div>
            );
          })
        ) : flatTiles.length > 0 ? (
          // ── Flat All Coins View (Squarified Treemap across whole canvas) ──
          flatTiles.map((tile) => {
            const row = tile.item;
            const value = getMetricValue(row);
            const isBandMatch = selectedBandConfig ? selectedBandConfig.matches(value) : true;
            const isSearchMatch = cleanQuery
              ? row.symbol.toLowerCase().includes(cleanQuery) ||
                row.name.toLowerCase().includes(cleanQuery)
              : true;
            const isSpotlight = cleanQuery && isSearchMatch;
            const isDimmed = !isBandMatch || (cleanQuery && !isSearchMatch);

            const tileW = tile.width;
            const tileH = tile.height;
            const area = tileW * tileH;

            // Adaptive content thresholds
            const showSymbol = tileW >= 30 && tileH >= 20;
            const showChange = tileW >= 42 && tileH >= 34;
            const showPrice = tileW >= 64 && tileH >= 50;
            const showLogo = area >= 6_000 && tileW >= 60 && tileH >= 54;
            const prominent = area >= 17_000 && tileW >= 95 && tileH >= 85;

            return (
              <Link
                key={row.symbol}
                href={`/crypto/${row.symbol.toLowerCase()}`}
                onClick={(event) => { if (onSelectSymbol && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onSelectSymbol(`${row.symbol.toUpperCase()}/USDT`); } }}
                onPointerEnter={(e) => {
                  const bounds = treemapBoxRef.current?.getBoundingClientRect();
                  if (!bounds) return;
                  setHovered({ row, x: e.clientX - bounds.left, y: e.clientY - bounds.top });
                }}
                onPointerLeave={() => setHovered(null)}
                className={`absolute rounded-none overflow-hidden text-white outline-none transition-[left,top,width,height,background-color,filter,opacity,box-shadow,transform] duration-200 ease-out hover:z-30 hover:brightness-110 hover:ring-2 hover:ring-white/80 dark:hover:ring-white/70 ${
                  isSpotlight
                    ? 'z-30 ring-2 ring-primary-500 scale-[1.03] shadow-xl brightness-110'
                    : isDimmed
                      ? 'opacity-20 grayscale-[40%]'
                      : 'opacity-100'
                }`}
                style={{
                  left: tile.x,
                  top: tile.y,
                  width: tileW,
                  height: tileH,
                  backgroundColor: getTileColor(value, isLight),
                }}
                aria-label={`${row.symbol}, ${row.name}, ${timeframeLabel} ${formatChange(value)}`}
              >
                <span className="flex h-full min-w-0 flex-col items-center justify-center overflow-hidden px-1 text-center [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]">
                  {showLogo && (
                    <SymbolLogo
                      symbol={row.symbol}
                      size={prominent ? 'md' : 'xs'}
                      type="crypto"
                      circular
                      logoUrl={row.logoUrl}
                      className={`${
                        prominent
                          ? '!h-9 !w-9 sm:!h-10 sm:!w-10'
                          : '!h-5.5 !w-5.5 sm:!h-6 sm:!w-6'
                      } mb-0.5 rounded-full bg-white ring-1 ring-white/30 dark:ring-white/20 shadow-xs shrink-0`}
                    />
                  )}

                  {showSymbol && (
                    <span
                      className={`${
                        prominent
                          ? 'text-base sm:text-lg font-black'
                          : area >= 7_500
                            ? 'text-xs sm:text-sm font-bold'
                            : 'text-[10px] font-bold'
                      } max-w-full truncate font-mono tracking-tight text-white leading-tight`}
                    >
                      {row.symbol}
                    </span>
                  )}

                  {showChange && (
                    <span
                      className={`${
                        prominent
                          ? 'mt-0.5 text-sm sm:text-base font-bold'
                          : 'mt-0.2 text-[9px] sm:text-[11px] font-semibold'
                      } font-mono leading-none text-white`}
                    >
                      {formatChange(value)}
                    </span>
                  )}

                  {showPrice && (
                    <span className="mt-0.5 text-[8px] sm:text-[9px] font-mono text-white/85 leading-none truncate max-w-full">
                      ${row.priceFormatted}
                    </span>
                  )}
                </span>
              </Link>
            );
          })
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-text-muted">
            No assets match current filters.
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            4. FLOATING TOOLTIP (TradingView / ScreenerHeatmap style)
            ───────────────────────────────────────────────────────────── */}
        {hovered && (
          <div
            className="pointer-events-none absolute z-50 min-w-[215px] rounded-2xl border border-[var(--neu-rim-light)] dark:border-[var(--neu-rim-dark)] bg-white/95 dark:bg-[#161a23]/95 p-3 text-text-primary shadow-2xl backdrop-blur-md neu-card-raised animate-in fade-in duration-100"
            style={{
              left: Math.min(Math.max(8, hovered.x + 14), Math.max(8, dimensions.width - 225)),
              top: Math.min(Math.max(8, hovered.y + 14), Math.max(8, dimensions.height - 180)),
            }}
          >
            {/* Header: Logo, Symbol, Category */}
            <div className="flex items-center gap-2 border-b border-[var(--neu-rim-dark)]/40 pb-2">
              <SymbolLogo
                symbol={hovered.row.symbol}
                size="xs"
                type="crypto"
                circular
                logoUrl={hovered.row.logoUrl}
                className="rounded-full bg-white ring-1 ring-hairline shrink-0"
              />
              <div className="min-w-0">
                <div className="font-bold text-xs leading-tight text-text-primary flex items-center gap-1.5">
                  <span>{hovered.row.symbol}</span>
                  <span className="text-[9px] text-text-muted font-mono">#{hovered.row.marketCapRank}</span>
                </div>
                <div className="max-w-[125px] truncate text-[10px] text-text-secondary">
                  {hovered.row.name}
                </div>
              </div>
              <span className="ml-auto text-[9px] px-2 py-0.5 rounded-lg neu-inset-sm text-text-secondary font-medium shrink-0">
                {hovered.row.category}
              </span>
            </div>

            {/* Metrics Breakdown */}
            <div className="mt-2 space-y-1 text-[11px]">
              <div className="flex items-center justify-between gap-4">
                <span className="text-text-muted">Price</span>
                <span className="font-mono font-medium text-text-primary">${hovered.row.priceFormatted}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-text-muted">{timeframeLabel}</span>
                <span
                  className={`font-mono font-bold ${
                    (getMetricValue(hovered.row) ?? 0) >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatChange(getMetricValue(hovered.row))}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-text-muted">24h Volume</span>
                <span className="font-mono text-text-secondary">{hovered.row.tradedVolumeFormatted}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-text-muted">Market Cap</span>
                <span className="font-mono text-text-secondary">{hovered.row.marketCapFormatted}</span>
              </div>
              {hovered.row.fdv && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-text-muted">FDV</span>
                  <span className="font-mono text-text-secondary">{hovered.row.fdvFormatted}</span>
                </div>
              )}
            </div>

            <div className="mt-2 pt-1.5 border-t border-hairline text-[9px] text-primary-600 dark:text-primary-400 flex items-center justify-between font-medium">
              <span>Open terminal</span>
              <span>→</span>
            </div>
          </div>
        )}
      </div>
      {embedded && <div className="flex h-5 shrink-0 items-center gap-2 border-t border-hairline px-2 text-[9px] tabular-nums"><span className="text-emerald-600 dark:text-emerald-400">{positiveCount} up</span><span className="text-rose-600 dark:text-rose-400">{negativeCount} down</span><span className="ml-auto truncate text-text-muted">{sizeBy === 'marketCap' ? 'Market cap' : 'Volume'} · {timeframe.toUpperCase()}</span></div>}
    </section>
  );
}
