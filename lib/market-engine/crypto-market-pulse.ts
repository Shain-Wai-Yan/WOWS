/**
 * Crypto Market Pulse Engine
 *
 * Re-exports the modular engine architecture from `./crypto-pulse`:
 * - types: Data contracts, models, and snapshots
 * - constants: Tokens, tags, logos, and canonical IDs
 * - state: Global singleton engine state and cache lifecycle
 * - canonical: Cross-venue canonical asset ID resolution
 * - fx: Multi-venue spot FX rate normalization
 * - analytics: Formatters, turnover, and volatility calculations
 * - venues: Individual exchange adapters (Binance, OKX, Bybit, Bitget, Kraken)
 * - aggregators: Macro, sentiment, top coins, and multi-timeframe rolling windows
 * - aggregator: Composite assembly, rankings, movers, and SWR caching
 */

export * from './crypto-pulse';
