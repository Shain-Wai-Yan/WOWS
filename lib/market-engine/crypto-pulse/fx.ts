import { getExchangeRate } from '../../paper-trading/fx';
import type { QuoteFxSnapshot } from './types';
import { state, DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber } from './state';

export const quoteFxCache = new Map<string, QuoteFxSnapshot>();
const CORE_STABLECOINS = ['USDT', 'USDC', 'FDUSD'] as const;
const API_STABLECOINS = new Set(['USDT', 'USDC', 'FDUSD', 'DAI', 'PYUSD']);
const API_FIAT_QUOTES = new Set(['EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'JPY']);
// USD is mathematically 1.0 (exact base reference)
quoteFxCache.set('USD', { rate: 1.0, updatedAt: Date.now(), source: 'base' });

export function updateQuoteFxRate(quote: string, rate: number, source: string): void {
  const q = quote.trim().toUpperCase();
  if (Number.isFinite(rate) && rate > 0) {
    quoteFxCache.set(q, {
      rate,
      updatedAt: Date.now(),
      source,
    });
  }
}

/**
 * Returns observed FX rate against USD.
 * Returns null if no fresh or stale market observation exists — NEVER falls back to 1.0.
 */
export function fxRateToUsd(quote: string): number | null {
  const q = quote.trim().toUpperCase();
  if (q === 'USD') return 1.0;
  const snapshot = quoteFxCache.get(q);
  if (!snapshot) return null;
  // Maximum observation TTL: 1 hour without update is considered expired
  if (Date.now() - snapshot.updatedAt > 3600_000) return null;
  return snapshot.rate;
}

/**
 * Queries WOWS FX engine (Finnhub/Yahoo) concurrently to update rates for fiat quotes.
 */
export async function refreshQuoteFxRates(
  quotes: string[] = ['EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'JPY']
): Promise<void> {
  const now = Date.now();
  await Promise.all(
    quotes.map(async (q) => {
      const cached = quoteFxCache.get(q);
      if (!cached || now - cached.updatedAt > 300_000) {
        try {
          const rate = await getExchangeRate(q, 'USD');
          if (Number.isFinite(rate) && rate > 0) {
            quoteFxCache.set(q, { rate, updatedAt: Date.now(), source: 'wows-fx' });
          }
        } catch {
          // Leave unrecorded if unavailable — missing != estimate
        }
      }
    })
  );
}

/**
 * Proactively warms stablecoin (USDT, USDC, FDUSD) and fiat (EUR, GBP, CAD, etc.)
 * FX rates against USD before exchange tickers are parsed.
 * Eliminates the cold-start race where USDT/USDC rates were unobserved on initial boot.
 */
export async function ensureQuoteFxReady(requestedQuote?: string): Promise<void> {
  const normalizedRequest = requestedQuote?.trim().toUpperCase();
  const stablecoinsToCheck = normalizedRequest && API_STABLECOINS.has(normalizedRequest)
    ? [normalizedRequest]
    : CORE_STABLECOINS;
  const needsStableWarm = stablecoinsToCheck.some((quote) => fxRateToUsd(quote) === null);
  const needsFiatWarm = normalizedRequest
    ? API_FIAT_QUOTES.has(normalizedRequest) && fxRateToUsd(normalizedRequest) === null
    : fxRateToUsd('EUR') === null;

  if (!needsStableWarm && !needsFiatWarm) return;
  if (state.quoteFxRefreshPromise) {
    await state.quoteFxRefreshPromise;
    // A concurrent pulse warm may intentionally have skipped fiat currencies.
    // Re-evaluate instead of incorrectly treating that narrower warm as full.
    return ensureQuoteFxReady(requestedQuote);
  }

  state.quoteFxRefreshPromise = warmQuoteFxRates(needsStableWarm);
  try {
    await state.quoteFxRefreshPromise;
  } finally {
    state.quoteFxRefreshPromise = null;
  }
}

/**
 * Minimal warm-up for the exchange pulse. Its contributing venues are quoted
 * in USD and stablecoins, so waiting for six unrelated fiat pairs here only
 * delays the first useful market snapshot. The general FX endpoint continues
 * to call ensureQuoteFxReady() when a fiat quote is actually requested.
 */
export async function ensureStablecoinFxReady(): Promise<void> {
  const needsStableWarm = CORE_STABLECOINS.some((quote) => fxRateToUsd(quote) === null);
  if (!needsStableWarm) return;
  if (state.quoteFxRefreshPromise) {
    await state.quoteFxRefreshPromise;
    return ensureStablecoinFxReady();
  }

  state.quoteFxRefreshPromise = warmStablecoinRates();
  try {
    await state.quoteFxRefreshPromise;
  } finally {
    state.quoteFxRefreshPromise = null;
  }
}

async function warmQuoteFxRates(needsStableWarm: boolean): Promise<void> {
  const warmTasks: Promise<void>[] = [];

  // 1. Fiat FX via internal WOWS FX engine
  warmTasks.push(refreshQuoteFxRates(['EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'JPY']));

  // 2. Stablecoin live market observation via Kraken spot mirror, with CoinGecko simple price fallback
  if (needsStableWarm) {
    warmTasks.push(warmStablecoinRates());
  }

  await Promise.all(warmTasks);
}

async function warmStablecoinRates(): Promise<void> {
  try {
    const krakenRes = await fetchJson('https://api.kraken.com/0/public/Ticker?pair=USDTUSD,USDCUSD,DAIUSD,EURUSD', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(3000),
    });
    if (isRecord(krakenRes) && isRecord(krakenRes.result)) {
      const res = krakenRes.result;
      if (isRecord(res.USDTZUSD) && Array.isArray(res.USDTZUSD.c)) {
        const p = finiteNumber(res.USDTZUSD.c[0]);
        if (p !== null && p > 0) updateQuoteFxRate('USDT', p, 'kraken-warm');
      }
      if (isRecord(res.USDCUSD) && Array.isArray(res.USDCUSD.c)) {
        const p = finiteNumber(res.USDCUSD.c[0]);
        if (p !== null && p > 0) updateQuoteFxRate('USDC', p, 'kraken-warm');
      }
      const daiTicker = isRecord(res.DAIUSD) ? res.DAIUSD : isRecord(res.DAIZUSD) ? res.DAIZUSD : null;
      if (daiTicker && Array.isArray(daiTicker.c)) {
        const p = finiteNumber(daiTicker.c[0]);
        if (p !== null && p > 0) updateQuoteFxRate('DAI', p, 'kraken-warm');
      }
      if (isRecord(res.ZEURZUSD) && Array.isArray(res.ZEURZUSD.c)) {
        const p = finiteNumber(res.ZEURZUSD.c[0]);
        if (p !== null && p > 0) updateQuoteFxRate('EUR', p, 'kraken-warm');
      }
    }
  } catch {
    // Fall back to CoinGecko simple price
  }

  if (Array.from(API_STABLECOINS).some((quote) => fxRateToUsd(quote) === null)) {
    try {
      const cgRes = await fetchJson(
        'https://api.coingecko.com/api/v3/simple/price?ids=tether,usd-coin,first-digital-usd,dai,paypal-usd&vs_currencies=usd',
        { headers: DEFAULT_HEADERS, signal: AbortSignal.timeout(3000) }
      );
      if (isRecord(cgRes)) {
        if (isRecord(cgRes.tether) && typeof cgRes.tether.usd === 'number' && cgRes.tether.usd > 0) {
          updateQuoteFxRate('USDT', cgRes.tether.usd, 'coingecko-warm');
        }
        if (isRecord(cgRes['usd-coin']) && typeof cgRes['usd-coin'].usd === 'number' && cgRes['usd-coin'].usd > 0) {
          updateQuoteFxRate('USDC', cgRes['usd-coin'].usd, 'coingecko-warm');
        }
        if (
          isRecord(cgRes['first-digital-usd']) &&
          typeof cgRes['first-digital-usd'].usd === 'number' &&
          cgRes['first-digital-usd'].usd > 0
        ) {
          updateQuoteFxRate('FDUSD', cgRes['first-digital-usd'].usd, 'coingecko-warm');
        }
        if (isRecord(cgRes.dai) && typeof cgRes.dai.usd === 'number' && cgRes.dai.usd > 0) {
          updateQuoteFxRate('DAI', cgRes.dai.usd, 'coingecko-warm');
        }
        if (isRecord(cgRes['paypal-usd']) && typeof cgRes['paypal-usd'].usd === 'number' && cgRes['paypal-usd'].usd > 0) {
          updateQuoteFxRate('PYUSD', cgRes['paypal-usd'].usd, 'coingecko-warm');
        }
      }
    } catch {
      // If public networks are down, rate remains null — NEVER invent 1.0
    }
  }
}
