'use client';

import React, { useEffect, useState, useId, useMemo, useRef } from 'react';
import Link from 'next/link';
import SymbolLogo from '@/components/SymbolLogo';
import styles from '@/components/workstation/WorkstationPanels.module.css';
import { usePolledJson } from '@/hooks/usePolledJson';
import type { CryptoMarketPulseData, MoverItem } from '@/lib/market-engine/crypto-market-pulse';
import { useMoverSparkline, type SparklineWindow } from '@/hooks/useMoverSparkline';

type ActiveTab = 'gainers' | 'losers' | 'volume' | 'volatility' | 'newListings' | 'unusual';
type Timeframe = '1h' | '24h' | '7d';

function formatUtcTime(timestamp: number): string {
  return `${new Date(timestamp).toISOString().slice(11, 16)} UTC`;
}

/**
 * High-precision Smooth SVG Sparkline component with gradient area fill
 */
function Sparkline({
  venue,
  base,
  quote,
  windowName,
  isUp,
  id,
}: {
  venue: MoverItem['primaryVenue'];
  base: string;
  quote: string;
  windowName: SparklineWindow;
  isUp: boolean;
  id: string;
}) {
  const gradId = `spark-grad-${id}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const { points, state } = useMoverSparkline(venue, base, quote, windowName, visible);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '160px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const { pathD, areaD } = useMemo(() => {
    if (!points || points.length < 2) return { pathD: '', areaD: '' };

    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 0.0001;

    const w = 76;
    const h = 26;
    const padTop = 2;
    const padBottom = 2;
    const drawH = h - padTop - padBottom;

    const coords = points.map((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - padBottom - ((p - min) / range) * drawH;
      return [x, y] as [number, number];
    });

    // Build smooth cubic bezier curve
    let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[Math.max(i - 1, 0)];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[Math.min(i + 2, coords.length - 1)];

      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }

    const area = `${d} L ${w} ${h} L 0 ${h} Z`;
    return { pathD: d, areaD: area };
  }, [points]);

  if (state !== 'ready' || points.length < 2) {
    return (
      <div ref={containerRef} className="w-[72px] sm:w-[76px] h-6.5 flex items-center justify-end">
        {state === 'unavailable' ? (
          <span className="text-gray-500 text-xs font-mono pr-2" title="Exchange candle history unavailable">—</span>
        ) : (
          <span
            className="block h-px w-full rounded-full bg-gray-700/80 animate-pulse"
            aria-label="Loading exchange trend"
          />
        )}
      </div>
    );
  }

  const strokeColor = isUp ? '#10b981' : '#f43f5e';
  const fillColor = isUp ? 'rgba(16, 185, 129, 0.22)' : 'rgba(244, 63, 94, 0.22)';

  return (
    <div ref={containerRef} className="w-[72px] sm:w-[76px] h-6.5 flex items-center justify-end">
      <svg viewBox="0 0 76 26" className="w-full h-full overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fillColor} />
            <stop offset="100%" stopColor={fillColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}
        {pathD && (
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
}

export default function CryptoMarketOverview({ onSelectSymbol, embedded = false }: { onSelectSymbol?: (symbol: string) => void; embedded?: boolean }) {
  const [tab, setTab] = useState<ActiveTab>('gainers');
  const [timeframe, setTimeframe] = useState<Timeframe>('24h');
  const [minVolume, setMinVolume] = useState<number>(0);
  const baseId = useId();

  // Poll native exchange pulse route every 30s
  const { data: res, loading } = usePolledJson<{ s: string; data: CryptoMarketPulseData }>(
    '/api/crypto/market-pulse',
    30_000
  );

  const pulseData = res?.s === 'ok' ? res.data : null;
  const global = pulseData?.global;
  const movers = pulseData?.movers;
  const capChange24h = global?.capChange24h ?? null;
  const breadthTotal = global?.breadth.totalPairs ?? 0;
  const fearAndGreedValue = global?.fearAndGreed.value ?? null;

  // Compute active list based on tab and timeframe (honest lists without synthetic filler)
  const currentList = useMemo(() => {
    if (!movers) return [];
    let list: MoverItem[] = [];

    switch (tab) {
      case 'gainers':
        if (timeframe === '1h') {
          list = movers.gainers1h ?? [];
        } else if (timeframe === '7d') {
          list = movers.gainers7d ?? [];
        } else {
          list = movers.gainers;
        }
        break;
      case 'losers':
        if (timeframe === '1h') {
          list = movers.losers1h ?? [];
        } else if (timeframe === '7d') {
          list = movers.losers7d ?? [];
        } else {
          list = movers.losers;
        }
        break;
      case 'volume':
        list = movers.volume;
        break;
      case 'volatility':
        list = movers.volatility;
        break;
      case 'newListings':
        list = movers.newListings;
        break;
      case 'unusual':
        list = movers.unusual;
        break;
      default:
        list = movers.gainers;
    }

    if (minVolume > 0) {
      list = list.filter((m) => m.volume24h >= minVolume);
    }

    return list;
  }, [movers, tab, timeframe, minVolume]);

  // Max change in current list for proportional magnitude bars (safely ignoring nulls)
  const maxAbsChange = useMemo(() => {
    if (!currentList.length) return 10;
    const values = currentList.map((m) => {
      const val = timeframe === '1h' ? m.change1h : timeframe === '7d' ? m.change7d : m.change24h;
      return val !== null && !isNaN(val) ? Math.abs(val) : 0;
    });
    return Math.max(...values, 1);
  }, [currentList, timeframe]);

  return (
    <div className={embedded ? styles.screener : "neu-card rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden flex flex-col w-full h-full"}>
      {/* ────────────────────────────────────────────────────────────────────────
          PART 1: MARKET PULSE (TOP OF CONTAINER)
      ──────────────────────────────────────────────────────────────────────── */}
      {/* Header */}
      {!embedded && <div className="border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] px-3.5 py-2 sm:px-4 sm:py-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="neu-inset-sm h-5 w-1.5 rounded-full bg-brand-400/80 shrink-0 block" aria-hidden="true" />
          <h2 className="text-xs sm:text-sm font-bold text-text-primary tracking-tight">
            Market Pulse
          </h2>
          <div className="neu-led-pulse text-emerald-400 shrink-0">
            <span className="h-2 w-2 rounded-full bg-emerald-400 block" />
          </div>
        </div>
      </div>}

      <div className={embedded ? styles.pulseStats : "p-2 sm:p-2.5"}>
        {/* 5-Column Stats Row in tactile inset slots */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2">
          {/* 1. Total Market Cap */}
          <div className="neu-inset-sm rounded-xl p-2 sm:p-2.5 space-y-0.5" title="Global crypto market capitalization across all digital assets">
            <div className="flex items-center gap-1.5">
              <p className="text-[10px] sm:text-[11px] font-medium text-text-muted">Total cap</p>
              {global?.macroStatus === 'stale' && (
                <span className="text-[8px] px-1 py-0.2 font-mono rounded bg-amber-500/15 text-amber-500 border border-amber-500/25">
                  STALE
                </span>
              )}
              {global?.macroStatus === 'unavailable' && (
                <span className="text-[8px] px-1 py-0.2 font-mono rounded bg-rose-500/15 text-rose-500 border border-rose-500/25">
                  UNAVAILABLE
                </span>
              )}
            </div>
            <p className="text-sm sm:text-base font-bold tracking-tight text-text-primary">
              {global?.totalCapFormatted ?? '—'}
            </p>
            <p
              className={`text-[10px] sm:text-[11px] font-semibold ${
                capChange24h === null
                  ? 'text-text-muted'
                  : capChange24h >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {capChange24h === null
                ? '—'
                : `${capChange24h >= 0 ? '+' : ''}${capChange24h.toFixed(2)}% 24h`}
            </p>
          </div>

          {/* 2. Global 24h Volume */}
          <div
            className="neu-inset-sm rounded-xl p-2 sm:p-2.5 space-y-0.5"
            title={
              global?.trackedSpotVolume24hFormatted
                ? `Global 24h Volume · Tracked CEX Spot: ${global.trackedSpotVolume24hFormatted} (${global.trackedVenues.join(' + ')})`
                : 'Global crypto 24h trading volume'
            }
          >
            <p className="text-[10px] sm:text-[11px] font-medium text-text-muted">24h volume</p>
            <p className="text-sm sm:text-base font-bold tracking-tight text-text-primary">
              {global?.volume24hFormatted ?? '—'}
            </p>
            <p className="text-[10px] sm:text-[11px] text-text-muted">
              {global?.volumeCapRatio ? `${global.volumeCapRatio}% of cap traded` : '—'}
            </p>
          </div>

          {/* 3. BTC Dominance */}
          <div className="neu-inset-sm rounded-xl p-2 sm:p-2.5 space-y-0.5" title="Bitcoin market capitalization dominance percentage">
            <p className="text-[10px] sm:text-[11px] font-medium text-text-muted">BTC dominance</p>
            <p className="text-sm sm:text-base font-bold tracking-tight text-text-primary">
              {global?.btcDominance ? `${global.btcDominance}%` : '—'}
            </p>
            <div className="space-y-0.5">
              <div className="h-1.5 w-full rounded-full bg-[var(--neu-rim-dark)] overflow-hidden mt-1">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, global?.btcDominance ?? 0))}%` }}
                />
              </div>
              <p className="text-[9px] text-text-muted">Market share</p>
            </div>
          </div>

          {/* 4. Market Breadth */}
          <div
            className="neu-inset-sm rounded-xl p-2 sm:p-2.5 space-y-0.5"
            title={`Unique Asset Breadth · 1 vote per asset across ${global?.trackedVenues?.join(' + ') || 'exchanges'}`}
          >
            <p className="text-[10px] sm:text-[11px] font-medium text-text-muted">
              Market breadth
            </p>
            <p className="text-xs sm:text-sm font-bold tracking-tight">
              <span className="text-emerald-500 dark:text-emerald-400">{global?.breadth.up ?? '—'}</span>{' '}
              <span className="text-[9px] font-normal text-text-muted">up</span>{' '}
              <span className="text-rose-500 dark:text-rose-400">{global?.breadth.down ?? '—'}</span>{' '}
              <span className="text-[9px] font-normal text-text-muted">down</span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[var(--neu-rim-dark)] overflow-hidden flex gap-0.5 mt-1">
              <div
                className="h-full bg-emerald-500 rounded-l-full transition-all duration-300"
                style={{
                  width: `${
                    breadthTotal > 0 ? ((global?.breadth.up ?? 0) / breadthTotal) * 100 : 0
                  }%`,
                }}
              />
              <div
                className="h-full bg-rose-500 rounded-r-full transition-all duration-300"
                style={{
                  width: `${
                    breadthTotal > 0 ? ((global?.breadth.down ?? 0) / breadthTotal) * 100 : 0
                  }%`,
                }}
              />
            </div>
            <p className="text-[9px] text-text-muted mt-0.5 truncate">
              {breadthTotal > 0 ? `${breadthTotal.toLocaleString()} assets` : '—'}
            </p>
          </div>

          {/* 5. Fear & Greed */}
          <div
            className="neu-inset-sm rounded-xl p-2 sm:p-2.5 space-y-0.5 col-span-2 sm:col-span-1"
            title={global?.fearAndGreed.updatedAt
              ? `Alternative.me · updated ${formatUtcTime(global.fearAndGreed.updatedAt)}`
              : 'Alternative.me'}
          >
            <p className="text-[10px] sm:text-[11px] font-medium text-text-muted">Fear & Greed</p>
            <p className="text-sm sm:text-base font-bold tracking-tight">
              <span className="text-emerald-500 dark:text-emerald-400">{fearAndGreedValue ?? '—'}</span>{' '}
              <span className="text-text-primary font-semibold text-xs">
                {global?.fearAndGreed.classification ?? 'Unavailable'}
              </span>
            </p>
            <div
              className="h-1.5 w-full rounded-full relative mt-1 shadow-inner"
              style={{
                background: 'linear-gradient(to right, #ef4444 0%, #f59e0b 50%, #10b981 100%)',
              }}
            >
              {fearAndGreedValue !== null && (
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-1.5 h-3 bg-gray-900 dark:bg-white rounded-full shadow-xs ring-1 ring-black/30"
                  style={{ left: `calc(${fearAndGreedValue}% - 3px)` }}
                />
              )}
            </div>
            <p className="text-[9px] text-text-muted mt-0.5">Alternative.me</p>
          </div>
        </div>

        {/* Multi-Venue Coverage Sub-Bar in tactile slot */}
        <div className="neu-inset-sm rounded-xl p-1.5 sm:p-2 mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-semibold text-text-secondary">
              <span className={`w-1.5 h-1.5 rounded-full ${global?.macroStatus === 'stale' ? 'bg-amber-400' : 'bg-emerald-400'} animate-pulse`} />
              {global?.trackedVenues?.length ?? 5} Venues:
            </span>
            <span className="text-text-muted font-medium">
              {global?.trackedVenues?.join(' · ') || 'Binance · OKX · Bitget · Kraken · Bybit'}
            </span>
            {global?.macroStatus === 'stale' && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 font-mono">
                Macro Stale
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 text-[10px] sm:text-[11px] font-mono text-text-muted">
            <span>
              <strong className="text-text-primary font-semibold">{global?.uniqueAssetsCount?.toLocaleString() ?? '—'}</strong> unique assets
            </span>
            <span>·</span>
            <span>
              <strong className="text-text-primary font-semibold">{global?.trackedMarketsCount?.toLocaleString() ?? '—'}</strong> markets
            </span>
            <span>·</span>
            <span>
              <strong className="text-text-primary font-semibold">{global?.trackedSpotVolume24hFormatted ?? '—'}</strong> CEX volume
            </span>
          </div>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────────
          PART 2: MOVERS SCREENER TABLE (BOTTOM OF SAME CONTAINER)
      ──────────────────────────────────────────────────────────────────────── */}
      <div className={embedded ? "flex min-h-0 flex-1 flex-col" : "flex flex-col"}>
        {/* Movers Header with Tabs and Timeframe Controls */}
        {embedded ? <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-hairline px-2"><select aria-label="Crypto market movers" value={tab} onChange={(event) => setTab(event.target.value as ActiveTab)} className="h-6 rounded border border-hairline bg-surface-1 px-1 text-[10px]"><option value="gainers">Gainers</option><option value="losers">Losers</option><option value="volume">Volume</option><option value="volatility">Volatility</option><option value="newListings">New listings</option><option value="unusual">Unusual turnover</option></select><select aria-label="Crypto pulse timeframe" value={timeframe} onChange={(event) => setTimeframe(event.target.value as Timeframe)} className="h-6 rounded border border-hairline bg-surface-1 px-1 text-[10px]"><option value="1h">1H</option><option value="24h">24H</option><option value="7d">7D</option></select></div> : <div className="px-3.5 py-1.5 sm:px-4 sm:py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-y border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)]">
          <div className="flex items-center gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-text-primary tracking-tight">
              Movers
            </h3>
            {currentList.length > 0 && (
              <span className="neu-pill-inset text-[10px] font-mono px-2 py-0.5 text-text-muted">
                {currentList.length}
              </span>
            )}
          </div>

          {/* Filter Tabs & Timeframe Pill */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
            {/* Filter Tabs with Distinct Themed Highlight Colors */}
            <nav className="flex items-center gap-0.5 overflow-x-auto no-scrollbar py-0.5 neu-inset-sm p-1 rounded-xl">
              {(
                [
                  {
                    id: 'gainers',
                    label: 'Gainers',
                    active: 'neu-convex text-emerald-600 dark:text-emerald-400 border border-emerald-500/60 ring-1.5 ring-emerald-500/70 shadow-xs shadow-emerald-500/20 font-bold bg-emerald-500/10 dark:bg-emerald-500/15',
                    hover: 'hover:text-emerald-600 dark:hover:text-emerald-400',
                  },
                  {
                    id: 'losers',
                    label: 'Losers',
                    active: 'neu-convex text-rose-600 dark:text-rose-400 border border-rose-500/60 ring-1.5 ring-rose-500/70 shadow-xs shadow-rose-500/20 font-bold bg-rose-500/10 dark:bg-rose-500/15',
                    hover: 'hover:text-rose-600 dark:hover:text-rose-400',
                  },
                  {
                    id: 'volume',
                    label: 'Volume',
                    active: 'neu-convex text-amber-500 dark:text-amber-400 border border-amber-500/60 ring-1.5 ring-amber-500/70 shadow-xs shadow-amber-500/20 font-bold bg-amber-500/10 dark:bg-amber-500/15',
                    hover: 'hover:text-amber-500 dark:hover:text-amber-400',
                  },
                  {
                    id: 'volatility',
                    label: 'Volatility',
                    active: 'neu-convex text-purple-600 dark:text-purple-400 border border-purple-500/60 ring-1.5 ring-purple-500/70 shadow-xs shadow-purple-500/20 font-bold bg-purple-500/10 dark:bg-purple-500/15',
                    hover: 'hover:text-purple-600 dark:hover:text-purple-400',
                  },
                  {
                    id: 'newListings',
                    label: 'New listings',
                    active: 'neu-convex text-blue-600 dark:text-blue-400 border border-blue-500/60 ring-1.5 ring-blue-500/70 shadow-xs shadow-blue-500/20 font-bold bg-blue-500/10 dark:bg-blue-500/15',
                    hover: 'hover:text-blue-600 dark:hover:text-blue-400',
                  },
                  {
                    id: 'unusual',
                    label: 'Unusual',
                    active: 'neu-convex text-orange-500 dark:text-orange-400 border border-orange-500/60 ring-1.5 ring-orange-500/70 shadow-xs shadow-orange-500/20 font-bold bg-orange-500/10 dark:bg-orange-500/15',
                    hover: 'hover:text-orange-500 dark:hover:text-orange-400',
                  },
                ] as const
              ).map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer focus:outline-none ${
                      active
                        ? t.active
                        : `text-text-muted ${t.hover}`
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Minimum 24h Volume Liquidity Filter */}
            <div className="flex items-center gap-1 neu-inset-sm px-2 py-0.5 rounded-xl shrink-0">
              <span className="text-[10px] text-text-muted font-medium">Vol:</span>
              <select
                value={minVolume}
                onChange={(e) => setMinVolume(Number(e.target.value))}
                className="bg-transparent text-[10px] font-semibold text-text-secondary focus:outline-none cursor-pointer"
                aria-label="Filter by minimum 24h volume"
              >
                <option value={0} className="bg-[var(--neu-surface)] text-text-primary">All (≥$500K)</option>
                <option value={1_000_000} className="bg-[var(--neu-surface)] text-text-primary">≥ $1M</option>
                <option value={5_000_000} className="bg-[var(--neu-surface)] text-text-primary">≥ $5M</option>
                <option value={10_000_000} className="bg-[var(--neu-surface)] text-text-primary">≥ $10M</option>
              </select>
            </div>

            {/* Timeframe Toggle */}
            <div className="flex items-center neu-inset-sm p-0.5 sm:p-1 rounded-xl shrink-0 gap-0.5">
              {(['1h', '24h', '7d'] as const).map((tf) => {
                const active = timeframe === tf;
                return (
                  <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-1.5 sm:px-2 py-0.5 text-[10px] font-medium rounded-lg transition-all cursor-pointer ${
                      active
                        ? 'neu-convex text-text-primary font-bold shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        }
        {/* Compact Scrollable Screener Table with Crisp Background for Ultimate Visibility */}
        <div className={embedded ? "flex min-h-0 flex-1 flex-col" : "p-2 sm:p-2.5"}>
          <div className={embedded ? "flex min-h-0 flex-1 flex-col" : "rounded-xl sm:rounded-2xl p-1 sm:p-1.5 overflow-hidden bg-surface-1 border border-line-soft shadow-xs"}>
            <div className={embedded ? styles.screenerBody : "overflow-x-auto overflow-y-auto h-[468px] max-h-[468px] overscroll-contain bg-surface-1 rounded-lg sm:rounded-xl custom-scrollbar"}>
              <table className="w-full text-left border-collapse bg-surface-1">
                <thead className="sticky top-0 z-10 bg-surface-1/95 backdrop-blur-xs shadow-xs border-b border-line">
                  <tr className="text-[10px] font-semibold text-text-muted uppercase tracking-wider h-8 bg-surface-1">
                    <th className="py-2 pl-3 sm:pl-4 pr-1.5 w-7 text-center">#</th>
                    <th className="py-2 px-2.5 min-w-[130px]">Pair</th>
                    <th className="py-2 px-2.5 min-w-[125px]">{timeframe.toUpperCase()} Change</th>
                    <th className="py-2 px-2.5 text-right min-w-[85px]">Price</th>
                    <th className="py-2 px-2.5 text-right min-w-[110px]">Volume</th>
                    <th className="py-2 pl-2 pr-3 sm:pr-4 text-right w-20 sm:w-24">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft text-xs bg-surface-1">
              {currentList.length > 0 ? (
                currentList.map((item, idx) => {
                  const changeVal =
                    timeframe === '1h'
                      ? item.change1h
                      : timeframe === '7d'
                      ? item.change7d
                      : item.change24h;
                  const isUp = changeVal !== null ? changeVal >= 0 : true;
                  const barWidthPercent =
                    changeVal !== null
                      ? Math.min(100, Math.max(10, (Math.abs(changeVal) / maxAbsChange) * 100))
                      : 0;

                  return (
                    <tr
                      key={`${item.pair}-${idx}`}
                      className="group bg-surface-1 hover:bg-surface-2 transition-colors h-[42px]"
                    >
                      {/* Rank Index */}
                      <td className="py-2 pl-3 sm:pl-4 pr-1.5 text-center text-[11px] font-mono text-text-muted">
                        {idx + 1}
                      </td>

                      {/* Pair Symbol & Logo */}
                      <td className="py-2 px-2.5">
                        <Link
                          href={`/crypto/${encodeURIComponent(item.base.toLowerCase())}`}
                          prefetch={false}
                          onClick={(event) => { if (onSelectSymbol && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onSelectSymbol(`${item.base}/${item.quote}`); } }}
                          className="flex items-center gap-2 min-w-0"
                        >
                          <SymbolLogo symbol={item.pair} size="xs" logoUrl={item.logoUrl} />
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="font-bold text-text-primary group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors text-xs truncate">
                              {item.base}
                            </span>
                            <span className="text-text-muted text-[10px] font-normal shrink-0">
                              -{item.quote}
                            </span>
                            {item.tag && (
                              <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-medium bg-surface-2 text-text-muted shrink-0 border border-hairline">
                                {item.tag}
                              </span>
                            )}
                            {item.venues && item.venues.length > 1 ? (
                              <span
                                className="hidden sm:inline-block ml-1 px-1 py-0.2 rounded text-[9px] font-mono font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0"
                                title={`Traded across ${item.venues.join(', ')}`}
                              >
                                {item.venues.length} venues
                              </span>
                            ) : item.primaryVenue ? (
                              <span
                                className="hidden sm:inline-block ml-1 px-1 py-0.2 rounded text-[9px] font-mono font-medium bg-surface-2 text-text-muted border border-hairline shrink-0"
                                title={`Traded on ${item.primaryVenue}`}
                              >
                                {item.primaryVenue}
                              </span>
                            ) : null}
                          </div>
                        </Link>
                      </td>

                      {/* Change with Magnitude Bar */}
                      <td className="py-2 px-2.5">
                        <div className="flex items-center gap-1.5">
                          {changeVal !== null ? (
                            <>
                              <div className="w-12 sm:w-16 h-1.5 bg-surface-3 rounded-full overflow-hidden flex items-center shrink-0">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isUp ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                  style={{ width: `${barWidthPercent}%` }}
                                />
                              </div>
                              <span
                                className={`font-semibold font-mono text-[11px] sm:text-xs tnum whitespace-nowrap ${
                                  isUp ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                                }`}
                              >
                                {isUp ? '+' : ''}
                                {changeVal.toFixed(2)}%
                              </span>
                            </>
                          ) : (
                            <span className="text-text-muted font-mono text-[11px] sm:text-xs">
                              —
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Price */}
                      <td className="py-2 px-2.5 text-right font-mono font-medium text-text-primary text-[11px] sm:text-xs">
                        {item.priceFormatted}
                      </td>

                      {/* Volume & Turnover Multiple */}
                      <td className="py-2 px-2.5 text-right font-mono text-[11px] text-text-secondary whitespace-nowrap">
                        <span>{item.volumeFormatted}</span>
                        {item.volumeMultiple !== null && item.volumeMultiple > 0 && (
                          <>
                            <span className="text-text-muted mx-0.5">·</span>
                            <span
                              className={
                                item.volumeMultiple >= 3.0
                                  ? 'text-amber-500 dark:text-amber-400 font-bold'
                                  : 'text-text-muted'
                              }
                              title={`Turnover: ${item.volumeMultiple.toFixed(1)}x market median float`}
                            >
                              {item.volumeMultiple.toFixed(1)}x
                            </span>
                          </>
                        )}
                      </td>

                      {/* Trend Sparkline */}
                      <td className="py-2 pl-2 pr-3 sm:pr-4 text-right">
                        <Sparkline
                          venue={item.primaryVenue}
                          base={item.base}
                          quote={item.quote}
                          windowName={timeframe}
                          isUp={isUp}
                          id={`${baseId}-${idx}-${item.base}`}
                        />
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr className="bg-surface-1">
                  <td colSpan={6} className="py-8 text-center text-text-muted text-xs bg-surface-1">
                    {loading ? (
                      <div className="flex items-center justify-center gap-1.5">
                        <div className="w-3.5 h-3.5 border-2 border-blue-600 dark:border-blue-400 border-t-transparent rounded-full animate-spin" />
                        <span>Loading live exchange market data...</span>
                      </div>
                    ) : tab === 'losers' ? (
                      `No assets are down over the ${timeframe} window across tracked venues.`
                    ) : tab === 'gainers' ? (
                      `No assets are up over the ${timeframe} window across tracked venues.`
                    ) : (
                      'No market movers found.'
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>
  );
}
