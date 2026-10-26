'use client';

import React from 'react';
import type { CryptoVenue } from '../../lib/market-engine/types';
import VenueLadder from './VenueLadder';
import OrderBookPane from './OrderBookPane';
import { Layers, X } from 'lucide-react';
import { formatNormalizedSymbol } from '../../lib/market-engine/market-resolver';
import { detectCryptoVenueAndSymbol } from '../../lib/stream/symbols';

export interface MarketToolPanelProps {
  symbol: string;
  primaryVenue: CryptoVenue;
  onSelectPrimaryVenue: (venue: CryptoVenue) => void;
  onClose?: () => void;
  className?: string;
}

export const MarketToolPanel: React.FC<MarketToolPanelProps> = ({
  symbol,
  primaryVenue,
  onSelectPrimaryVenue,
  onClose,
  className = '',
}) => {
  if (!detectCryptoVenueAndSymbol(symbol).isCrypto) {
    return <div className={`grid h-full place-content-center gap-2 p-5 text-center text-xs text-text-muted ${className}`}>
      <p>Depth &amp; venues requires a crypto pair.</p>
      <p>Select a crypto instrument from your watchlist.</p>
    </div>;
  }
  const displaySymbol = formatNormalizedSymbol(symbol);

  return (
    <div className={`flex flex-col h-full bg-white dark:bg-[var(--neu-bg)] border-l border-[var(--neu-rim-dark)] overflow-hidden ${className}`}>
      {/* ── Main Tool Header ── */}
      <div className="flex h-10 items-center justify-between border-b border-[var(--neu-rim-dark)] px-3 bg-white dark:bg-gradient-to-b dark:from-[var(--neu-surface-raised)] dark:to-[var(--neu-surface)] shrink-0">
        <div className="flex items-center gap-2 font-semibold text-xs text-text-primary">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-500/20 neu-inset-sm text-indigo-400">
            <Layers className="h-3.5 w-3.5" />
          </span>
          <span>Market Depth & Venues</span>
          <span className="text-[10px] px-2 py-0.5 rounded-lg font-mono font-semibold neu-inset-sm text-accent-ink border border-[var(--neu-rim-dark)] ml-1">
            {displaySymbol}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--neu-rim-dark)] neu-btn text-text-muted hover:text-text-primary transition-all cursor-pointer"
            title="Close Panel"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* ── Top Section: Venue Ladder (All Venues) ── */}
      <div className="flex flex-col shrink-0 max-h-[50%] overflow-y-auto border-b border-[var(--neu-rim-dark)]">
        <VenueLadder
          symbol={symbol}
          primaryVenue={primaryVenue}
          onSelectPrimaryVenue={onSelectPrimaryVenue}
          className="border-0"
        />
      </div>

      {/* ── Bottom Section: L2 Order Book (Primary Venue) ── */}
      <div className="flex-1 min-h-[220px] flex flex-col overflow-hidden">
        <OrderBookPane
          venue={primaryVenue}
          symbol={symbol}
          depthLimit={5}
          className="border-0 flex-1"
        />
      </div>
    </div>
  );
};

export default MarketToolPanel;
