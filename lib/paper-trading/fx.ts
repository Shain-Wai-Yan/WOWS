import { getStockQuote } from '../actions/finnhub.actions.ts';
import { getLiveQuotes } from '../live-price-cache.ts';
import { mapWithConcurrency } from '../async/concurrency.ts';

export interface FxRateQuote {
  rate: number;
  source: 'identity' | 'live-tick' | 'quote-provider' | 'ecb-reference' | 'peg-fallback' | 'cross';
  quoteType: 'executable' | 'reference';
  isFallback: boolean;
  asOf: number;
  referenceDate?: string;
}

type CachedFxRate = FxRateQuote & { expiresAt: number };

const fxCache = new Map<string, CachedFxRate>();
const stablecoinInflight = new Map<string, Promise<FxRateQuote>>();
const FX_CACHE_TTL_MS = 60_000;
const STABLECOIN_FALLBACK_TTL_MS = 10_000;
const FX_FALLBACK_CONCURRENCY = 4;

/** Stablecoin quote currencies that need crypto-market pricing, not ISO FX pairs. */
const STABLECOIN_TO_USD = new Set([
  'USDT', 'USDC', 'BUSD', 'FDUSD', 'DAI', 'PYUSD', 'TUSD', 'USDE',
]);

function normalizeCurrency(value: string): string {
  const currency = String(value || '').trim().toUpperCase();
  if (STABLECOIN_TO_USD.has(currency)) return currency;
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error(`Invalid currency: ${value}`);
  return currency;
}

function validRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function fxCacheKey(from: string, to: string): string {
  return `${from}->${to}`;
}

/** Resolve one stablecoin in USD, retaining a short 1.0 safety fallback. */
async function fetchStablecoinUsdQuote(currency: string): Promise<FxRateQuote> {
  const cacheKey = fxCacheKey(currency, 'USD');
  const cached = fxCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const symbol = `${currency}-USD`;
  try {
    const live = await getLiveQuotes([symbol]);
    const liveRate = live[symbol]?.price;
    if (validRate(liveRate)) {
      const quote: CachedFxRate = {
        rate: liveRate,
        source: 'live-tick',
        quoteType: 'executable',
        isFallback: false,
        asOf: Date.now(),
        expiresAt: Date.now() + FX_CACHE_TTL_MS,
      };
      fxCache.set(cacheKey, quote);
      return quote;
    }
  } catch {
    // Continue to the direct quote provider.
  }

  let providerError: unknown;
  try {
    // getStockQuote routes crypto pairs through the native venue adapters
    // before its Yahoo fallback, so this remains a market-observed rate.
    const quote = await getStockQuote(symbol);
    if (validRate(quote?.price)) {
      const observed: CachedFxRate = {
        rate: quote.price,
        source: 'quote-provider',
        quoteType: 'executable',
        isFallback: false,
        asOf: Date.now(),
        expiresAt: Date.now() + FX_CACHE_TTL_MS,
      };
      fxCache.set(cacheKey, observed);
      return observed;
    }
  } catch (err) {
    providerError = err;
  }

  // FX availability must never block a paper trade. Cache failures only
  // briefly so a recovered provider or a genuine depeg is picked up quickly.
  const fallback: CachedFxRate = {
    rate: 1.0,
    source: 'peg-fallback',
    quoteType: 'reference',
    isFallback: true,
    asOf: Date.now(),
    expiresAt: Date.now() + STABLECOIN_FALLBACK_TTL_MS,
  };
  fxCache.set(cacheKey, fallback);
  console.warn(
    `[FX] No market observation for ${symbol}; using a 10-second peg fallback`,
    providerError instanceof Error ? providerError.message : '',
  );
  return fallback;
}

async function getStablecoinUsdQuote(currency: string): Promise<FxRateQuote> {
  const cacheKey = fxCacheKey(currency, 'USD');
  const cached = fxCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const pending = stablecoinInflight.get(currency);
  if (pending) return pending;

  const request = fetchStablecoinUsdQuote(currency).finally(() => {
    stablecoinInflight.delete(currency);
  });
  stablecoinInflight.set(currency, request);
  return request;
}

/**
 * Validates the observation date of an external reference rate.
 * Rejects missing, malformed, future, and excessively stale dates.
 * Enforces freshness before accepting a reference quote.
 */
export const MAX_REFERENCE_AGE_MS = 5 * 24 * 60 * 60 * 1000; // 5 days (covers weekends + multi-day bank holidays)
export const MAX_FUTURE_DRIFT_MS = 24 * 60 * 60 * 1000; // 1 day clock drift tolerance

export function validateObservationDate(
  dateStr: unknown,
  now: number = Date.now(),
): { valid: true; timestamp: number; date: string } | { valid: false; reason: string } {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return { valid: false, reason: 'Missing or malformed observation date format (expected YYYY-MM-DD)' };
  }
  const normalized = dateStr.trim();
  const [year, month, day] = normalized.split('-').map(Number);
  const dateObj = new Date(`${normalized}T16:00:00Z`);
  const timestamp = dateObj.getTime();
  if (
    !Number.isFinite(timestamp) ||
    dateObj.getUTCFullYear() !== year ||
    dateObj.getUTCMonth() + 1 !== month ||
    dateObj.getUTCDate() !== day
  ) {
    return { valid: false, reason: `Invalid calendar date: ${normalized}` };
  }
  if (timestamp > now + MAX_FUTURE_DRIFT_MS) {
    return { valid: false, reason: `Observation date ${normalized} is in the future` };
  }
  if (now - timestamp > MAX_REFERENCE_AGE_MS) {
    return { valid: false, reason: `Observation date ${normalized} is older than maximum permitted age (5 days)` };
  }
  return { valid: true, timestamp, date: normalized };
}

