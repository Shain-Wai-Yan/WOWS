'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import SymbolIcon from '@/components/trade/SymbolIcon';
import type { ScreenerResult } from '@/lib/markets/tracked-screener';

type Rect = { x: number; y: number; width: number; height: number };
type Weighted<T> = { item: T; weight: number };
type Positioned<T> = Weighted<T> & Rect;
type SectorGroup = { name: string; rows: Weighted<ScreenerResult>[]; weight: number };
type HeatmapMetric = 'overview' | 'performance' | 'technicals' | 'valuation' | 'dividends';
type LegendBand = {
  id: string;
  color: string;
  label: string;
  matches: (value: number | null) => boolean;
};
type MetricConfig = {
  label: string;
  description: string;
  value: (row: ScreenerResult) => number | null;
  format: (value: number | null) => string;
  bands: LegendBand[];
};

const GAP = 3;
const TILE_GAP = 1;
const SECTOR_HEADER = 27;

function splitTreemap<T>(items: Weighted<T>[], rect: Rect): Positioned<T>[] {
  if (items.length === 0 || rect.width <= 0 || rect.height <= 0) return [];
  if (items.length === 1) return [{ ...items[0], ...rect }];

  const total = items.reduce((sum, entry) => sum + entry.weight, 0);
  let running = 0;
  let splitAt = 1;
  let closest = Number.POSITIVE_INFINITY;

  for (let index = 1; index < items.length; index += 1) {
    running += items[index - 1].weight;
    const distance = Math.abs(total / 2 - running);
    if (distance < closest) {
      closest = distance;
      splitAt = index;
    }
  }

  const first = items.slice(0, splitAt);
  const second = items.slice(splitAt);
  const firstWeight = first.reduce((sum, entry) => sum + entry.weight, 0);
  const ratio = Math.max(0.08, Math.min(0.92, firstWeight / total));

  if (rect.width >= rect.height) {
    const firstWidth = Math.max(0, (rect.width - GAP) * ratio);
    return [
      ...splitTreemap(first, { ...rect, width: firstWidth }),
      ...splitTreemap(second, {
        x: rect.x + firstWidth + GAP,
        y: rect.y,
        width: Math.max(0, rect.width - firstWidth - GAP),
        height: rect.height,
      }),
    ];
  }

  const firstHeight = Math.max(0, (rect.height - GAP) * ratio);
  return [
    ...splitTreemap(first, { ...rect, height: firstHeight }),
    ...splitTreemap(second, {
      x: rect.x,
      y: rect.y + firstHeight + GAP,
      width: rect.width,
      height: Math.max(0, rect.height - firstHeight - GAP),
    }),
  ];
}

