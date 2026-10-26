'use client';

import { useEffect, useState, useMemo } from 'react';
import type { CryptoVenue, Trade, ConnectionState, MarketCapabilities } from '../lib/market-engine/types';
import { tradeStore } from '../lib/market-engine/trade-store';
import { cryptoMarketAdapter } from '../lib/market-engine/ccxt-runtime';

export interface UseMarketTapeOptions {
  venue: CryptoVenue;
  symbol: string;
  enabled?: boolean;
  maxVisible?: number;
  /** Disable the independent price stream for tables that only render snapshots. */
  includePrice?: boolean;
}

export interface UseMarketTapeResult {
  trades: readonly Trade[];
  status: ConnectionState;
  venue: CryptoVenue;
  symbol: string;
  capabilities: MarketCapabilities;
  latestPrice: number | null;
}

const DEFAULT_MAX_VISIBLE = 200;

/**
 * Custom React hook subscribing to 50ms bounded Time & Sales trade snapshots.
 *
 * Implements the single batching authority architecture:
 * Does NOT double-throttle; subscribes strictly to the 50ms flushed snapshots from TradeStore.
 */
export function useMarketTape(options: UseMarketTapeOptions): UseMarketTapeResult {
  const { venue, symbol, enabled = true, maxVisible = DEFAULT_MAX_VISIBLE, includePrice = true } = options;

  const [trades, setTrades] = useState<readonly Trade[]>(() => {
    if (!enabled || !symbol) return [];
    return tradeStore.getSnapshot(venue, symbol).slice(0, maxVisible);
  });

  const [status, setStatus] = useState<ConnectionState>(() => {
    if (!enabled) return 'disconnected';
    return cryptoMarketAdapter.getConnectionState(venue);
  });

  const [latestPrice, setLatestPrice] = useState<number | null>(() => {
    if (!enabled || !symbol || !includePrice) return null;
    return tradeStore.getLatestPrice(venue, symbol);
  });

  const capabilities = useMemo(() => {
    return cryptoMarketAdapter.getCapabilities(venue);
  }, [venue]);

  // Subscribe to connection state changes
  useEffect(() => {
    if (!enabled) {
      setStatus('disconnected');
      return;
    }

    const unsubStatus = cryptoMarketAdapter.onConnectionStateChange(venue, (nextState) => {
      setStatus(nextState);
    });

    return () => {
      unsubStatus();
    };
  }, [venue, enabled]);

  // Subscribe to 50ms tape snapshots & live price updates
  useEffect(() => {
    if (!enabled || !symbol) {
      setTrades([]);
      setLatestPrice(null);
      return;
    }

    // Subscribe to 50ms batched tape updates
    const unsubTape = tradeStore.subscribeTapeSnapshot(venue, symbol, (snapshot) => {
      setTrades(snapshot.length > maxVisible ? snapshot.slice(0, maxVisible) : snapshot);
    });

    // Subscribe to coalesced price updates
    const unsubPrice = includePrice ? tradeStore.subscribePrice(venue, symbol, (price) => {
      setLatestPrice(price);
    }) : () => {};

    return () => {
      unsubTape();
      unsubPrice();
    };
  }, [venue, symbol, enabled, maxVisible, includePrice]);

  return {
    trades,
    status,
    venue,
    symbol,
    capabilities,
    latestPrice,
  };
}
