'use client';

import React, { useState, useRef, useEffect } from 'react';
import { CRYPTO_VENUES, type CryptoVenue } from '../../lib/market-engine/types';
import { useOrderBook } from '../../hooks/useOrderBook';
import { Zap, ChevronDown } from 'lucide-react';

export interface OrderBookPaneProps {
  fitHeight?: boolean;
  venue: CryptoVenue;
  symbol: string;
  className?: string;
  depthLimit?: number;
}

const GROUPING_OPTIONS = [
  'Auto',
  '0.01',
  '0.02',
  '0.05',
  '0.1',
  '0.2',
  '0.5',
  '1',
  '2',
  '5',
  '10',
  '20',
  '50',
] as const;

function formatBookPrice(price: number): string {
  if (price >= 10_000) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (price >= 1) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return price.toPrecision(5);
}

function formatBookSize(size: number): string {
  if (size >= 1_000) return `${(size / 1_000).toFixed(2)}K`;
  if (size >= 1) return size.toFixed(4);
  return size.toFixed(4);
}

export const OrderBookPane: React.FC<OrderBookPaneProps> = ({
  venue,
  symbol,
  className = '',
  depthLimit = 5,
  fitHeight = false,
}) => {
  const [grouping, setGrouping] = useState<string>('Auto');
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [visibleLevels, setVisibleLevels] = useState(depthLimit);

  const tickSize = grouping === 'Auto' ? null : Number(grouping);
  const { snapshot, status } = useOrderBook({ venue, symbol, depthLimit, tickSize });
  const bookReady = Boolean(snapshot?.asks.length || snapshot?.bids.length);

  useEffect(() => {
    if (!fitHeight || !panelRef.current) return;
    const node = panelRef.current;
    const measure = () => setVisibleLevels(Math.max(1, Math.min(depthLimit, Math.floor((node.clientHeight - 140) / 40))));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [fitHeight, depthLimit, bookReady, status]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  if (status === 'platform_restricted') {
    return (
      <div className={`flex flex-col items-center justify-center p-6 text-zinc-500 gap-2 text-xs h-full bg-surface-1 ${className}`}>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700 uppercase">
          Desktop Only
        </span>
        <span className="text-center text-zinc-400 font-sans max-w-[200px] text-[11px]">
          {CRYPTO_VENUES[venue].name} requires a desktop wrapper or market relay in web browsers.
        </span>
      </div>
    );
  }

  if (status === 'geo_blocked') {
    return (
      <div className={`flex flex-col items-center justify-center p-6 text-zinc-500 gap-2 text-xs h-full bg-surface-1 ${className}`}>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 uppercase">
          Geo Restricted
        </span>
        <span className="text-center text-zinc-400 font-sans max-w-[200px] text-[11px]">
          {venue.toUpperCase()} WebSocket stream is unavailable in this region (451/403).
        </span>
      </div>
    );
  }

  if (!snapshot || (snapshot.asks.length === 0 && snapshot.bids.length === 0)) {
    return (
      <div className={`flex flex-col items-center justify-center p-6 text-zinc-500 gap-2 text-xs h-full bg-surface-1 ${className}`}>
        <Zap className="w-4 h-4 text-zinc-600 animate-pulse" />
        <span className="text-zinc-300 font-medium">Loading L2 Order Book...</span>
        <span className="text-[10px] text-zinc-500 font-mono">{venue.toUpperCase()} · {symbol}</span>
      </div>
    );
  }

  return (
    <div ref={panelRef} className={`flex flex-col h-full bg-white dark:bg-[var(--neu-bg)] text-text-primary select-none overflow-hidden font-mono text-[11px] ${className}`}>
      {/* ── Section Title (Clean, with Grouping Dropdown on right) ── */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] shrink-0">
        <span className="font-sans font-semibold text-xs text-text-primary tracking-tight">Order Book</span>

        {/* Grouping Dropdown in Title Header */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            className="neu-btn flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-text-primary font-bold border border-[var(--neu-rim-dark)] text-[10px] font-mono transition-all cursor-pointer shadow-xs"
            title="Select tick size / price grouping"
          >
            <span className="text-[9px] text-text-muted font-normal uppercase">Tick:</span>
            <span>{grouping}</span>
            <ChevronDown className="w-2.5 h-2.5 text-text-muted" />
          </button>

          {/* Grouping Dropdown */}
          {isDropdownOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-50 w-28 max-h-56 overflow-y-auto bg-[var(--neu-surface)] border border-[var(--neu-rim-dark)] neu-card rounded-xl shadow-elev-2 py-1 text-left font-mono">
              {GROUPING_OPTIONS.map((opt) => {
                const isSelected = grouping === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setGrouping(opt);
                      setIsDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--neu-surface-raised)] text-accent-ink font-bold'
                        : 'text-text-secondary hover:bg-[var(--neu-surface-raised)] hover:text-text-primary font-medium'
                    }`}
                  >
                    <span>{opt}</span>
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Table Header (PRICE, SIZE, TOTAL) ── */}
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] px-3 py-1.5 text-[9px] font-bold text-zinc-500 uppercase tracking-wider border-b border-[var(--neu-rim-dark)] bg-white dark:bg-[var(--neu-surface-sunken)] shrink-0">
        <div>PRICE</div>
        <div className="text-right">SIZE</div>
        <div className="text-right">TOTAL</div>
      </div>

      {/* ── Book Rows Container (Asks + Spread + Bids stuck together, space only at the bottom) ── */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col bg-white dark:bg-transparent">
        {/* Asks (Red, highest price at top, lowest ask touching spread) */}
        <div className="flex flex-col shrink-0 divide-y divide-[var(--neu-rim-dark)]/20">
          {(fitHeight ? snapshot.asks.slice(-visibleLevels) : snapshot.asks).map((ask) => (
            <div
              key={`ask-${ask.price}`}
              className="relative grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center px-3 py-0.5 hover:bg-rose-500/10 transition-colors"
            >
              {/* Red stepped depth background bar */}
              <div
                className="absolute inset-y-0 right-0 bg-rose-500/10 dark:bg-rose-500/15 pointer-events-none transition-all duration-150"
                style={{ width: `${Math.min(100, Math.max(5, ask.depthPercent))}%` }}
              />
              <span className="relative z-10 text-negative font-bold tabular-nums truncate">
                {formatBookPrice(ask.price)}
              </span>
              <span className="relative z-10 text-right text-text-primary font-medium tabular-nums truncate">
                {formatBookSize(ask.size)}
              </span>
              <span className="relative z-10 text-right text-text-secondary tabular-nums truncate">
                {formatBookSize(ask.cumulative)}
              </span>
            </div>
          ))}
        </div>

        {/* ── Mid Spread Divider ── */}
        <div className="flex items-center justify-center gap-2 px-3 py-1 border-y border-[var(--neu-rim-dark)] bg-white dark:bg-[var(--neu-surface-sunken)] text-[10px] text-text-secondary shrink-0">
          <span className="font-bold text-zinc-400 tracking-wider">SPREAD</span>
          <span className="tabular-nums font-bold text-text-primary">
            {formatBookPrice(snapshot.spread)}
          </span>
          <span className="text-zinc-500">·</span>
          <span className="tabular-nums text-text-secondary font-medium">
            {snapshot.spreadPercent.toFixed(3)}%
          </span>
        </div>

        {/* ── Bids (Green, highest bid touching spread, lowest bid at bottom) ── */}
        <div className="flex flex-col shrink-0 divide-y divide-[var(--neu-rim-dark)]/20">
          {(fitHeight ? snapshot.bids.slice(0, visibleLevels) : snapshot.bids).map((bid) => (
            <div
              key={`bid-${bid.price}`}
              className="relative grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center px-3 py-0.5 hover:bg-emerald-500/10 transition-colors"
            >
              {/* Green stepped depth background bar */}
              <div
                className="absolute inset-y-0 right-0 bg-emerald-500/10 dark:bg-emerald-500/15 pointer-events-none transition-all duration-150"
                style={{ width: `${Math.min(100, Math.max(5, bid.depthPercent))}%` }}
              />
              <span className="relative z-10 text-positive font-bold tabular-nums truncate">
                {formatBookPrice(bid.price)}
              </span>
              <span className="relative z-10 text-right text-text-primary font-medium tabular-nums truncate">
                {formatBookSize(bid.size)}
              </span>
              <span className="relative z-10 text-right text-text-secondary tabular-nums truncate">
                {formatBookSize(bid.cumulative)}
              </span>
            </div>
          ))}
        </div>

        {/* ── Depth Imbalance Bar ── */}
        <div className="flex flex-col px-3 py-2 border-t border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] text-[10px] shrink-0">
          <div className="flex items-center justify-between font-mono mb-1.5 text-[10px]">
            <span className="text-positive font-bold">
              B {snapshot.imbalance.bidRatio.toFixed(1)}%
            </span>
            <span className="text-negative font-bold">
              {snapshot.imbalance.askRatio.toFixed(1)}% S
            </span>
          </div>
          <div className="w-full h-1.5 neu-inset-sm rounded-full overflow-hidden p-[1px] flex">
            <div
              className="h-full bg-emerald-500 rounded-l-full transition-all duration-200"
              style={{ width: `${snapshot.imbalance.bidRatio}%` }}
            />
            <div
              className="h-full bg-rose-500 rounded-r-full transition-all duration-200"
              style={{ width: `${snapshot.imbalance.askRatio}%` }}
            />
          </div>
        </div>

        {/* ── Remaining empty space left only at the very bottom below the entire book ── */}
        <div className="flex-1 min-h-0" />
      </div>
    </div>
  );
};

export default OrderBookPane;