function formatChange(change: number | null): string {
  if (change == null || !Number.isFinite(change)) return '—';
  return `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
}

const percentBands: LegendBand[] = [
  { id: 'deep-loss', color: '#a61b29', label: '≤ −3%', matches: (value) => value != null && value <= -3 },
  { id: 'loss', color: '#e33d4e', label: '−3% to −0.5%', matches: (value) => value != null && value > -3 && value <= -0.5 },
  { id: 'flat', color: '#9699a1', label: '−0.5% to +0.5%', matches: (value) => value != null && value > -0.5 && value < 0.5 },
  { id: 'gain', color: '#43bd8b', label: '+0.5% to +3%', matches: (value) => value != null && value >= 0.5 && value < 3 },
  { id: 'deep-gain', color: '#056636', label: '≥ +3%', matches: (value) => value != null && value >= 3 },
];

const METRICS: Record<HeatmapMetric, MetricConfig> = {
  overview: {
    label: 'Daily change',
    description: 'Daily performance',
    value: (row) => row.changePercent,
    format: formatChange,
    bands: percentBands,
  },
  performance: {
    label: '1 month',
    description: 'One-month performance',
    value: (row) => row.perf1M,
    format: formatChange,
    bands: percentBands,
  },
  technicals: {
    label: 'RSI 14',
    description: '14-day relative strength',
    value: (row) => row.rsi14,
    format: (value) => value == null ? '—' : value.toFixed(1),
    bands: [
      { id: 'oversold', color: '#a61b29', label: '< 30', matches: (value) => value != null && value < 30 },
      { id: 'weak', color: '#e33d4e', label: '30–45', matches: (value) => value != null && value >= 30 && value < 45 },
      { id: 'neutral', color: '#9699a1', label: '45–55', matches: (value) => value != null && value >= 45 && value < 55 },
      { id: 'strong', color: '#43bd8b', label: '55–70', matches: (value) => value != null && value >= 55 && value <= 70 },
      { id: 'overbought', color: '#056636', label: '> 70', matches: (value) => value != null && value > 70 },
    ],
  },
  valuation: {
    label: 'EPS growth',
    description: 'Diluted EPS growth, year over year',
    value: (row) => row.epsGrowthYoY,
    format: formatChange,
    bands: [
      { id: 'deep-loss', color: '#a61b29', label: '≤ −20%', matches: (value) => value != null && value <= -20 },
      { id: 'loss', color: '#e33d4e', label: '−20% to 0%', matches: (value) => value != null && value > -20 && value < 0 },
      { id: 'flat', color: '#9699a1', label: '0% to 5%', matches: (value) => value != null && value >= 0 && value < 5 },
      { id: 'gain', color: '#43bd8b', label: '5% to 20%', matches: (value) => value != null && value >= 5 && value < 20 },
      { id: 'deep-gain', color: '#056636', label: '≥ 20%', matches: (value) => value != null && value >= 20 },
    ],
  },
  dividends: {
    label: 'Dividend yield',
    description: 'Trailing twelve-month dividend yield',
    value: (row) => row.dividendYield,
    format: (value) => value == null ? '—' : `${value.toFixed(2)}%`,
    bands: [
      { id: 'none', color: '#787b86', label: 'None', matches: (value) => value != null && value <= 0 },
      { id: 'low', color: '#7a9f96', label: '0–1%', matches: (value) => value != null && value > 0 && value < 1 },
      { id: 'medium', color: '#43bd8b', label: '1–3%', matches: (value) => value != null && value >= 1 && value < 3 },
      { id: 'high', color: '#0aa15a', label: '3–5%', matches: (value) => value != null && value >= 3 && value < 5 },
      { id: 'very-high', color: '#056636', label: '≥ 5%', matches: (value) => value != null && value >= 5 },
    ],
  },
};

function metricColor(config: MetricConfig, value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '#787b86';
  return config.bands.find((band) => band.matches(value))?.color ?? '#9699a1';
}

function formatMarketCap(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'Unavailable';
  if (value >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  return value.toLocaleString();
}

function rowWeight(row: ScreenerResult, fallback: number): number {
  if (row.marketCap != null && Number.isFinite(row.marketCap) && row.marketCap > 0) return row.marketCap;
  return fallback;
}

export default function ScreenerHeatmap({ rows, onOpen, metric }: {
  rows: ScreenerResult[];
  onOpen: (symbol: string) => void;
  metric: HeatmapMetric;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  const [hovered, setHovered] = useState<{ row: ScreenerResult; x: number; y: number } | null>(null);
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const metricConfig = METRICS[metric];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => setWidth(Math.max(280, Math.round(host.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setSelectedBand(null);
  }, [metric]);

  const height = width < 520 ? Math.max(620, Math.round(width * 1.65)) : width < 900 ? 620 : 690;
  const groups = useMemo(() => {
    const marketCaps = rows
      .map((row) => row.marketCap)
      .filter((value): value is number => value != null && Number.isFinite(value) && value > 0)
      .sort((a, b) => a - b);
    const median = marketCaps.length > 0 ? marketCaps[Math.floor(marketCaps.length / 2)] : 1e9;
    const fallback = Math.max(1, median * 0.12);
    const bySector = new Map<string, Weighted<ScreenerResult>[]>();

    for (const row of rows) {
      const sector = row.sector && row.sector !== 'Unknown' ? row.sector : 'Other';
      if (selectedSector && sector !== selectedSector) continue;
      const entries = bySector.get(sector) ?? [];
      entries.push({ item: row, weight: rowWeight(row, fallback) });
      bySector.set(sector, entries);
    }

    return [...bySector.entries()]
      .map(([name, sectorRows]) => ({
        name,
        rows: sectorRows.sort((a, b) => b.weight - a.weight),
        weight: sectorRows.reduce((sum, entry) => sum + entry.weight, 0),
      }))
      .sort((a, b) => b.weight - a.weight);
  }, [rows, selectedSector]);

  const positionedGroups = useMemo(
    () => splitTreemap<SectorGroup>(groups.map((group) => ({ item: group, weight: group.weight })), {
      x: 0,
      y: 0,
      width,
      height,
    }),
    [groups, height, width],
  );

  const metricValues = rows.map((row) => metricConfig.value(row));
  const positive = metricValues.filter((value) => (value ?? 0) > 0).length;
  const negative = metricValues.filter((value) => (value ?? 0) < 0).length;
  const selectedBandConfig = selectedBand
    ? metricConfig.bands.find((band) => band.id === selectedBand) ?? null
    : null;

  return (
    <section className="bg-surface-1" aria-label="Market performance heatmap">
      <div className="flex flex-col gap-2 border-b border-hairline px-3 py-2.5 sm:flex-row sm:items-center sm:px-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold text-text-primary sm:text-sm">Market heatmap</h2>
            <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[9px] font-semibold text-text-muted sm:text-[10px]">
              {rows.length} symbols
            </span>
            <span className="rounded bg-blue-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-blue-600 dark:text-blue-400 sm:text-[10px]">
              {metricConfig.label}
            </span>
            {selectedSector && (
              <button
                type="button"
                onClick={() => setSelectedSector(null)}
                className="truncate rounded border border-hairline bg-surface-2 px-1.5 py-0.5 text-[9px] font-medium text-text-secondary transition-colors hover:bg-surface-3 sm:text-[10px]"
                title="Return to all sectors"
              >
                {selectedSector} ×
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[9px] text-text-muted sm:text-[11px]">
            {metricConfig.description} · grouped by sector · sized by available market cap
          </p>
        </div>
        <div className="flex items-center gap-2 text-[9px] text-text-muted sm:ml-auto sm:text-[10px]">
          {(metric === 'overview' || metric === 'performance' || metric === 'valuation') && (
            <>
              <span className="text-emerald-500">{positive} positive</span>
              <span className="text-rose-500">{negative} negative</span>
            </>
          )}
          <div className="ml-auto flex items-center gap-0.5 sm:ml-2" aria-label={`${metricConfig.label} color filters`}>
            {metricConfig.bands.map((band) => (
              <button
                key={band.id}
                type="button"
                onClick={() => setSelectedBand((current) => current === band.id ? null : band.id)}
                className={`h-3 w-7 border transition-[transform,opacity,box-shadow] duration-150 first:rounded-l-sm last:rounded-r-sm hover:-translate-y-0.5 sm:w-9 ${
                  selectedBand === band.id
                    ? 'z-10 scale-110 border-white shadow-md ring-1 ring-blue-500'
                    : selectedBand ? 'border-transparent opacity-35' : 'border-transparent'
                }`}
                style={{ backgroundColor: band.color }}
                title={`${band.label} · click to highlight`}
                aria-label={`Highlight ${band.label}`}
                aria-pressed={selectedBand === band.id}
              />
            ))}
          </div>
          {selectedBandConfig && (
            <button
              type="button"
              onClick={() => setSelectedBand(null)}
              className="max-w-28 truncate text-[9px] font-medium text-text-secondary hover:text-text-primary"
              title="Clear color filter"
            >
              {selectedBandConfig.label} ×
            </button>
          )}
        </div>
      </div>

      <div ref={hostRef} className="relative w-full overflow-hidden bg-white dark:bg-[#111318]" style={{ height }}>
        {positionedGroups.map((groupRect) => {
          const group = groupRect.item;
          const headerHeight = Math.min(SECTOR_HEADER, Math.max(20, groupRect.height * 0.16));
          const tileRect: Rect = {
            x: groupRect.x,
            y: groupRect.y + headerHeight,
            width: groupRect.width,
            height: Math.max(0, groupRect.height - headerHeight),
          };
          const tiles = splitTreemap(group.rows, tileRect);

          return (
            <div key={group.name}>
              <button
                type="button"
                onClick={() => setSelectedSector((current) => current === group.name ? null : group.name)}
                className="absolute flex items-center overflow-hidden bg-white px-1.5 text-left text-[10px] font-medium text-[#131722] transition-[left,top,width,height,background-color] duration-300 ease-out hover:bg-[#f0f3fa] dark:bg-[#111318] dark:text-[#d1d4dc] dark:hover:bg-[#1e222d] sm:text-xs"
                style={{
                  left: groupRect.x,
                  top: groupRect.y,
                  width: groupRect.width,
                  height: Math.max(0, headerHeight - TILE_GAP),
                }}
                title={group.name}
              >
                <span className="truncate">{group.name}</span>
                {groupRect.width > 90 && !selectedSector && <ChevronRight className="h-3 w-3 shrink-0" />}
              </button>

              {tiles.map((tile) => {
                const row = tile.item;
                const tileWidth = Math.max(0, tile.width - TILE_GAP);
                const tileHeight = Math.max(0, tile.height - TILE_GAP);
                const area = tileWidth * tileHeight;
                const showSymbol = tileWidth >= 46 && tileHeight >= 34;
                const showChange = tileWidth >= 58 && tileHeight >= 48;
                const showLogo = area >= 7_500 && tileWidth >= 78 && tileHeight >= 76;
                const prominent = area >= 22_000;
                const value = metricConfig.value(row);
                const deemphasized = selectedBandConfig ? !selectedBandConfig.matches(value) : false;

                return (
                  <button
                    key={row.symbol}
                    type="button"
                    onClick={() => onOpen(row.symbol)}
                    onPointerEnter={(event) => {
                      const bounds = hostRef.current?.getBoundingClientRect();
                      if (!bounds) return;
                      setHovered({ row, x: event.clientX - bounds.left, y: event.clientY - bounds.top });
                    }}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={() => setHovered({ row, x: tile.x + tileWidth / 2, y: tile.y + tileHeight / 2 })}
                    onBlur={() => setHovered(null)}
                    className={`absolute overflow-hidden border-0 text-white outline-none transition-[left,top,width,height,background-color,filter,opacity,box-shadow] duration-300 ease-out hover:z-20 hover:brightness-110 focus-visible:z-20 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${deemphasized ? 'opacity-20 grayscale-[35%]' : 'opacity-100'}`}
                    style={{
                      left: tile.x,
                      top: tile.y,
                      width: tileWidth,
                      height: tileHeight,
                      backgroundColor: metricColor(metricConfig, value),
                    }}
                    aria-label={`${row.symbol}, ${row.name}, ${metricConfig.label} ${metricConfig.format(value)}`}
                  >
                    <span className="flex h-full min-w-0 flex-col items-center justify-center overflow-hidden px-1 text-center [text-shadow:0_1px_2px_rgb(0_0_0/0.28)]">
                      {showLogo && (
                        <SymbolIcon
                          symbol={row.symbol}
                          type={row.instrumentType === 'crypto' ? 'crypto' : 'stock'}
                          size={prominent ? 'lg' : 'sm'}
                          className={`${prominent ? '!h-12 !w-12' : '!h-7 !w-7'} mb-1 rounded-full bg-white/95 ring-1 ring-white/30`}
                        />
                      )}
                      {showSymbol && (
                        <span className={`${prominent ? 'text-xl sm:text-2xl' : area >= 9_000 ? 'text-sm' : 'text-[10px]'} max-w-full truncate font-semibold leading-tight`}>
                          {row.symbol}
                        </span>
                      )}
                      {showChange && (
                        <span className={`${prominent ? 'mt-1 text-lg sm:text-xl' : 'mt-0.5 text-[10px] sm:text-xs'} font-medium leading-none`}>
                          {metricConfig.format(value)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}

        {hovered && (
          <div
            className="pointer-events-none absolute z-50 min-w-[178px] rounded-md border border-white/10 bg-[#1e222d]/95 px-3 py-2 text-white shadow-xl backdrop-blur"
            style={{
              left: Math.min(Math.max(8, hovered.x + 14), Math.max(8, width - 194)),
              top: Math.min(Math.max(8, hovered.y + 14), Math.max(8, height - 104)),
            }}
          >
            <div className="flex items-center gap-2">
              <SymbolIcon symbol={hovered.row.symbol} type={hovered.row.instrumentType === 'crypto' ? 'crypto' : 'stock'} size="xs" className="rounded-full bg-white" />
              <div className="min-w-0">
                <div className="font-semibold">{hovered.row.symbol}</div>
                <div className="max-w-[150px] truncate text-[10px] text-white/65">{hovered.row.name}</div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-5 text-[11px]">
              <span className="text-white/60">{metricConfig.label}</span>
              <span className="font-mono font-semibold">{metricConfig.format(metricConfig.value(hovered.row))}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-5 text-[11px]">
              <span className="text-white/60">Market cap</span>
              <span className="font-mono">{formatMarketCap(hovered.row.marketCap)}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
