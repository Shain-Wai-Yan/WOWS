import type { CryptoVenue } from '../market-engine/types.ts';

/** Paper and live execution deliberately remain different trust domains. */
export type TradingMode = 'paper' | 'live';

export interface ExchangeConnectionSummary {
  id: string;
  venue: CryptoVenue;
  status: 'disconnected' | 'connecting' | 'connected' | 'degraded' | 'reauth_required';
  canRead: boolean;
  canTrade: boolean;
  /** Safe display metadata only. API credentials must never cross this boundary. */
  label?: string;
}

export interface LiveOrderRequest {
  clientOrderId: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit' | 'stop';
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce?: 'day' | 'gtc';
}

export interface LiveOrderResult {
  venue: CryptoVenue;
  exchangeOrderId: string;
  clientOrderId: string;
  status: 'accepted' | 'open' | 'filled' | 'rejected';
  submittedAt: number;
  reason?: string;
}

/**
 * Contract for a future privileged execution boundary.
 *
 * Implementations belong in a desktop shell or hardened server-side vault,
 * never in browser components or the public market-data runtime.
 */
export interface LiveExchangeAdapter {
  readonly venue: CryptoVenue;
  getConnection(): Promise<ExchangeConnectionSummary>;
  placeOrder(order: LiveOrderRequest, confirmationToken: string): Promise<LiveOrderResult>;
  cancelOrder(exchangeOrderId: string, symbol: string, confirmationToken: string): Promise<void>;
}

export class LiveTradingUnavailableError extends Error {
  constructor(venue: CryptoVenue) {
    super(`Live trading for ${venue} is not configured`);
    this.name = 'LiveTradingUnavailableError';
  }
}

/**
 * Explicit registry for privileged adapters. Empty by default: adding public
 * market-data support can never make real-money execution available.
 */
export class LiveExchangeRegistry {
  private readonly adapters = new Map<CryptoVenue, LiveExchangeAdapter>();

  public register(adapter: LiveExchangeAdapter): () => void {
    if (this.adapters.has(adapter.venue)) {
      throw new Error(`A live adapter is already registered for ${adapter.venue}`);
    }
    this.adapters.set(adapter.venue, adapter);
    return () => {
      if (this.adapters.get(adapter.venue) === adapter) this.adapters.delete(adapter.venue);
    };
  }

  public get(venue: CryptoVenue): LiveExchangeAdapter {
    const adapter = this.adapters.get(venue);
    if (!adapter) throw new LiveTradingUnavailableError(venue);
    return adapter;
  }

  public has(venue: CryptoVenue): boolean {
    return this.adapters.has(venue);
  }
}

export const liveExchangeRegistry = new LiveExchangeRegistry();
