'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CryptoVenue } from '@/lib/market-engine/types';
import {
  analyzeCloseSeries,
  type TechnicalSummary,
} from '@/lib/market-engine/technical-analysis';

type WindowName = '1h' | '24h' | '7d';
const WINDOWS: WindowName[] = ['1h', '24h', '7d'];
const WINDOW_LABELS: Record<WindowName, string> = {
  '1h': '1 hour',
  '24h': '24 hours',
  '7d': '7 days',
};
const CANDLE_VENUES = new Set<CryptoVenue>(['binance', 'okx', 'bybit', 'bitget', 'kraken']);

const METER_SEGMENTS = [
  { start: 195, end: 216, color: '#b42331', label: 'Strong sell' },
  { start: 226, end: 250, color: '#f23645', label: 'Sell' },
  { start: 262, end: 278, color: '#a3a3a3', label: 'Neutral' },
  { start: 290, end: 314, color: '#3b82f6', label: 'Buy' },
  { start: 324, end: 345, color: '#2454d8', label: 'Strong buy' },
] as const;

function pointOnArc(angle: number, radius = 78): [number, number] {
  const radians = (angle * Math.PI) / 180;
  return [120 + radius * Math.cos(radians), 105 + radius * Math.sin(radians)];
}

function arcPath(startAngle: number, endAngle: number): string {
  const [startX, startY] = pointOnArc(startAngle);
  const [endX, endY] = pointOnArc(endAngle);
  return `M ${startX.toFixed(2)} ${startY.toFixed(2)} A 78 78 0 0 1 ${endX.toFixed(2)} ${endY.toFixed(2)}`;
}

function TechnicalMeter({ score, signalLabel }: { score: number; signalLabel: string }) {
  const normalizedScore = Math.max(-1, Math.min(1, score));
  const needleAngle = 270 + normalizedScore * 75;
  const [needleX, needleY] = pointOnArc(needleAngle, 57);
  const needleDx = needleX - 120;
  const needleDy = needleY - 105;
  const needleLength = Math.hypot(needleDx, needleDy);
  const perpendicularX = -needleDy / needleLength;
  const perpendicularY = needleDx / needleLength;
  const baseLeftX = 120 + perpendicularX * 4.5;
  const baseLeftY = 105 + perpendicularY * 4.5;
  const baseRightX = 120 - perpendicularX * 4.5;
  const baseRightY = 105 - perpendicularY * 4.5;
  const signalTone = signalLabel === 'Buy'
    ? 'text-emerald-600 dark:text-emerald-400'
    : signalLabel === 'Sell'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-amber-600 dark:text-amber-400';

  return (
    <div className="mt-3 flex flex-col items-center" aria-label={`Technical signal meter: ${signalLabel}`}>
      <svg
        viewBox="0 0 240 125"
        className="h-auto w-full max-w-[290px] drop-shadow-sm"
        role="img"
        aria-labelledby="technical-meter-title technical-meter-desc"
      >
        <title id="technical-meter-title">Technical signal meter</title>
        <desc id="technical-meter-desc">
          The needle shows the combined signal from strong sell through neutral to strong buy.
        </desc>
        {METER_SEGMENTS.map((segment) => (
          <path
            key={segment.label}
            d={arcPath(segment.start, segment.end)}
            fill="none"
            stroke={segment.color}
            strokeWidth="9"
            strokeLinecap="round"
          />
        ))}
        <path
          d={`M ${needleX.toFixed(2)} ${needleY.toFixed(2)} L ${baseLeftX.toFixed(2)} ${baseLeftY.toFixed(2)} Q 120 111 ${baseRightX.toFixed(2)} ${baseRightY.toFixed(2)} Z`}
          fill="currentColor"
          className="text-text-primary"
        />
      </svg>
      <p className={`-mt-2 text-2xl font-semibold tracking-tight ${signalTone}`}>{signalLabel}</p>
    </div>
  );
}

