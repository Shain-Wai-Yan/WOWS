'use client';

import Image from 'next/image';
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
import { detectCryptoVenueAndSymbol } from '../../lib/stream/symbols';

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
  venue: controlledVenue = 'okx',
  onVenueChange,
  onClose,
  onToggleHeight,
  isExpanded = false,
  compact = false,
  className = '',
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);
  const [internalVenue, setInternalVenue] = useState<CryptoVenue>(controlledVenue);

  React.useEffect(() => {
    setInternalVenue(controlledVenue);
  }, [controlledVenue]);

  const activeVenue = onVenueChange ? controlledVenue : internalVenue;

  const handleVenueChange = (newVenue: CryptoVenue) => {
    setInternalVenue(newVenue);
    onVenueChange?.(newVenue);
  };

  const [activeTab, setActiveTab] = useState<BottomDockTab>('trades');
  const [tapeStatus, setTapeStatus] = useState<ConnectionState>(() => {
    if (isBrowserMarketDataRestricted(activeVenue) && typeof window !== 'undefined') return 'platform_restricted';
    return 'connecting';
  });
  const [minNotionalFilter, setMinNotionalFilter] = useState<number>(0);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth((current) => { const width = Math.round(entry.contentRect.width); return current === width ? current : width; });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (isBrowserMarketDataRestricted(activeVenue) && typeof window !== 'undefined') {
      setTapeStatus('platform_restricted');
    }
  }, [activeVenue]);

  const isCompactMode =
    compact ||
    (containerWidth !== null
      ? containerWidth < 860
      : typeof window !== 'undefined'
        ? window.innerWidth < 1024
        : false);

  const isNarrowMode = containerWidth === null ? compact : containerWidth < 520;
  const activeStatus = STATUS_CONFIG[tapeStatus] || { color: 'text-text-secondary bg-surface-3 border-hairline', label: tapeStatus };

  return (
    <div ref={containerRef} className={`flex flex-col h-full bg-white dark:bg-[var(--neu-bg)] text-text-primary select-none overflow-hidden ${className}`}>
      {/* ── Single Unified Top Navigation Bar (Zero duplicate toolbars) ── */}
      {isNarrowMode ? <div className="flex h-9 min-w-0 shrink-0 items-center gap-1.5 border-b border-hairline bg-surface-1 px-2">
        <select aria-label="Live tape view" value={activeTab} onChange={(event) => setActiveTab(event.target.value as BottomDockTab)} className="h-6 min-w-0 flex-1 rounded border border-hairline bg-surface-1 px-1 text-[10px]"><option value="trades">Trades</option><option value="datalog">Data log</option><option value="depth">Depth</option><option value="pairinfo">Pair info</option></select>
        {activeTab !== 'pairinfo' && <select aria-label="Live tape venue" value={activeVenue} onChange={(event) => handleVenueChange(event.target.value as CryptoVenue)} className="h-6 min-w-0 max-w-24 flex-1 rounded border border-hairline bg-surface-1 px-1 text-[10px]">{SUPPORTED_CRYPTO_VENUES.map((venue) => <option key={venue} value={venue}>{CRYPTO_VENUES[venue].shortName}</option>)}</select>}
        {activeTab === 'trades' && <select aria-label="Filter trade size" value={minNotionalFilter} onChange={(event) => setMinNotionalFilter(Number(event.target.value))} className="h-6 w-14 shrink-0 rounded border border-hairline bg-surface-1 px-1 text-[10px]"><option value={0}>All</option><option value={1000}>&gt;$1K</option><option value={10000}>&gt;$10K</option><option value={50000}>&gt;$50K</option></select>}
        {activeTab === 'trades' && <span role="status" aria-label={activeStatus.label} title={activeStatus.label} className={`h-1.5 w-1.5 shrink-0 rounded-full ${tapeStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`} />}
        {onClose && <button type="button" onClick={onClose} aria-label="Close tape" className="shrink-0 text-text-muted"><X className="h-3.5 w-3.5" /></button>}
      </div> : <div
        className={`flex shrink-0 border-b border-[var(--neu-rim-dark)] bg-white dark:bg-gradient-to-b dark:from-[var(--neu-surface-raised)] dark:to-[var(--neu-surface)] font-sans ${
          isCompactMode
            ? 'flex-col items-stretch gap-1.5 px-2 py-1.5'
            : 'h-9 items-center justify-between px-3'
        }`}
      >
        {/* Row 1 (or Left side when wide): Tab strip + (if compact, controls pinned right) */}
        <div className={`flex min-w-0 items-center ${isCompactMode ? 'w-full justify-between gap-1' : 'gap-1 sm:gap-2'}`}>
          <div className="flex min-w-0 items-center gap-1 sm:gap-1.5 overflow-x-auto scrollbar-none bg-zinc-100/70 dark:bg-transparent neu-inset-sm rounded-xl p-1 border border-[var(--neu-rim-dark)]">
            <button
              type="button"
              onClick={() => setActiveTab('trades')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'trades'
                  ? 'neu-btn-active text-amber-400 font-bold shadow-xs'
                  : 'neu-btn text-text-secondary hover:text-text-primary'
              }`}
            >
              Trades
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('datalog')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'datalog'
                  ? 'neu-btn-active text-amber-400 font-bold shadow-xs'
                  : 'neu-btn text-text-secondary hover:text-text-primary'
              }`}
            >
              Data Log
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('depth')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'depth'
                  ? 'neu-btn-active text-amber-400 font-bold shadow-xs'
                  : 'neu-btn text-text-secondary hover:text-text-primary'
              }`}
            >
              Market Depth
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pairinfo')}
              className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'pairinfo'
                  ? 'neu-btn-active text-amber-400 font-bold shadow-xs'
                  : 'neu-btn text-text-secondary hover:text-text-primary'
              }`}
            >
              Pair Info
            </button>
          </div>

          {/* When compact, pin Height toggle & Close button in Row 1 on the far right */}
          {isCompactMode && (
            <div className="flex shrink-0 items-center gap-1 text-text-secondary ml-auto">
              {onToggleHeight && (
                <button
                  type="button"
                  onClick={onToggleHeight}
                  className="p-1 rounded-md text-text-secondary hover:text-text-primary neu-btn transition-colors"
                  title={isExpanded ? 'Restore Height' : 'Expand Height'}
                >
                  {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              )}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-md text-text-secondary hover:text-text-primary neu-btn transition-colors"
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
              <div className={`flex shrink min-w-0 items-center gap-1 sm:gap-1.5 overflow-x-auto scrollbar-none bg-zinc-100/70 dark:bg-transparent neu-inset-sm border border-[var(--neu-rim-dark)] rounded-xl p-1 ${isCompactMode ? 'flex-1' : 'shrink-0'}`}>
                {SUPPORTED_CRYPTO_VENUES.map((v) => {
                  const isActive = activeVenue === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => handleVenueChange(v)}
                      title={CRYPTO_VENUES[v].name}
                      aria-label={CRYPTO_VENUES[v].name}
                      aria-pressed={isActive}
                      className={`shrink-0 flex items-center gap-1.5 px-2 py-0.5 sm:py-1 rounded-lg transition-all cursor-pointer ${
                        isActive
                          ? '!bg-blue-500/15 !border-blue-500 !text-blue-600 dark:!text-blue-400 font-extrabold outline outline-2 outline-blue-500 dark:outline-blue-400 outline-offset-1 shadow-sm'
                          : 'neu-btn text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <Image width={14} height={14} unoptimized
                        src={`/venues/${v}.png`}
                        alt=""
                        className="w-3.5 h-3.5 object-contain rounded-full shrink-0"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                      <span className="text-[10px] sm:text-[11px] font-semibold uppercase">{CRYPTO_VENUES[v].shortName}</span>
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
                  className="neu-btn border border-[var(--neu-rim-dark)] rounded-lg px-2 py-0.5 text-[10px] sm:text-[11px] font-mono text-text-primary font-medium focus:outline-none cursor-pointer"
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
                    className="p-1 rounded-md text-text-secondary hover:text-text-primary neu-btn transition-colors shrink-0"
                    title={isExpanded ? 'Restore Height' : 'Expand Height'}
                  >
                    {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                )}
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded-md text-text-secondary hover:text-text-primary neu-btn transition-colors shrink-0"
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

      }

      {/* ── Active Tab Panel View ── */}
      <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-[var(--neu-bg)]">
        {!detectCryptoVenueAndSymbol(symbol).isCrypto ? <div className="grid h-full place-content-center gap-2 p-4 text-center text-xs text-text-muted">
          <p>Live tape and market depth require a crypto pair.</p>
          <p>Select a crypto instrument from your watchlist.</p>
        </div> : <>
        {activeTab === 'trades' && (
          <TradeTape
            symbol={symbol}
            initialVenue={activeVenue}
            onVenueChange={handleVenueChange}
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
            venue={activeVenue}
            className="h-full"
          />
        )}

        {activeTab === 'depth' && (
          <MarketDepthVisualizer
            symbol={symbol}
            venue={activeVenue}
            className="h-full"
          />
        )}

        {activeTab === 'pairinfo' && (
          <PairInfoView
            symbol={symbol}
            venue={activeVenue}
            className="h-full"
          />
        )}
        </>}
      </div>
    </div>
  );
};

export default BottomTerminalDock;
