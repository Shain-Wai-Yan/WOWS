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
      <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border flex flex-col overflow-hidden h-[480px] sm:h-[520px] xl:h-[550px] xl:max-h-[550px]">
        <PanelHeader
          title="Venue Ladder & Quotes"
          subtitle="Real-time multi-exchange BBO comparison & spreads"
        />
        <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-0 overflow-hidden">
          <div className="neu-well h-full max-h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner flex flex-col min-h-0">
            <VenueLadder
              symbol={symbol}
              primaryVenue={activeVenue}
              onSelectPrimaryVenue={setActiveVenue}
              className="h-full max-h-full flex-1 min-h-0 border-0 rounded-lg sm:rounded-xl overflow-hidden"
            />
          </div>
        </PanelBody>
      </Panel>

      {/* Live Trades Tape */}
      <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border flex flex-col overflow-hidden h-[420px] sm:h-[460px] xl:h-[520px] xl:max-h-[520px]">
        <PanelHeader
          title="Live Time & Sales"
          subtitle={`Real-time ${venueName} order flow and tape`}
        />
        <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-0 overflow-hidden">
          <div className="neu-well h-full max-h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner flex flex-col min-h-0">
            <TradeTape
              symbol={symbol}
              initialVenue={activeVenue}
              onVenueChange={setActiveVenue}
              className="h-full max-h-full flex-1 min-h-0 border-0 rounded-lg sm:rounded-xl overflow-hidden"
            />
          </div>
        </PanelBody>
      </Panel>
    </>
  );
}

export default CryptoTradingPanels;