export default function CryptoTechnicalAnalysis({
  base,
  quote,
  venue,
}: {
  base: string;
  quote: string;
  venue: CryptoVenue;
}) {
  const [windowName, setWindowName] = useState<WindowName>('24h');
  const [summary, setSummary] = useState<TechnicalSummary | null>(null);
  const [source, setSource] = useState<{ venue: string; quote: string } | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const generationRef = useRef(0);
  const requestRef = useRef<AbortController | null>(null);
  const selectedVenue = CANDLE_VENUES.has(venue) ? venue : 'binance';

  const load = useCallback(async (manual = false, showLoading = false) => {
    requestRef.current?.abort();
    const generation = ++generationRef.current;
    const controller = new AbortController();
    requestRef.current = controller;
    if (manual) setRefreshing(true);
    else if (showLoading) setStatus('loading');
    try {
      const params = new URLSearchParams({
        venue: selectedVenue,
        base: base.toUpperCase(),
        quote: quote.toUpperCase(),
        window: windowName,
      });
      const response = await fetch(`/api/crypto/sparkline?${params}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json() as { points?: unknown; venue?: unknown; quote?: unknown };
      const points = Array.isArray(payload.points)
        ? payload.points.filter((point): point is number => Number.isFinite(point) && point > 0)
        : [];
      const next = analyzeCloseSeries(points);
      if (generation !== generationRef.current) return;
      setSummary(next);
      setSource(next ? {
        venue: typeof payload.venue === 'string' ? payload.venue : selectedVenue,
        quote: typeof payload.quote === 'string' ? payload.quote : quote,
      } : null);
      setStatus(next ? 'ready' : 'unavailable');
    } catch (error) {
      if ((error as Error).name !== 'AbortError' && generation === generationRef.current) {
        setSummary(null);
        setSource(null);
        setStatus('unavailable');
      }
    } finally {
      if (generation === generationRef.current) setRefreshing(false);
    }
  }, [base, quote, selectedVenue, windowName]);

  useEffect(() => {
    void load(false, true);
    const timer = window.setInterval(() => void load(), 60_000);
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidates whichever request is current at cleanup time
      generationRef.current++;
      requestRef.current?.abort();
      window.clearInterval(timer);
    };
  }, [load]);

  const score = summary?.score ?? 0;
  const signalLabel = summary ? summary.signal[0].toUpperCase() + summary.signal.slice(1) : 'Unavailable';

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={`${base} technical analysis`}>
      <div className="flex-1 overflow-y-auto px-4 pb-5 pt-4">
        <div className="text-center">
          <p className="text-lg font-semibold tracking-tight text-text-primary">
            Technical Analysis for{' '}
            <span className="text-blue-500">{base.toUpperCase()}/{source?.quote ?? quote.toUpperCase()}</span>
          </p>
        </div>

        <div className="relative mt-3 flex min-h-10 items-center justify-center gap-1.5">
          <div className="inline-flex items-center rounded-xl neu-inset-sm p-1 gap-1">
            {WINDOWS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setWindowName(value)}
                className={`rounded-lg px-3 py-1 text-xs font-mono font-bold transition-all cursor-pointer ${
                  windowName === value ? 'neu-btn-active text-amber-500' : 'neu-btn text-text-muted hover:text-text-primary'
                }`}
                aria-pressed={windowName === value}
              >
                {WINDOW_LABELS[value]}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="absolute right-0 flex size-7.5 items-center justify-center rounded-xl neu-btn text-text-muted transition-all hover:text-text-primary disabled:opacity-50 cursor-pointer"
            aria-label="Refresh technical analysis"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {status === 'loading' ? (
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 md:items-center animate-pulse" aria-label="Loading exchange technical analysis">
            <div className="order-2 md:order-1 h-64 rounded-xl bg-[var(--neu-surface-sunken)]" />
            <div className="order-1 md:order-2 space-y-4">
              <div className="mx-auto h-32 w-60 rounded-full bg-[var(--neu-surface-sunken)]" />
              <div className="mx-auto grid max-w-xs grid-cols-3 gap-8">
                {[1, 2, 3].map((key) => (
                  <div key={key} className="h-12 rounded-xl bg-[var(--neu-surface-sunken)]" />
                ))}
              </div>
            </div>
          </div>
        ) : summary ? (
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 md:items-center">
            {/* Calculation / Indicator breakdown: Left on desktop, bottom on mobile */}
            <div className="order-2 md:order-1">
              <div className="overflow-hidden rounded-xl border border-[var(--neu-rim)]/80 bg-[var(--neu-surface-raised)]/60">
                <div className="grid grid-cols-[minmax(0,1fr)_auto_5rem] items-center gap-3 border-b border-[var(--neu-rim)]/80 bg-[var(--neu-surface-sunken)] px-3 py-2 text-[9px] font-mono font-bold uppercase tracking-wider text-text-muted">
                  <span>Indicator</span>
                  <span className="text-right">Value</span>
                  <span className="text-right">Signal</span>
                </div>
                <div className="divide-y divide-[var(--neu-rim-dark)]/30">
                  {summary.indicators.map((indicator, index) => {
                    const signalTone = indicator.signal === 'buy'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : indicator.signal === 'sell'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400';
                    const dotTone = indicator.signal === 'buy'
                      ? 'bg-emerald-500 dark:bg-emerald-400'
                      : indicator.signal === 'sell'
                        ? 'bg-rose-500 dark:bg-rose-400'
                        : 'bg-amber-500 dark:bg-amber-400';

                    return (
                      <div
                        key={indicator.name}
                        className={`grid grid-cols-[minmax(0,1fr)_auto_5rem] items-center gap-3 px-3 py-2 text-xs font-mono transition-colors hover:bg-[var(--neu-surface-raised)] ${
                          index % 2 === 1 ? 'bg-[var(--neu-surface-sunken)]/40' : ''
                        }`}
                      >
                        <span className="truncate font-medium text-text-primary">{indicator.name}</span>
                        <span className="font-mono tabular-nums text-text-secondary">{indicator.displayValue}</span>
                        <span className={`inline-flex items-center justify-end gap-1.5 font-bold uppercase ${signalTone}`}>
                          <span className={`size-1.5 rounded-full ${dotTone}`} aria-hidden />
                          {indicator.signal}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Technical Meter & Consensus counts: Right on desktop, top on mobile */}
            <div className="order-1 md:order-2 flex flex-col items-center justify-center">
              <p className="text-center text-[10px] uppercase tracking-[0.16em] text-text-muted">
                {source?.venue} · real exchange candles
              </p>
              <TechnicalMeter score={score} signalLabel={signalLabel} />
              <div className="mx-auto mt-2 grid w-full max-w-xs grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-xs font-semibold text-text-primary">Sell</p>
                  <p className="mt-0.5 font-mono text-lg sm:text-xl text-rose-400">{summary.sell}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-text-primary">Neutral</p>
                  <p className="mt-0.5 font-mono text-lg sm:text-xl text-text-muted">{summary.neutral}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-text-primary">Buy</p>
                  <p className="mt-0.5 font-mono text-lg sm:text-xl text-blue-500">{summary.buy}</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-center text-xs text-text-muted">
            Exchange candle history is temporarily unavailable for this pair.
          </div>
        )}
      </div>
    </section>
  );
}
