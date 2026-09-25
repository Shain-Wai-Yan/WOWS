import { CANONICAL_ASSET_MAP } from './constants';
import type { PulseVenue } from './types';

/**
 * Known canonical assets (e.g. 'bitcoin', 'ethereum', 'solana') have clean slug identifiers.
 * Unknown or unverified tokens have venue-prefixed identifiers (e.g. 'binance:abcusdt', 'okx:abc-usdt').
 */
export function isVerifiedCanonical(canonicalId: string): boolean {
  return !canonicalId.includes(':');
}

/**
 * Resolves canonical asset identity before aggregation to prevent cross-exchange ticker collisions.
 * Known verified assets are mapped to a single canonical identifier (e.g. BTC -> 'bitcoin').
 * Unknown or unverified tokens are conservatively namespaced to their venue/symbol
 * (e.g. 'binance:abcusdt' vs 'okx:abc-usdt') to prevent accidental cross-exchange Frankenstein composites.
 */
export function resolveCanonicalAssetId(
  venue: PulseVenue,
  base: string,
  symbol: string
): string {
  const upper = base.trim().toUpperCase();
  if (CANONICAL_ASSET_MAP[upper]) {
    return CANONICAL_ASSET_MAP[upper];
  }
  return `${venue.toLowerCase()}:${symbol.toLowerCase()}`;
}
