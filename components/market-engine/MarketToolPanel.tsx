'use client';

import React from 'react';
import type { CryptoVenue } from '../../lib/market-engine/types';
import VenueLadder from './VenueLadder';
import OrderBookPane from './OrderBookPane';
import { Layers, X } from 'lucide-react';
import { formatNormalizedSymbol } from '../../lib/market-engine/market-resolver';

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
  const displaySymbol = formatNormalizedSymbol(symbol);

  return (
    <div className={`flex flex-col h-full bg-surface-1 border-l border-hairline overflow-hidden ${className}`}>
      {/* ── Main Tool Header ── */}
      <div className="flex h-9 items-center justify-between border-b border-hairline px-3 bg-surface-1 shrink-0">
        <div className="flex items-center gap-1.5 font-semibold text-xs text-gray-200">
          <Layers className="h-3.5 w-3.5 text-indigo-400" />
          <span>Market Depth & Venues</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-medium bg-surface-3 text-zinc-300 border border-hairline ml-1">
            {displaySymbol}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:text-gray-100 transition-colors"
            title="Close Panel"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* ── Top Section: Venue Ladder (All Venues) ── */}
      <div className="flex flex-col shrink-0 max-h-[50%] overflow-y-auto border-b border-hairline">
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
