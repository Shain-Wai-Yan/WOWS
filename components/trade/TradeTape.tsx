'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Zap,
  X,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Globe2,
} from 'lucide-react';
import type { CryptoVenue, ConnectionState } from '../../lib/market-engine/types';
import { CRYPTO_VENUES, SUPPORTED_CRYPTO_VENUES } from '../../lib/market-engine/types';
import { useMarketTape } from '../../hooks/useMarketTape';
import { formatNormalizedSymbol } from '../../lib/market-engine/market-resolver';
import OrderBookPane from '../market-engine/OrderBookPane';

export interface TradeTapeProps {
  initialVenue?: CryptoVenue;
  symbol: string;
  className?: string;
  onVenueChange?: (venue: CryptoVenue) => void;
  maxVisible?: number;
  onClose?: () => void;
  onToggleHeight?: () => void;
  isExpanded?: boolean;
  hideHeader?: boolean;
  minNotionalFilter?: number;
  onStatusChange?: (status: ConnectionState) => void;
}

/** Formats execution size */
function formatSize(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '—';
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(2)}M`;
  if (size >= 1_000) return `${(size / 1_000).toFixed(2)}K`;
  if (size >= 1) return size.toFixed(4);
  return size.toPrecision(4);
}

/** Formats quote notional value */
function formatNotional(value: number, currency: string = 'USDT'): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  const prefix = currency === 'USD' || currency === 'USDT' || currency === 'USDC' ? '$' : '';
  const suffix = prefix === '' ? ` ${currency}` : '';

  if (value >= 1_000_000) return `${prefix}${(value / 1e6).toFixed(2)}M${suffix}`;
  if (value >= 1_000) return `${prefix}${(value / 1e3).toFixed(1)}K${suffix}`;
  if (value >= 100) return `${prefix}${value.toFixed(0)}${suffix}`;
  if (value >= 1) return `${prefix}${value.toFixed(2)}${suffix}`;
  return `${prefix}${value.toPrecision(3)}${suffix}`;
}

/** Formats execution price */
function formatPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '—';
  if (price >= 10_000) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (price >= 1) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  return price.toPrecision(5);
}

/** Formats timestamp to HH:mm:ss (or HH:mm:ss.SS on larger screens) */
function formatTimestamp(ts: number, includeMs = false): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  if (!includeMs) return `${hh}:${mm}:${ss}`;
  const ms = String(Math.floor(d.getMilliseconds() / 10)).padStart(2, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export const TradeTape: React.FC<TradeTapeProps> = ({
  initialVenue = 'okx',
  symbol,
  className = '',
  onVenueChange,
  maxVisible = 200,
  onClose,
  onToggleHeight,
  isExpanded = false,
  hideHeader = false,
  minNotionalFilter: controlledFilter,
  onStatusChange,
}) => {
  const [activeTab, setActiveTab] = useState<'trades' | 'depth'>('trades');
  const [selectedVenue, setSelectedVenue] = useState<CryptoVenue>(initialVenue);
  const [internalFilter, setInternalFilter] = useState<number>(0);

  const minNotionalFilter = controlledFilter !== undefined ? controlledFilter : internalFilter;

  useEffect(() => {
    setSelectedVenue(initialVenue);
  }, [initialVenue]);

  const { trades, status, latestPrice } = useMarketTape({
    venue: selectedVenue,
    symbol,
    maxVisible,
  });

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  const handleSelectVenue = (venue: CryptoVenue) => {
    setSelectedVenue(venue);
    onVenueChange?.(venue);
  };

  // Filter trades by min notional if filter is applied
  const filteredTrades = useMemo(() => {
    if (minNotionalFilter <= 0) return trades;
    return trades.filter((t) => t.notional >= minNotionalFilter);
  }, [trades, minNotionalFilter]);

  // Aggregate trade metrics for pressure ratio bar
  const metrics = useMemo(() => {
    let buyVol = 0;
    let sellVol = 0;
    let totalNotional = 0;

    for (const t of trades) {
      totalNotional += t.notional;
      if (t.side === 'buy') buyVol += t.notional;
      else if (t.side === 'sell') sellVol += t.notional;
    }

    const directionalNotional = buyVol + sellVol;
    const directionalBuyPercent = directionalNotional > 0 ? (buyVol / directionalNotional) * 100 : 50;
    return { buyPercent: directionalBuyPercent, totalNotional, count: trades.length };
  }, [trades]);

  const displaySymbol = formatNormalizedSymbol(symbol);

  // Connection badge color
  const statusConfig: Partial<Record<string, { color: string; label: string }>> = {
    connected: { color: 'text-positive bg-emerald-500/10 border-emerald-500/30', label: 'Live' },
    connecting: { color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30', label: 'Connecting' },
    waiting_for_data: { color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30', label: 'Waiting' },
    platform_restricted: { color: 'text-text-secondary bg-surface-3 border-hairline', label: 'Desktop Only' },
    geo_blocked: { color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20', label: 'Geo Restricted' },
    degraded: { color: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/30', label: 'Degraded' },
    reconnecting: { color: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/30', label: 'Reconnecting' },
    disconnected: { color: 'text-text-muted bg-surface-3 border-hairline', label: 'Offline' },
    error: { color: 'text-negative bg-rose-500/10 border-rose-500/30', label: 'Error' },
  };
  const activeStatus = statusConfig[status] || { color: 'text-text-secondary bg-surface-3 border-hairline', label: status };

  return (
    <div
      className={`flex flex-col bg-surface-1 ${
        hideHeader ? '' : 'border border-hairline overflow-hidden shadow-2xl'
      } text-text-primary select-none ${className}`}
    >
      {/* ── Standalone Compact Header Toolbar (Only shown when not docked inside BottomTerminalDock) ── */}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-hairline bg-surface-2/60 shrink-0">
          {/* Left: Tab strip */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('trades')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide transition-colors ${
                activeTab === 'trades'
                  ? 'bg-surface-3 text-text-primary font-bold shadow-xs border border-hairline'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
            >
              Trades
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('depth')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide transition-colors ${
                activeTab === 'depth'
                  ? 'bg-surface-3 text-text-primary font-bold shadow-xs border border-hairline'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
            >
              Market Depth
            </button>

            <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-surface-3 text-text-primary border border-hairline ml-1">
              {displaySymbol}
            </span>

            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[10px] font-medium border ${activeStatus.color} ml-1`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  status === 'connected' ? 'bg-emerald-500 animate-ping' : 'bg-current'
                }`}
              />
              <span className="hidden xs:inline">{activeStatus.label}</span>
            </span>
          </div>

          {/* Right: Venue Switcher & Compact Filter */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Segmented venue control */}
            <div className="flex max-w-[48vw] items-center overflow-x-auto bg-surface-3/80 border border-hairline rounded p-0.5">
              {SUPPORTED_CRYPTO_VENUES.map((v) => {
                const isActive = selectedVenue === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => handleSelectVenue(v)}
                    className={`px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-medium rounded transition-all uppercase ${
                      isActive
                        ? 'bg-surface-1 text-text-primary shadow-xs font-bold border border-hairline'
                        : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                    }`}
                    title={CRYPTO_VENUES[v].name}
                  >
                    {CRYPTO_VENUES[v].shortName}
                  </button>
                );
              })}
            </div>

            {/* Compact Notional Filter */}
            <div className="relative flex items-center">
              <select
                value={minNotionalFilter}
                onChange={(e) => setInternalFilter(Number(e.target.value))}
                aria-label="Filter trade size"
                className="bg-surface-2 border border-hairline rounded px-1.5 py-0.5 text-[10px] sm:text-[11px] font-mono text-text-primary focus:outline-none cursor-pointer max-w-[75px] sm:max-w-none font-medium"
              >
                <option value={0}>All</option>
                <option value={1000}>&gt;$1K</option>
                <option value={10000}>&gt;$10K</option>
                <option value={50000}>&gt;$50K</option>
              </select>
            </div>

            {/* Optional height toggle or close buttons */}
            {onToggleHeight && (
              <button
                type="button"
                onClick={onToggleHeight}
                className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors hidden sm:flex"
                title={isExpanded ? 'Collapse' : 'Expand'}
              >
                {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors"
                title="Close panel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'depth' ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <OrderBookPane venue={selectedVenue} symbol={symbol} />
        </div>
      ) : (
        <>
          {/* ── Pressure Ratio Bar ── */}
          <div className="flex flex-col border-b border-hairline bg-surface-2/30 px-3 py-1 text-[10px] shrink-0">
            <div className="flex items-center justify-between text-text-secondary mb-0.5 font-mono">
              <span className="text-positive flex items-center gap-0.5 font-bold">
                <ArrowUp className="w-2.5 h-2.5 stroke-[2.5]" />
                Buy {metrics.buyPercent.toFixed(1)}%
              </span>
              <span className="text-text-secondary font-semibold text-[9px] sm:text-[10px]">
                {metrics.count} prints ({formatNotional(metrics.totalNotional)})
              </span>
              <span className="text-negative flex items-center gap-0.5 font-bold">
                Sell {(100 - metrics.buyPercent).toFixed(1)}%
                <ArrowDown className="w-2.5 h-2.5 stroke-[2.5]" />
              </span>
            </div>
            <div className="w-full h-1 bg-surface-3 rounded-full overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${metrics.buyPercent}%` }}
              />
              <div
                className="h-full bg-rose-500 transition-all duration-300"
                style={{ width: `${100 - metrics.buyPercent}%` }}
              />
            </div>
          </div>

          {/* ── Table Header (Price close to Side, Size/Value/Time with equal 1fr spacing) ── */}
          <div className="grid grid-cols-[2.6rem_5.2rem_1fr_1fr] min-[520px]:grid-cols-[2.8rem_5.6rem_1fr_1fr_1fr] items-center px-3 py-1 text-[9px] sm:text-[10px] font-bold text-text-secondary uppercase tracking-wider border-b border-hairline bg-surface-2/60 shrink-0">
            <div>Side</div>
            <div className="text-right">Price</div>
            <div className="text-right">Size</div>
            <div className="text-right hidden min-[520px]:block">Value</div>
            <div className="text-right">Time ∨</div>
          </div>

          {/* ── Virtual / Scrollable Full-Width Tinted Trade Rows ── */}
          <div className="flex-1 overflow-y-auto font-mono text-[10px] sm:text-[11px] scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent divide-y divide-surface-2/40">
            {status === 'platform_restricted' ? (
              <div className="flex flex-col items-center justify-center h-44 px-4 text-center text-text-secondary gap-2 text-xs">
                <div className="p-2 rounded-full bg-surface-3 text-zinc-400">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <span className="font-semibold text-text-primary">Desktop Environment Required</span>
                <p className="text-[11px] text-text-muted max-w-xs leading-relaxed">
                  Coinbase WebSocket streaming requires desktop client or dedicated relay. Switch to <strong className="text-accent-ink font-semibold">OKX</strong> for instant live trades.
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectVenue('okx')}
                  className="mt-1 px-3 py-1 rounded bg-surface-3 hover:bg-surface-4 text-text-primary border border-hairline font-semibold text-[11px] transition-colors"
                >
                  Switch to OKX
                </button>
              </div>
            ) : status === 'geo_blocked' ? (
              <div className="flex flex-col items-center justify-center h-44 px-4 text-center text-text-secondary gap-2 text-xs">
                <div className="p-2 rounded-full bg-amber-500/10 text-amber-500">
                  <Globe2 className="w-5 h-5" />
                </div>
                <span className="font-semibold text-amber-400">Binance Geo-Restricted (HTTP 451)</span>
                <p className="text-[11px] text-text-muted max-w-xs leading-relaxed">
                  Binance public streaming endpoints are restricted from your current network IP location. Switch to <strong className="text-accent-ink font-semibold">OKX</strong> for unrestricted streaming.
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectVenue('okx')}
                  className="mt-1 px-3 py-1 rounded bg-surface-3 hover:bg-surface-4 text-text-primary border border-hairline font-semibold text-[11px] transition-colors"
                >
                  Switch to OKX
                </button>
              </div>
            ) : filteredTrades.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-36 text-text-secondary gap-1.5 text-xs">
                <Zap className="w-4 h-4 text-text-muted animate-pulse" />
                <span className="font-medium text-text-primary">Waiting for live trades on {selectedVenue.toUpperCase()}...</span>
                <span className="text-[10px] text-text-muted font-mono">
                  {symbol} • {status}
                </span>
              </div>
            ) : (
              filteredTrades.map((trade) => {
                const isBuy = trade.side === 'buy';
                const isSell = trade.side === 'sell';

                const rowBg = isBuy
                  ? 'bg-emerald-500/8 dark:bg-emerald-500/12 hover:bg-emerald-500/15'
                  : isSell
                  ? 'bg-rose-500/8 dark:bg-rose-500/12 hover:bg-rose-500/18'
                  : 'hover:bg-surface-3/30';

                const priceColor = isBuy
                  ? 'text-positive font-bold'
                  : isSell
                  ? 'text-negative font-bold'
                  : 'text-text-primary font-bold';

                return (
                  <div
                    key={trade.id}
                    className={`grid grid-cols-[2.6rem_5.2rem_1fr_1fr] min-[520px]:grid-cols-[2.8rem_5.6rem_1fr_1fr_1fr] items-center px-3 py-0.5 sm:py-1 transition-colors duration-100 ${rowBg}`}
                  >
                    {/* Side with clean arrow */}
                    <div className="flex items-center gap-0.5 font-bold text-[10px]">
                      {isBuy ? (
                        <span className="flex items-center text-positive gap-0.5">
                          <ArrowUp className="w-2.5 h-2.5 stroke-[3]" />
                          <span>Buy</span>
                        </span>
                      ) : isSell ? (
                        <span className="flex items-center text-negative gap-0.5">
                          <ArrowDown className="w-2.5 h-2.5 stroke-[3]" />
                          <span>Sell</span>
                        </span>
                      ) : (
                        <span className="text-text-secondary font-medium">Mid</span>
                      )}
                    </div>

                    {/* Price (close to Side) */}
                    <div className={`text-right tabular-nums truncate ${priceColor}`}>
                      {formatPrice(trade.price)}
                    </div>

                    {/* Size (1fr equal spacing) */}
                    <div className="text-right text-text-primary font-medium tabular-nums truncate">
                      {formatSize(trade.size)}
                    </div>

                    {/* Notional Value (1fr equal spacing) */}
                    <div className="text-right text-text-primary font-medium tabular-nums truncate hidden min-[520px]:block">
                      {formatNotional(trade.notional, trade.notionalCurrency)}
                    </div>

                    {/* Timestamp (1fr equal spacing) */}
                    <div className="text-right text-[9px] sm:text-[10px] text-text-secondary font-medium tabular-nums truncate">
                      <span className="md:hidden">{formatTimestamp(trade.timestamp, false)}</span>
                      <span className="hidden md:inline">{formatTimestamp(trade.timestamp, true)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* ── Honest Operational Telemetry Footer ── */}
          <div className="flex items-center justify-between px-2.5 py-1 border-t border-hairline bg-surface-2/60 text-[9px] sm:text-[10px] text-text-secondary font-mono shrink-0">
            <div className="flex items-center gap-1.5 truncate">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>LIVE <strong className="text-text-primary uppercase font-bold">{selectedVenue}</strong></span>
              <span className="text-text-muted">•</span>
              <span>Buffer: <strong className="text-text-primary font-bold">{filteredTrades.length}</strong>/<span className="text-text-secondary">{maxVisible}</span></span>
              <span className="hidden sm:inline text-text-muted">•</span>
              <span className="hidden sm:inline text-text-secondary">50ms batch</span>
            </div>
            {latestPrice !== null && (
              <div className="flex items-center gap-1 font-mono text-[10px] sm:text-xs text-text-secondary shrink-0">
                <span className="text-text-secondary text-[9px] sm:text-[10px]">Last:</span>
                <span className="font-bold text-text-primary">${formatPrice(latestPrice)}</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default TradeTape;
