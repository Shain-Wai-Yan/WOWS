'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import SymbolIcon from '@/components/trade/SymbolIcon';
import type { OHLCV } from '@/lib/analytics/types';
import type { ScreenerResult } from '@/lib/markets/tracked-screener';

const RANGES = [
  { id: '5D', bars: 5 },
  { id: '1M', bars: 22 },
  { id: '3M', bars: 66 },
  { id: '6M', bars: 132 },
  { id: '1Y', bars: 252 },
  { id: 'All', bars: Infinity },
] as const;

type RangeId = (typeof RANGES)[number]['id'];

const CRYPTO_CALENDAR_DAYS: Record<RangeId, number> = {
  '5D': 5,
  '1M': 30,
  '3M': 90,
  '6M': 180,
  '1Y': 365,
  'All': Infinity,
};

const STOCK_SESSION_BARS: Record<RangeId, number> = {
  '5D': 5,
  '1M': 22,
  '3M': 66,
  '6M': 132,
  '1Y': 252,
  'All': Infinity,
};

function compactPrice(value: number): string {
  if (Math.abs(value) >= 1_000) return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function ActualMiniChart({ row, bars, range, showVolume }: {
  row: ScreenerResult;
  bars: OHLCV[];
  range: RangeId;
  showVolume: boolean;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const isCrypto = row.instrumentType === 'crypto';
  const selected = useMemo(() => {
    if (range === 'All' || bars.length === 0) return bars;
    if (isCrypto) {
      const days = CRYPTO_CALENDAR_DAYS[range];
      if (!Number.isFinite(days)) return bars;
      const lastTime = bars[bars.length - 1]?.time;
      if (lastTime != null) {
        const startTime = lastTime - days * 86400;
        const filtered = bars.filter((b) => b.time >= startTime);
        if (filtered.length > 0) return filtered;
      }
      return bars.slice(-days);
    }
    const count = STOCK_SESSION_BARS[range] ?? 66;
    return Number.isFinite(count) ? bars.slice(-count) : bars;
  }, [bars, range, isCrypto]);

  const width = 680;
  const height = 300;
  const left = 22;
  const right = 78;
  const top = 58;
  const bottom = 34;
  const volumeHeight = showVolume ? 42 : 0;
  const plotBottom = height - bottom - volumeHeight;
  const plotWidth = width - left - right;
  const prices = selected.map((bar) => bar.close);
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const padding = Math.max((rawMax - rawMin) * 0.12, rawMax * 0.002, 0.01);
  const min = rawMin - padding;
  const max = rawMax + padding;
  const x = (index: number) => left + (index / Math.max(selected.length - 1, 1)) * plotWidth;
  const y = (price: number) => top + ((max - price) / Math.max(max - min, 0.0001)) * (plotBottom - top);
  const path = selected.map((bar, index) => `${index === 0 ? 'M' : 'L'} ${x(index).toFixed(2)} ${y(bar.close).toFixed(2)}`).join(' ');
  const area = path ? `${path} L ${x(selected.length - 1)} ${plotBottom} L ${left} ${plotBottom} Z` : '';
  const positive = selected.length > 1 && selected[selected.length - 1].close >= selected[0].close;
  const color = positive ? '#089981' : '#f23645';
  const maxVolume = Math.max(...selected.map((bar) => bar.volume), 1);
  const gradientId = `chart-fill-${row.symbol.replace(/[^a-z0-9]/gi, '-')}`;

  if (selected.length < 2) {
    return <div className="flex h-full items-center justify-center text-xs text-text-muted">Historical candles unavailable</div>;
  }

  const firstDate = new Date(selected[0].time * 1000);
  const lastDate = new Date(selected[selected.length - 1].time * 1000);
  const dateLabel = (date: Date) => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const hoveredBar = hoverIndex == null ? null : selected[hoverIndex];
  const hoveredX = hoverIndex == null ? null : x(hoverIndex);
  const tooltipX = hoveredX == null ? 0 : Math.min(Math.max(left + 4, hoveredX + 9), width - right - 88);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-full w-full animate-in fade-in duration-300"
      role="img"
      aria-label={`${row.symbol} actual price history`}
      onPointerMove={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const pointerX = ((event.clientX - bounds.left) / Math.max(bounds.width, 1)) * width;
        const nextIndex = Math.round(((pointerX - left) / plotWidth) * Math.max(selected.length - 1, 1));
        const clamped = Math.max(0, Math.min(selected.length - 1, nextIndex));
        setHoverIndex((current) => current === clamped ? current : clamped);
      }}
      onPointerLeave={() => setHoverIndex(null)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.015" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const lineY = top + fraction * (plotBottom - top);
        const value = max - fraction * (max - min);
        return (
          <g key={fraction}>
            <line x1={left} y1={lineY} x2={width - right + 8} y2={lineY} stroke="currentColor" className="text-hairline" strokeWidth="1" />
            <text x={width - right + 14} y={lineY + 4} className="fill-text-muted text-[11px] font-mono">{compactPrice(value)}</text>
          </g>
        );
      })}
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      {showVolume && selected.map((bar, index) => {
        const barWidth = Math.max(plotWidth / selected.length - 1, 1);
        const barHeight = (bar.volume / maxVolume) * (volumeHeight - 8);
        const isUp = bar.close >= bar.open;
        return (
          <rect
            key={bar.time}
            x={x(index) - barWidth / 2}
            y={height - bottom - barHeight}
            width={barWidth}
            height={barHeight}
            fill={isUp ? '#26a69a' : '#ef5350'}
            opacity="0.48"
          />
        );
      })}
      <circle cx={x(selected.length - 1)} cy={y(selected[selected.length - 1].close)} r="3.5" fill={color} />
      <rect x={width - right + 8} y={y(selected[selected.length - 1].close) - 12} width="66" height="24" rx="2" fill={color} />
      <text x={width - right + 41} y={y(selected[selected.length - 1].close) + 4} textAnchor="middle" fill="white" className="text-[12px] font-mono font-semibold">
        {compactPrice(selected[selected.length - 1].close)}
      </text>
      <text x={left} y={height - 10} className="fill-text-muted text-[11px]">{dateLabel(firstDate)}</text>
      <text x={width - right} y={height - 10} textAnchor="end" className="fill-text-muted text-[11px]">{dateLabel(lastDate)}</text>
      {hoveredBar && hoveredX != null && (
        <g className="pointer-events-none">
          <line x1={hoveredX} y1={top} x2={hoveredX} y2={plotBottom} stroke="currentColor" className="text-text-muted" strokeDasharray="3 3" opacity="0.65" />
          <circle cx={hoveredX} cy={y(hoveredBar.close)} r="4" fill={color} stroke="white" strokeWidth="1.5" />
          <rect x={tooltipX} y={top + 7} width="82" height="36" rx="4" className="fill-surface-3 stroke-hairline" />
          <text x={tooltipX + 7} y={top + 21} className="fill-text-primary text-[10px] font-mono font-semibold">{compactPrice(hoveredBar.close)}</text>
          <text x={tooltipX + 7} y={top + 35} className="fill-text-muted text-[9px]">{dateLabel(new Date(hoveredBar.time * 1000))}</text>
        </g>
      )}
    </svg>
  );
}

