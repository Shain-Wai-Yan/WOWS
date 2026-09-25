'use client';

import React, { useState, useRef, useEffect } from 'react';
import { CRYPTO_VENUES, type CryptoVenue } from '../../lib/market-engine/types';
import { useOrderBook } from '../../hooks/useOrderBook';
import { Zap, ChevronDown } from 'lucide-react';

export interface OrderBookPaneProps {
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
}) => {
  const [grouping, setGrouping] = useState<string>('Auto');
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const tickSize = grouping === 'Auto' ? null : Number(grouping);
  const { snapshot, status } = useOrderBook({ venue, symbol, depthLimit, tickSize });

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
    <div className={`flex flex-col h-full bg-surface-1 text-text-primary select-none overflow-hidden font-mono text-[11px] ${className}`}>
      {/* ── Section Title (Clean, without unneeded drag handle) ── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-hairline bg-surface-2/30 shrink-0">
        <span className="font-sans font-semibold text-xs text-text-primary tracking-tight">Order Book</span>
      </div>

      {/* ── Table Header (PRICE, SIZE, TOTAL, Pickable Grouping Dropdown) ── */}
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] px-3 py-1 text-[9px] font-bold text-text-secondary uppercase tracking-wider border-b border-hairline bg-surface-2/60 shrink-0 relative">
        <div>PRICE</div>
        <div className="text-right">SIZE</div>
        <div className="flex items-center justify-end gap-1 text-right relative" ref={dropdownRef}>
          <span>TOTAL</span>
          <button
            type="button"
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-2 hover:bg-surface-3 text-text-primary font-bold border border-hairline text-[8px] font-mono transition-colors cursor-pointer shadow-2xs"
            title="Select tick size / price grouping"
          >
            <span>{grouping}</span>
            <ChevronDown className="w-2.5 h-2.5 text-text-secondary" />
          </button>

          {/* Grouping Dropdown (matching Pairlens Image 1) */}
          {isDropdownOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 w-24 max-h-56 overflow-y-auto bg-surface-1 border border-hairline-strong rounded-md shadow-elev-2 py-1 text-left font-mono">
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
                    className={`w-full px-3 py-1 text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-surface-3 text-text-primary font-bold'
                        : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary font-medium'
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

      {/* ── Book Rows Container (Asks + Spread + Bids stuck together, space only at the bottom) ── */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {/* Asks (Red, highest price at top, lowest ask touching spread) */}
        <div className="flex flex-col shrink-0 divide-y divide-surface-2/10">
          {snapshot.asks.map((ask) => (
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

        {/* ── Mid Spread Divider (Matching Image 4: SPREAD 50.0000 · 0.060%) ── */}
        <div className="flex items-center justify-center gap-2 px-3 py-1 border-y border-hairline bg-surface-2/60 text-[10px] text-text-secondary shrink-0">
          <span className="font-bold text-text-secondary tracking-wider">SPREAD</span>
          <span className="tabular-nums font-bold text-text-primary">
            {formatBookPrice(snapshot.spread)}
          </span>
          <span className="text-text-muted">·</span>
          <span className="tabular-nums text-text-secondary font-medium">
            {snapshot.spreadPercent.toFixed(3)}%
          </span>
        </div>

        {/* ── Bids (Green, highest bid touching spread, lowest bid at bottom) ── */}
        <div className="flex flex-col shrink-0 divide-y divide-surface-2/10">
          {snapshot.bids.map((bid) => (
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

        {/* ── Depth Imbalance Bar (Matching Image 4: B 26.2% | 73.8% S stuck directly below bids) ── */}
        <div className="flex flex-col px-3 py-1.5 border-t border-hairline bg-surface-2/40 text-[10px] shrink-0">
          <div className="flex items-center justify-between font-mono mb-1 text-[10px]">
            <span className="text-positive font-bold">
              B {snapshot.imbalance.bidRatio.toFixed(1)}%
            </span>
            <span className="text-negative font-bold">
              {snapshot.imbalance.askRatio.toFixed(1)}% S
            </span>
          </div>
          <div className="w-full h-1 bg-surface-3 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${snapshot.imbalance.bidRatio}%` }}
            />
            <div
              className="h-full bg-rose-500 transition-all duration-200"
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
