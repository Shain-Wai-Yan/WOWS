'use client';

import { useState, useEffect, useRef } from 'react';
import type { CryptoVenue } from '../lib/market-engine/types';
import { marketDataHub } from '../lib/market-engine/market-data-hub';
import {
  buildEmptyVenueLadderSnapshot,
  type VenueLadderSnapshot,
} from '../lib/market-engine/venue-quote-store';
import { detectCryptoVenueAndSymbol } from '../lib/stream/symbols';

export function useVenueLadder(symbol: string, primaryVenue: CryptoVenue = 'okx') {
  const primaryVenueRef = useRef(primaryVenue);
  primaryVenueRef.current = primaryVenue;
  const [snapshot, setSnapshot] = useState<VenueLadderSnapshot>(() =>
    buildEmptyVenueLadderSnapshot(symbol),
  );

  useEffect(() => {
    const cryptoInfo = detectCryptoVenueAndSymbol(symbol);
    if (!cryptoInfo.isCrypto) {
      return;
    }

    // Subscribe to multi-venue quotes coordinated by MarketDataHub
    // Changing the selected primary venue only changes presentation and which
    // order-book/tape is active. The ladder already owns every venue stream;
    // restarting all nine here races CCXT unwatch messages against fresh HTX
    // subscriptions and causes unnecessary reconnect churn.
    const unsub = marketDataHub.subscribeVenueLadder(cryptoInfo.symbol, primaryVenueRef.current, (newSnap) => {
      setSnapshot(newSnap);
    });

    return () => {
      unsub();
    };
  }, [symbol]);

  return snapshot;
}
