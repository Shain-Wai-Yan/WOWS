import { getStockQuote } from '../actions/finnhub.actions.ts';
import { getLiveQuotes } from '../live-price-cache.ts';
import { mapWithConcurrency } from '../async/concurrency.ts';

const fxCache = new Map<string, { rate: number; expiresAt: number }>();
const FX_CACHE_TTL_MS = 60_000;
const FX_FALLBACK_CONCURRENCY = 4;

function normalizeCurrency(value: string): string {
  const currency = String(value || '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error(`Invalid currency: ${value}`);
  return currency;
}

/**
 * Returns the FX rate from one currency to another (e.g. 1 JPY = X USD).
 * Guarantees the direction: `1 FROM = X TO`.
 */
export async function getExchangeRate(fromCurrency: string, toCurrency: string = 'USD'): Promise<number> {
  const from = normalizeCurrency(fromCurrency);
  const to = normalizeCurrency(toCurrency);
  if (from === to) return 1.0;

  const cacheKey = `${from}${to}`;
  const cached = fxCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.rate;

  const pair = `${from}${to}=X`; // e.g. JPYUSD=X

  // Check live tick cache first
  const live = await getLiveQuotes([pair]);
  const cachedRate = live[pair]?.price;
  if (typeof cachedRate === 'number' && Number.isFinite(cachedRate) && cachedRate > 0) {
    fxCache.set(cacheKey, { rate: cachedRate, expiresAt: Date.now() + FX_CACHE_TTL_MS });
    return cachedRate;
  }

  // Fallback to Yahoo
  try {
    const quote = await getStockQuote(pair);
    const price = quote?.price;
    if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
      fxCache.set(cacheKey, { rate: price, expiresAt: Date.now() + FX_CACHE_TTL_MS });
      return price;
    }
  } catch (err) {
    console.error(`[FX] Error fetching rate for ${pair}:`, err);
  }

  throw new Error(`FxRateUnavailableError: Failed to obtain valid FX rate for ${from} -> ${to}`);
}

/**
 * Helper to get rates for multiple currencies simultaneously against a base currency.
 * Deduplicates currencies and returns a Map of `currency -> rate`.
 */
export async function getExchangeRates(
  currencies: string[],
  baseCurrency: string = 'USD'
): Promise<Record<string, number>> {
  const base = normalizeCurrency(baseCurrency);
  const unique = Array.from(new Set(currencies.map(normalizeCurrency)));
  const rates: Record<string, number> = {};
  
  // Fast path for base currency
  if (unique.includes(base)) {
    rates[base] = 1.0;
  }

  const foreignCurrencies = unique.filter(c => c !== base);
  if (foreignCurrencies.length === 0) return rates;

  const pairs = foreignCurrencies.map(c => `${c}${base}=X`);
  
  // Try bulk live cache
  const live = await getLiveQuotes(pairs);

  const missingCurrencies: string[] = [];

  for (const c of foreignCurrencies) {
    const pair = `${c}${base}=X`;
    const livePrice = live[pair]?.price;
    if (typeof livePrice === 'number' && livePrice > 0) {
      rates[c] = livePrice;
    } else {
      missingCurrencies.push(c);
    }
  }

  // Fetch missing individually from Yahoo
  if (missingCurrencies.length > 0) {
    await mapWithConcurrency(
      missingCurrencies,
      FX_FALLBACK_CONCURRENCY,
      async (c) => {
        try {
          const rate = await getExchangeRate(c, base);
          rates[c] = rate;
        } catch {
          // Leave undefined if missing, let the engine handle the failure
        }
      },
    );
  }

  return rates;
}

/**
 * Converts a native amount to USD using the provided rate.
 */
export function toUsd(nativeAmount: number, fxRate: number): number {
  if (!Number.isFinite(nativeAmount) || !Number.isFinite(fxRate) || fxRate <= 0) {
    throw new Error('Invalid FX conversion');
  }
  return nativeAmount * fxRate;
}