/**
 * Returns the FX rate from one currency to another (e.g. 1 JPY = X USD).
 * Guarantees the direction: `1 FROM = X TO`.
 */
export async function getExchangeRateQuote(
  fromCurrency: string,
  toCurrency: string = 'USD',
): Promise<FxRateQuote> {
  const from = normalizeCurrency(fromCurrency);
  const to = normalizeCurrency(toCurrency);
  if (from === to) return { rate: 1.0, source: 'identity', quoteType: 'executable', isFallback: false, asOf: Date.now() };

  const cacheKey = fxCacheKey(from, to);
  const cached = fxCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  if (STABLECOIN_TO_USD.has(from) || STABLECOIN_TO_USD.has(to)) {
    if (STABLECOIN_TO_USD.has(from) && to === 'USD') {
      return getStablecoinUsdQuote(from);
    }
    if (from === 'USD' && STABLECOIN_TO_USD.has(to)) {
      const stablecoinUsd = await getStablecoinUsdQuote(to);
      return {
        rate: 1 / stablecoinUsd.rate,
        source: stablecoinUsd.source,
        quoteType: stablecoinUsd.quoteType,
        isFallback: stablecoinUsd.isFallback,
        asOf: stablecoinUsd.asOf,
      };
    }

    const rateToUsd = async (currency: string): Promise<FxRateQuote> => {
      if (currency === 'USD') return { rate: 1.0, source: 'identity', quoteType: 'executable', isFallback: false, asOf: Date.now() };
      if (STABLECOIN_TO_USD.has(currency)) return getStablecoinUsdQuote(currency);
      return getExchangeRateQuote(currency, 'USD');
    };
    const [fromUsd, toUsd] = await Promise.all([rateToUsd(from), rateToUsd(to)]);
    // Component rates own their TTLs. In particular, do not extend a temporary
    // 1.0 outage fallback from 10 seconds to the normal 60-second market TTL.
    return {
      rate: fromUsd.rate / toUsd.rate,
      source: 'cross',
      quoteType: fromUsd.quoteType === 'reference' || toUsd.quoteType === 'reference' ? 'reference' : 'executable',
      isFallback: fromUsd.isFallback || toUsd.isFallback,
      asOf: Math.min(fromUsd.asOf, toUsd.asOf),
    };
  }

  const pair = `${from}${to}=X`; // e.g. JPYUSD=X

  // Check live tick cache first
  const live = await getLiveQuotes([pair]);
  const cachedRate = live[pair]?.price;
  if (validRate(cachedRate)) {
    const quote: CachedFxRate = {
      rate: cachedRate,
      source: 'live-tick',
      quoteType: 'executable',
      isFallback: false,
      asOf: Date.now(),
      expiresAt: Date.now() + FX_CACHE_TTL_MS,
    };
    fxCache.set(cacheKey, quote);
    return quote;
  }

  // Fallback to Yahoo
  try {
    const quote = await getStockQuote(pair);
    const price = quote?.price;
    if (validRate(price)) {
      const observed: CachedFxRate = {
        rate: price,
        source: 'quote-provider',
        quoteType: 'executable',
        isFallback: false,
        asOf: Date.now(),
        expiresAt: Date.now() + FX_CACHE_TTL_MS,
      };
      fxCache.set(cacheKey, observed);
      return observed;
    }
  } catch (err) {
    console.error(`[FX] Error fetching rate for ${pair}:`, err);
  }

  // Secondary fallback to official ECB reference rates (Frankfurter public API)
  // NOTE: ECB reference rates are published once per working day (usually around 16:00 CET).
  // They serve as macroeconomic valuation benchmarks, NOT live interbank executable quotes.
  try {
    const ecbRes = await fetch(
      `https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      {
        signal: AbortSignal.timeout(3500),
        headers: { Accept: 'application/json' },
      },
    );
    if (ecbRes.ok) {
      const data = (await ecbRes.json()) as { date?: string; rates?: Record<string, number> };
      const ecbRate = data?.rates?.[to];
      if (validRate(ecbRate)) {
        const dateValidation = validateObservationDate(data?.date);
        if (!dateValidation.valid) {
          console.warn(`[FX] Rejecting ECB reference rate for ${from}->${to}: ${dateValidation.reason}`);
          throw new Error(`InvalidReferenceDateError: ${dateValidation.reason}`);
        }

        const observed: CachedFxRate = {
          rate: ecbRate,
          source: 'ecb-reference',
          quoteType: 'reference',
          isFallback: true,
          asOf: dateValidation.timestamp,
          referenceDate: dateValidation.date,
          expiresAt: Date.now() + FX_CACHE_TTL_MS,
        };
        fxCache.set(cacheKey, observed);
        return observed;
      }
    }
  } catch {
    // Non-fatal, proceed to throw the definitive unavailable error below
  }

  throw new Error(`FxRateUnavailableError: Failed to obtain valid FX rate for ${from} -> ${to}`);
}

export async function getExchangeRate(fromCurrency: string, toCurrency: string = 'USD'): Promise<number> {
  return (await getExchangeRateQuote(fromCurrency, toCurrency)).rate;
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
  const live: Awaited<ReturnType<typeof getLiveQuotes>> = await getLiveQuotes(pairs).catch(() => ({}));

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
