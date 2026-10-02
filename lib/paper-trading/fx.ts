import { getStockQuote } from '../actions/finnhub.actions.ts';
import { getLiveQuotes } from '../live-price-cache.ts';
import { mapWithConcurrency } from '../async/concurrency.ts';

export interface FxRateQuote {
  rate: number;
  source: 'identity' | 'live-tick' | 'quote-provider' | 'peg-fallback' | 'cross';
  isFallback: boolean;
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
        isFallback: false,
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
        isFallback: false,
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
    isFallback: true,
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
 * Returns the FX rate from one currency to another (e.g. 1 JPY = X USD).
 * Guarantees the direction: `1 FROM = X TO`.
 */
export async function getExchangeRateQuote(
  fromCurrency: string,
  toCurrency: string = 'USD',
): Promise<FxRateQuote> {
  const from = normalizeCurrency(fromCurrency);
  const to = normalizeCurrency(toCurrency);
  if (from === to) return { rate: 1.0, source: 'identity', isFallback: false };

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
        isFallback: stablecoinUsd.isFallback,
      };
    }

    const rateToUsd = async (currency: string): Promise<FxRateQuote> => {
      if (currency === 'USD') return { rate: 1.0, source: 'identity', isFallback: false };
      if (STABLECOIN_TO_USD.has(currency)) return getStablecoinUsdQuote(currency);
      return getExchangeRateQuote(currency, 'USD');
    };
    const [fromUsd, toUsd] = await Promise.all([rateToUsd(from), rateToUsd(to)]);
    // Component rates own their TTLs. In particular, do not extend a temporary
    // 1.0 outage fallback from 10 seconds to the normal 60-second market TTL.
    return {
      rate: fromUsd.rate / toUsd.rate,
      source: 'cross',
      isFallback: fromUsd.isFallback || toUsd.isFallback,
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
      isFallback: false,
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
        isFallback: false,
        expiresAt: Date.now() + FX_CACHE_TTL_MS,
      };
      fxCache.set(cacheKey, observed);
      return observed;
    }
  } catch (err) {
    console.error(`[FX] Error fetching rate for ${pair}:`, err);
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
