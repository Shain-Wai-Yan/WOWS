'use client';

import { useState, useEffect, useRef } from 'react';
import type { CryptoVenue, ConnectionState } from '../lib/market-engine/types';
import { cryptoMarketAdapter } from '../lib/market-engine/ccxt-runtime';
import { marketDataHub } from '../lib/market-engine/market-data-hub';
import {
  OrderBookStore,
  type OrderBookSnapshot,
} from '../lib/market-engine/orderbook-store';
import { detectCryptoVenueAndSymbol } from '../lib/stream/symbols';

export interface UseOrderBookOptions {
  venue: CryptoVenue;
  symbol: string;
  depthLimit?: number;
  tickSize?: number | null;
}

export function useOrderBook({ venue, symbol, depthLimit = 5, tickSize = null }: UseOrderBookOptions) {
  const [snapshot, setSnapshot] = useState<OrderBookSnapshot | null>(null);
  const [status, setStatus] = useState<ConnectionState>(() => cryptoMarketAdapter.getConnectionState(venue));
  const storeRef = useRef<OrderBookStore | null>(null);
  const tickSizeRef = useRef(tickSize);
  tickSizeRef.current = tickSize;

  useEffect(() => {
    storeRef.current?.setGrouping(tickSize);
  }, [tickSize]);

  useEffect(() => {
    const cryptoInfo = detectCryptoVenueAndSymbol(symbol);
    if (!cryptoInfo.isCrypto) {
      setSnapshot(null);
      setStatus('disconnected');
      return;
    }

    const store = new OrderBookStore(venue, symbol, depthLimit, tickSizeRef.current);
    storeRef.current = store;

    // Subscribe to store's 50ms throttled presentation snapshots
    const storeUnsub = store.subscribe((newSnap) => {
      setSnapshot(newSnap);
    });

    // Subscribe to connection state
    const connUnsub = cryptoMarketAdapter.onConnectionStateChange(venue, (state) => {
      setStatus(state);
    });

    // Subscribe to exchange orderbook stream through central MarketDataHub
    const obUnsub = marketDataHub.subscribeOrderBook(venue, symbol, (book) => {
      store.pushBook(book);
    });

    return () => {
      storeUnsub();
      connUnsub();
      obUnsub();
      store.destroy();
      storeRef.current = null;
    };
  }, [venue, symbol, depthLimit]);

  return { snapshot, status };
}
