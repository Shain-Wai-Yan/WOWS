'use client';

import React, { useState } from 'react';
import type { CryptoVenue, ConnectionState } from '../../lib/market-engine/types';
import {
  CRYPTO_VENUES,
  SUPPORTED_CRYPTO_VENUES,
  isBrowserMarketDataRestricted,
} from '../../lib/market-engine/types';
import TradeTape from './TradeTape';
import MarketDataLog from './MarketDataLog';
import MarketDepthVisualizer from './MarketDepthVisualizer';
import PairInfoView from './PairInfoView';
import { X, Maximize2, Minimize2 } from 'lucide-react';
import { formatNormalizedSymbol } from '../../lib/market-engine/market-resolver';

export type BottomDockTab = 'trades' | 'datalog' | 'depth' | 'pairinfo';

export interface BottomTerminalDockProps {
  symbol: string;
  venue?: CryptoVenue;
  onVenueChange?: (venue: CryptoVenue) => void;
  onClose?: () => void;
  onToggleHeight?: () => void;
  isExpanded?: boolean;
  compact?: boolean;
  className?: string;
}

const STATUS_CONFIG: Partial<Record<string, { color: string; label: string }>> = {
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

export const BottomTerminalDock: React.FC<BottomTerminalDockProps> = ({
  symbol,
  venue = 'okx',
  onVenueChange,
  onClose,
  onToggleHeight,
  isExpanded = false,
  compact = false,
  className = '',
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<BottomDockTab>('trades');
  const [tapeStatus, setTapeStatus] = useState<ConnectionState>(() => {
    if (isBrowserMarketDataRestricted(venue) && typeof window !== 'undefined') return 'platform_restricted';
    return 'connecting';
  });
  const [minNotionalFilter, setMinNotionalFilter] = useState<number>(0);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (isBrowserMarketDataRestricted(venue) && typeof window !== 'undefined') {
      setTapeStatus('platform_restricted');
    }
  }, [venue]);

  const isCompactMode =
    compact ||
    (containerWidth !== null
      ? containerWidth < 860
      : typeof window !== 'undefined'
        ? window.innerWidth < 1024
        : false);

  const activeStatus = STATUS_CONFIG[tapeStatus] || { color: 'text-text-secondary bg-surface-3 border-hairline', label: tapeStatus };

  return (
    <div ref={containerRef} className={`flex flex-col h-full bg-surface-1 text-text-primary select-none overflow-hidden ${className}`}>
      {/* ── Single Unified Top Navigation Bar (Zero duplicate toolbars) ── */}
      <div
        className={`flex shrink-0 border-b border-hairline bg-surface-1 font-sans ${
          isCompactMode
            ? 'flex-col items-stretch gap-1.5 px-2 py-1.5'
            : 'h-9 items-center justify-between px-3'
        }`}
      >
        {/* Row 1 (or Left side when wide): Tab strip + (if compact, controls pinned right) */}
        <div className={`flex min-w-0 items-center ${isCompactMode ? 'w-full justify-between gap-1' : 'gap-1 sm:gap-2'}`}>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2 overflow-x-auto scrollbar-none pb-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('trades')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                activeTab === 'trades'
                  ? 'text-text-primary bg-surface-3 shadow-xs font-bold border border-hairline'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
            >
              Trades
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('datalog')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                activeTab === 'datalog'
                  ? 'text-text-primary bg-surface-3 shadow-xs font-bold border border-hairline'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
            >
              Data Log
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('depth')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                activeTab === 'depth'
                  ? 'text-text-primary bg-surface-3 shadow-xs font-bold border border-hairline'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
            >
              Market Depth
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pairinfo')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                activeTab === 'pairinfo'
                  ? 'text-text-primary bg-surface-3 shadow-xs font-bold border border-hairline'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
            >
              Pair Info
            </button>

            <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold bg-surface-3 text-text-primary border border-hairline ml-1 shrink-0">
              {formatNormalizedSymbol(symbol)}
            </span>

            {activeTab === 'trades' && (
              <span
                className={`inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border ${activeStatus.color} ml-1`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    tapeStatus === 'connected' ? 'bg-emerald-500 animate-ping' : 'bg-current'
                  }`}
                />
                <span className="hidden xs:inline">{activeStatus.label}</span>
              </span>
            )}
          </div>

          {/* When compact, pin Height toggle & Close button in Row 1 on the far right */}
          {isCompactMode && (
            <div className="flex shrink-0 items-center gap-1 text-text-secondary">
              {onToggleHeight && (
                <button
                  type="button"
                  onClick={onToggleHeight}
                  className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors"
                  title={isExpanded ? 'Restore Height' : 'Expand Height'}
                >
                  {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              )}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors"
                  title="Close Dock"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Row 2 (or Right side when wide): Venue Picker, Size Filter, (Height/Close when wide) */}
        {(!isCompactMode || activeTab === 'trades' || activeTab === 'datalog' || activeTab === 'depth') && (
          <div className={`flex min-w-0 items-center text-text-secondary ${isCompactMode ? 'w-full gap-1.5 justify-between' : 'gap-2'}`}>
            {(activeTab === 'trades' || activeTab === 'datalog' || activeTab === 'depth') && (
              <div className={`flex shrink min-w-0 items-center overflow-x-auto scrollbar-none bg-surface-3/80 border border-hairline rounded p-0.5 ${isCompactMode ? 'flex-1' : 'shrink-0'}`}>
                {SUPPORTED_CRYPTO_VENUES.map((v) => {
                  const isActive = venue === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onVenueChange?.(v)}
                      className={`shrink-0 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium rounded transition-all uppercase ${
                        isActive
                          ? 'bg-surface-1 text-text-primary shadow-xs font-bold border border-hairline'
                          : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                      }`}
                    >
                      {CRYPTO_VENUES[v].shortName}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'trades' && (
              <div className="relative flex shrink-0 items-center">
                <select
                  value={minNotionalFilter}
                  onChange={(e) => setMinNotionalFilter(Number(e.target.value))}
                  aria-label="Filter trade size"
                  className="bg-surface-2 border border-hairline rounded px-2 py-0.5 text-[10px] sm:text-[11px] font-mono text-text-primary font-medium focus:outline-none cursor-pointer"
                >
                  <option value={0}>All</option>
                  <option value={1000}>&gt;$1K</option>
                  <option value={10000}>&gt;$10K</option>
                  <option value={50000}>&gt;$50K</option>
                </select>
              </div>
            )}

            {/* When wide (not compact), Height & Close stay on the right of the single bar */}
            {!isCompactMode && (
              <>
                {onToggleHeight && (
                  <button
                    type="button"
                    onClick={onToggleHeight}
                    className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors shrink-0"
                    title={isExpanded ? 'Restore Height' : 'Expand Height'}
                  >
                    {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                )}
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors shrink-0"
                    title="Close Dock"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Active Tab Panel View ── */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'trades' && (
          <TradeTape
            symbol={symbol}
            initialVenue={venue}
            onVenueChange={onVenueChange}
            hideHeader={true}
            minNotionalFilter={minNotionalFilter}
            onStatusChange={setTapeStatus}
            className="h-full border-0"
            onClose={onClose}
            onToggleHeight={onToggleHeight}
            isExpanded={isExpanded}
          />
        )}

        {activeTab === 'datalog' && (
          <MarketDataLog
            symbol={symbol}
            venue={venue}
            className="h-full"
          />
        )}

        {activeTab === 'depth' && (
          <MarketDepthVisualizer
            symbol={symbol}
            venue={venue}
            className="h-full"
          />
        )}

        {activeTab === 'pairinfo' && (
          <PairInfoView
            symbol={symbol}
            venue={venue}
            className="h-full"
          />
        )}
      </div>
    </div>
  );
};

export default BottomTerminalDock;
