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
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState<BottomDockTab>('trades');
  const [tapeStatus, setTapeStatus] = useState<ConnectionState>(() => {
    if (isBrowserMarketDataRestricted(venue) && typeof window !== 'undefined') return 'platform_restricted';
    return 'connecting';
  });
  const [minNotionalFilter, setMinNotionalFilter] = useState<number>(0);

  React.useEffect(() => {
    if (isBrowserMarketDataRestricted(venue) && typeof window !== 'undefined') {
      setTapeStatus('platform_restricted');
    }
  }, [venue]);

  const activeStatus = STATUS_CONFIG[tapeStatus] || { color: 'text-text-secondary bg-surface-3 border-hairline', label: tapeStatus };

  return (
    <div className={`flex flex-col h-full bg-surface-1 text-text-primary select-none overflow-hidden ${className}`}>
      {/* ── Single Unified Top Navigation Bar (Zero duplicate toolbars) ── */}
      <div className="flex h-9 items-center justify-between px-3 border-b border-hairline bg-surface-1 shrink-0 font-sans">
        {/* Left: Tab strip */}
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('trades')}
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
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
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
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
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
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
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
              activeTab === 'pairinfo'
                ? 'text-text-primary bg-surface-3 shadow-xs font-bold border border-hairline'
                : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
            }`}
          >
            Pair Info
          </button>

          <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold bg-surface-3 text-text-primary border border-hairline ml-1">
            {formatNormalizedSymbol(symbol)}
          </span>

          {activeTab === 'trades' && (
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border ${activeStatus.color} ml-1`}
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

        {/* Right Action Controls: Venue Picker, Size Filter (Trades), Expand Height, Close */}
        <div className="flex items-center gap-2 text-text-secondary">
          {(activeTab === 'trades' || activeTab === 'datalog' || activeTab === 'depth') && (
            <div className="flex max-w-[45vw] items-center overflow-x-auto bg-surface-3/80 border border-hairline rounded p-0.5">
              {SUPPORTED_CRYPTO_VENUES.map((v) => {
                const isActive = venue === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onVenueChange?.(v)}
                    className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-medium rounded transition-all uppercase ${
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
            <div className="relative flex items-center">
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

          {onToggleHeight && (
            <button
              type="button"
              onClick={onToggleHeight}
              className="p-1 rounded text-text-secondary hover:text-text-primary transition-colors"
              title={isExpanded ? 'Restore Height' : 'Expand Height'}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-text-secondary hover:text-text-primary transition-colors"
              title="Close Dock"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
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
