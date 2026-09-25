'use client';

import React, { useEffect, useState, useMemo } from 'react';
import type { CryptoVenue } from '../../lib/market-engine/types';

export interface MarketDataLogProps {
  symbol: string;
  venue?: CryptoVenue;
  className?: string;
}

interface CandleLogEntry {
  timeStr: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isUp: boolean;
}

function formatPrice(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '—';
  if (val >= 10_000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return val.toPrecision(5);
}

function formatVolume(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '0.00';
  if (vol >= 1_000_000) return `${(vol / 1e6).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1e3).toFixed(2)}K`;
  return vol.toFixed(2);
}

export const MarketDataLog: React.FC<MarketDataLogProps> = ({
  symbol,
  venue = 'okx',
  className = '',
}) => {
  const [entries, setEntries] = useState<CandleLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setEntries([]);

    const clean = symbol.replace(/[-/_]/g, '').toUpperCase();
    const yahooSymbol = clean.endsWith('USDT') ? `${clean.slice(0, -4)}-USD` : clean;

    // Fetch recent 1d / 15m candle history from internal API
    const to = Math.floor(Date.now() / 1000);
    const from = to - 24 * 60 * 60; // past 24 hours
    const url = `/api/tradingview/history?symbol=${encodeURIComponent(yahooSymbol)}&resolution=15&from=${from}&to=${to}`;

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`History request failed (${res.status})`);
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (data?.s === 'ok' && Array.isArray(data.t) && data.t.length > 0) {
          const list: CandleLogEntry[] = [];
          for (let i = data.t.length - 1; i >= 0; i--) {
            const open = Number(data.o[i]);
            const high = Number(data.h[i]);
            const low = Number(data.l[i]);
            const close = Number(data.c[i]);
            const volume = Number(data.v?.[i] ?? 0);
            const ts = Number(data.t[i]) * 1000;
            const date = new Date(ts);
            const timeStr = date.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: true,
            });

            list.push({
              timeStr,
              open,
              high,
              low,
              close,
              volume,
              isUp: close >= open,
            });
          }
          setEntries(list.slice(0, 30));
        } else setEntries([]);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [symbol, venue]);

  const maxVolume = useMemo(() => {
    return Math.max(...entries.map((e) => e.volume), 1);
  }, [entries]);

  const latest = entries[0];

  return (
    <div className={`flex h-full bg-surface-1 text-text-primary select-none overflow-hidden font-mono text-[11px] ${className}`}>
      {/* ── Left Sidebar Summary (Matching Image 1: Latest, Open, High, Low, Vol) ── */}
      <div className="w-48 sm:w-56 shrink-0 border-r border-hairline p-3 sm:p-4 flex flex-col justify-start bg-surface-2/20">
        <span className="text-[10px] uppercase font-bold text-text-secondary mb-1">Latest</span>
        <div
          className={`text-xl sm:text-2xl font-bold tracking-tight mb-4 tabular-nums ${
            latest?.isUp ? 'text-positive' : 'text-negative'
          }`}
        >
          {latest ? formatPrice(latest.close) : '—'}
        </div>

        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between text-text-secondary">
            <span>Open</span>
            <span className="tabular-nums font-bold text-text-primary">
              {latest ? formatPrice(latest.open) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>High</span>
            <span className="tabular-nums font-bold text-text-primary">
              {latest ? formatPrice(latest.high) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Low</span>
            <span className="tabular-nums font-bold text-text-primary">
              {latest ? formatPrice(latest.low) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Vol</span>
            <span className="tabular-nums font-bold text-text-primary">
              {latest ? formatVolume(latest.volume) : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* ── Right Table (Matching Image 1: TIME, OPEN, HIGH, LOW, CLOSE, VOLUME) ── */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Table Header */}
        <div className="grid grid-cols-[1.2fr_1fr_1fr_1fr_1.1fr_1fr] items-center px-4 py-2 text-[9px] sm:text-[10px] font-bold text-text-secondary uppercase tracking-wider border-b border-hairline bg-surface-2/60 shrink-0">
          <div>TIME</div>
          <div className="text-right">OPEN</div>
          <div className="text-right">HIGH</div>
          <div className="text-right">LOW</div>
          <div className="text-right">CLOSE</div>
          <div className="text-right">VOLUME</div>
        </div>

        {/* Rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-surface-2/15">
          {loading && (
            <div className="flex h-full items-center justify-center text-text-muted">Loading market history…</div>
          )}
          {!loading && entries.length === 0 && (
            <div className="flex h-full items-center justify-center text-text-muted">No market history available.</div>
          )}
          {entries.map((item, idx) => {
            const volPercent = Math.min(100, Math.max(4, (item.volume / maxVolume) * 100));

            return (
              <div
                key={`${item.timeStr}-${idx}`}
                className="grid grid-cols-[1.2fr_1fr_1fr_1fr_1.1fr_1fr] items-center px-4 py-1.5 hover:bg-surface-2/30 transition-colors text-[10px] sm:text-[11px]"
              >
                <span className="text-text-secondary font-medium tabular-nums truncate pr-2">{item.timeStr}</span>
                <span className="text-right text-text-primary font-medium tabular-nums pr-2">{formatPrice(item.open)}</span>
                <span className="text-right text-text-primary font-medium tabular-nums pr-2">{formatPrice(item.high)}</span>
                <span className="text-right text-text-primary font-medium tabular-nums pr-2">{formatPrice(item.low)}</span>
                <span
                  className={`text-right font-bold tabular-nums pr-2 ${
                    item.isUp ? 'text-positive' : 'text-negative'
                  }`}
                >
                  {formatPrice(item.close)}
                </span>

                {/* VOLUME with proportional tinted background bar matching Image 1 */}
                <div className="relative text-right tabular-nums pr-1">
                  <div
                    className={`absolute inset-y-0 right-0 pointer-events-none rounded-sm transition-all duration-150 ${
                      item.isUp ? 'bg-emerald-500/15' : 'bg-rose-500/15'
                    }`}
                    style={{ width: `${volPercent}%` }}
                  />
                  <span className="relative z-10 text-text-primary font-medium">
                    {formatVolume(item.volume)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MarketDataLog;
