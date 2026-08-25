'use server';

import type { SymbolQuote } from '../../lib/paper-trading/pricing.ts';
import { getAlpacaSnapshotsPure } from '../../lib/providers/alpaca.ts';

/**
 * Normalizes, deduplicates, and chunks requests to Alpaca's snapshot API.
 * Returns a map of prices and daily percent changes.
 *
 * This is the Next.js Server Action wrapper.
 */
export async function getAlpacaSnapshots(
  symbols: string[]
): Promise<Record<string, SymbolQuote>> {
  return getAlpacaSnapshotsPure(symbols);
}

