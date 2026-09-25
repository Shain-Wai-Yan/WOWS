'use client';

import React, { useState } from 'react';
import type { CryptoVenue } from '@/lib/market-engine/types';
import { CRYPTO_VENUES } from '@/lib/market-engine/types';
import { Panel, PanelHeader, PanelBody } from '@/components/Panel';
import VenueLadder from '@/components/market-engine/VenueLadder';
import TradeTape from '@/components/trade/TradeTape';

export interface CryptoTradingPanelsProps {
  symbol: string;
  initialVenue?: CryptoVenue;
}

export function CryptoTradingPanels({
  symbol,
  initialVenue = 'binance',
}: CryptoTradingPanelsProps) {
  const [activeVenue, setActiveVenue] = useState<CryptoVenue>(initialVenue);

  const venueName = CRYPTO_VENUES[activeVenue]?.name ?? activeVenue;

  return (
    <>
      {/* Live Multi-CEX Venue Ladder */}
      <Panel className="rounded-none border-x-0 sm:rounded-2xl sm:border border-hairline shadow-none sm:shadow-elev-1">
        <PanelHeader
          title="Venue Ladder & Quotes"
          subtitle="Real-time multi-exchange BBO comparison"
        />
        <PanelBody className="p-0">
          <VenueLadder
            symbol={symbol}
            primaryVenue={activeVenue}
            onSelectPrimaryVenue={setActiveVenue}
            className="border-0 rounded-none"
          />
        </PanelBody>
      </Panel>

      {/* Live Trades Tape */}
      <Panel className="rounded-none border-x-0 sm:rounded-2xl sm:border border-hairline shadow-none sm:shadow-elev-1">
        <PanelHeader
          title="Live Time & Sales"
          subtitle={`Real-time ${venueName} order flow and tape`}
        />
        <PanelBody className="p-0 h-[320px]">
          <TradeTape
            symbol={symbol}
            initialVenue={activeVenue}
            onVenueChange={setActiveVenue}
            className="h-full border-0 rounded-none"
          />
        </PanelBody>
      </Panel>
    </>
  );
}

export default CryptoTradingPanels;
