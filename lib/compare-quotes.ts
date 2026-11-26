import 'server-only';
import { unstable_cache } from 'next/cache';
import { getStockQuote } from './actions/finnhub.actions.ts';

const pending = new Map<string, ReturnType<typeof getStockQuote>>();

function loadQuote(symbol: string) {
  const inFlight = pending.get(symbol);
  if (inFlight) return inFlight;

  const request = getStockQuote(symbol).finally(() => pending.delete(symbol));
  pending.set(symbol, request);
  return request;
}

class QuoteUnavailable extends Error {}

const readCachedQuote = unstable_cache(async (symbol: string) => {
  const quote = await loadQuote(symbol);
  // Keep failed lookups out of the shared cache so a later visit can recover.
  if (!quote) throw new QuoteUnavailable('Comparison quote unavailable');
  return quote;
}, ['public-comparison-quote-v1'], { revalidate: 60 });

export async function getComparisonQuote(symbol: string) {
  const normalized = symbol.trim().toUpperCase();
  try {
    return await readCachedQuote(normalized);
  } catch (error) {
    if (error instanceof QuoteUnavailable) return null;
    // A failed cache read should still let the page try its normal provider.
    return loadQuote(normalized).catch(() => null);
  }
}
