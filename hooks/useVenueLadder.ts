'use client';

import { useState, useEffect } from 'react';
import type { CryptoVenue } from '../lib/market-engine/types';
import { marketDataHub } from '../lib/market-engine/market-data-hub';
import {
  buildEmptyVenueLadderSnapshot,
  type VenueLadderSnapshot,
} from '../lib/market-engine/venue-quote-store';
import { detectCryptoVenueAndSymbol } from '../lib/stream/symbols';

export function useVenueLadder(symbol: string, primaryVenue: CryptoVenue = 'okx') {
  const [snapshot, setSnapshot] = useState<VenueLadderSnapshot>(() =>
    buildEmptyVenueLadderSnapshot(symbol),
  );

  useEffect(() => {
    const cryptoInfo = detectCryptoVenueAndSymbol(symbol);
    if (!cryptoInfo.isCrypto) {
      return;
    }

    // Subscribe to multi-venue quotes coordinated by MarketDataHub
    const unsub = marketDataHub.subscribeVenueLadder(symbol, primaryVenue, (newSnap) => {
      setSnapshot(newSnap);
    });

    return () => {
      unsub();
    };
  }, [symbol, primaryVenue]);

  return snapshot;
}
