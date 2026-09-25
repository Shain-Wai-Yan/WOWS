/**
 * Core Domain Types & Interfaces for the WOWS Crypto Market Engine.
 *
 * All higher-level UI components (TradeTape, AdvancedChart, OrderBook)
 * interact EXCLUSIVELY with these normalized models.
 * No exchange-specific or CCXT types leak above this boundary.
 */

/**
 * Supported browser-capable crypto venues.
 * 
 */
export const SUPPORTED_CRYPTO_VENUES = [
  'binance',
  'okx',
  'bybit',
  'bitget',
  'kraken',
  'htx',
  'cryptocom',
  'bitvavo',
  'upbit',
] as const;

export type CryptoVenue = (typeof SUPPORTED_CRYPTO_VENUES)[number];

/** Retained for MongoDB document validation backward-compatibility with pre-existing paper trades */
export const HISTORICAL_CRYPTO_VENUES = [
  ...SUPPORTED_CRYPTO_VENUES,
  'coinbase',
  'gate',
  'kucoin',
  'mexc',
  'bitfinex',
] as const;

export type HistoricalCryptoVenue = (typeof HISTORICAL_CRYPTO_VENUES)[number];

export interface CryptoVenueDefinition {
  id: CryptoVenue;
  name: string;
  shortName: string;
  preferredQuotes: readonly string[];
  defaultQuote: 'USD' | 'USDT' | 'EUR';
  /** Public CCXT Pro streams that can be opened directly by the web client without desktop/relay. */
  browserMarketData: boolean;
  /** Live execution is intentionally unavailable until a credential vault is implemented. */
  liveExecution: false;
}

export const CRYPTO_VENUES: Readonly<Record<CryptoVenue, CryptoVenueDefinition>> = {
  binance: {
    id: 'binance', name: 'Binance', shortName: 'BIN',
    preferredQuotes: ['USDT', 'FDUSD', 'USDC'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
  okx: {
    id: 'okx', name: 'OKX', shortName: 'OKX',
    preferredQuotes: ['USDT', 'USDC', 'USD'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
  bybit: {
    id: 'bybit', name: 'Bybit', shortName: 'BYB',
    preferredQuotes: ['USDT', 'USDC'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
  bitget: {
    id: 'bitget', name: 'Bitget', shortName: 'BTG',
    preferredQuotes: ['USDT', 'USDC'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
  kraken: {
    id: 'kraken', name: 'Kraken', shortName: 'KRK',
    preferredQuotes: ['USD', 'USDT', 'EUR', 'USDC'], defaultQuote: 'USD',
    browserMarketData: true, liveExecution: false,
  },
  htx: {
    id: 'htx', name: 'HTX', shortName: 'HTX',
    preferredQuotes: ['USDT', 'USDC'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
  cryptocom: {
    id: 'cryptocom', name: 'Crypto.com', shortName: 'CDC',
    preferredQuotes: ['USDT', 'USD', 'USDC'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
  bitvavo: {
    id: 'bitvavo', name: 'Bitvavo', shortName: 'BV',
    preferredQuotes: ['EUR', 'USDT'], defaultQuote: 'EUR',
    browserMarketData: true, liveExecution: false,
  },
  upbit: {
    id: 'upbit', name: 'Upbit', shortName: 'UPB',
    preferredQuotes: ['USDT', 'KRW', 'BTC'], defaultQuote: 'USDT',
    browserMarketData: true, liveExecution: false,
  },
};

export function isCryptoVenue(v: string): v is CryptoVenue {
  return (SUPPORTED_CRYPTO_VENUES as readonly string[]).includes(v);
}

export function isBrowserMarketDataRestricted(_venue?: CryptoVenue): boolean {
  void _venue;
  return false;
}

export function createCryptoVenueRecord<T>(factory: (venue: CryptoVenue) => T): Record<CryptoVenue, T> {
  return Object.fromEntries(
    SUPPORTED_CRYPTO_VENUES.map((venue) => [venue, factory(venue)]),
  ) as Record<CryptoVenue, T>;
}

/**
 * Normalized Trade execution print.
 * Represents a single executed trade on a venue.
 */
export interface Trade {
  id: string;
  venue: CryptoVenue;
  symbol: string;        // e.g. "BTC/USDT", "BTC/USD"
  base: string;          // e.g. "BTC"
  quote: string;         // e.g. "USDT", "USD"
  price: number;
  size: number;
  notional: number;      // price * size
  notionalCurrency: string; // e.g. "USDT", "USD", "BTC"
  side: 'buy' | 'sell' | 'unknown'; // Aggressive taker side
  timestamp: number;     // Epoch millisecond timestamp
}

/**
 * Normalized Ticker summary.
 */
export interface Ticker {
  venue: CryptoVenue;
  symbol: string;
  last: number;
  bid: number;
  ask: number;
  spread: number;
  high24h?: number;
  low24h?: number;
  volume24h?: number;
  timestamp: number;
}

export type OrderBookLevel = [price: number, size: number];

/**
 * Normalized Level 2 Order Book snapshot / delta.
 */
export interface OrderBook {
  venue: CryptoVenue;
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  timestamp: number;
}

/**
 * Standard OHLCV Candlestick bar.
 */
export interface Candle {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * Capabilities dynamically probed from the venue via `exchange.has`.
 */
export interface MarketCapabilities {
  trades: boolean;
  ticker: boolean;
  orderBook: boolean;
  candles: boolean;
  unwatchTrades: boolean;
  unwatchTicker: boolean;
  unwatchOrderBook: boolean;
  unwatchCandles: boolean;
}

/**
 * Comprehensive connection lifecycle & availability states.
 */
export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'waiting_for_data'
  | 'connected'
  | 'degraded'
  | 'reconnecting'
  | 'platform_restricted'
  | 'geo_blocked'
  | 'error';

export type VenueAvailability =
  | 'live'
  | 'connecting'
  | 'waiting_for_data'
  | 'aging'
  | 'stale'
  | 'unsupported_pair'
  | 'platform_restricted'
  | 'geo_blocked'
  | 'error';

export type Unsubscribe = () => void;

/**
 * Unified Market Adapter interface implemented by CcxtVenueRuntime.
 */
export interface CryptoMarketAdapter {
  subscribeTrades(venue: CryptoVenue, symbol: string, cb: (trade: Trade) => void): Unsubscribe;
  subscribeTicker(venue: CryptoVenue, symbol: string, cb: (ticker: Ticker) => void): Unsubscribe;
  subscribeOrderBook(venue: CryptoVenue, symbol: string, cb: (book: OrderBook) => void): Unsubscribe;
  subscribeCandles(
    venue: CryptoVenue,
    symbol: string,
    timeframe: string,
    cb: (candle: Candle) => void,
  ): Unsubscribe;
  getCapabilities(venue: CryptoVenue): MarketCapabilities;
  getConnectionState(venue: CryptoVenue): ConnectionState;
  onConnectionStateChange(venue: CryptoVenue, cb: (state: ConnectionState) => void): Unsubscribe;
  isPairSupported?(venue: CryptoVenue, symbol: string): boolean | null;
}