export default function ScreenerChartGrid({ rows, histories, onOpen }: {
  rows: ScreenerResult[];
  histories: Map<string, OHLCV[]>;
  onOpen: (symbol: string) => void;
}) {
  const [range, setRange] = useState<RangeId>('3M');
  const [showVolume, setShowVolume] = useState(true);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(rows.length / 4));
  const visible = rows.slice(page * 4, page * 4 + 4);

  useEffect(() => setPage((current) => Math.min(current, pageCount - 1)), [pageCount]);

  return (
    <div className="min-h-[620px] bg-surface-1">
      <div className="flex flex-wrap items-center gap-1 border-b border-hairline px-3 py-2">
        <div className="mr-3 text-xs font-semibold text-text-primary">Area charts</div>
        <button type="button" onClick={() => setShowVolume((value) => !value)} className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors ${showVolume ? 'bg-surface-3 text-text-primary' : 'text-text-muted hover:bg-surface-2'}`}>
          <Volume2 className="h-3.5 w-3.5" /> Vol
        </button>
        <div className="mx-2 h-5 w-px bg-hairline" />
        {RANGES.map((item) => (
          <button key={item.id} type="button" onClick={() => setRange(item.id)} className={`h-8 min-w-10 rounded-md px-2 text-xs font-semibold transition-[background-color,color,box-shadow,transform] active:scale-95 ${range === item.id ? 'bg-surface-3 text-text-primary shadow-xs' : 'text-text-muted hover:bg-surface-2'}`}>
            {item.id}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2 text-xs text-text-muted">
          <span>{rows.length} symbols</span>
          <button type="button" aria-label="Previous charts" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} className="rounded-md border border-hairline p-1.5 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <span className="font-mono">{page + 1}/{pageCount}</span>
          <button type="button" aria-label="Next charts" disabled={page >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} className="rounded-md border border-hairline p-1.5 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid min-h-[570px] grid-cols-1 gap-px bg-hairline lg:grid-cols-2">
        {visible.map((row) => (
          <button key={row.symbol} type="button" onClick={() => onOpen(row.symbol)} className="group relative min-h-[285px] bg-surface-1 text-left transition-colors hover:bg-surface-2/25 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500">
            <div className="absolute left-3 right-3 top-3 z-10 flex min-w-0 items-start gap-2 sm:left-5 sm:right-5 sm:top-4">
              <SymbolIcon symbol={row.symbol} type={row.instrumentType === 'crypto' ? 'crypto' : 'stock'} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded bg-surface-3 px-2 py-1 font-mono text-xs font-bold text-text-primary">{row.symbol}</span>
                  <span className="hidden min-w-0 truncate text-sm text-text-secondary min-[440px]:block">{row.name}</span>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-mono text-sm font-semibold text-text-primary">{row.price == null ? '—' : `${compactPrice(row.price)} ${row.currency ?? ''}`}</div>
                <div className={`font-mono text-xs ${(row.changePercent ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>{row.changePercent == null ? '—' : `${row.changePercent > 0 ? '+' : ''}${row.changePercent.toFixed(2)}%`}</div>
              </div>
            </div>
            <ActualMiniChart row={row} bars={histories.get(row.symbol) ?? []} range={range} showVolume={showVolume} />
          </button>
        ))}
      </div>
    </div>
  );
}
