import { VenueTickerItem } from '../types';
import { state, DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber, markVenueRefreshFailure } from '../state';
import { resolveCanonicalAssetId } from '../canonical';
import { updateQuoteFxRate, fxRateToUsd } from '../fx';

export function parseKrakenPair(raw: string): { base: string; quote: string } | null {
  const s = raw;
  if (s.length === 8 && (s.startsWith('X') || s.startsWith('Z'))) {
    let b = s.slice(0, 4);
    let q = s.slice(4);
    if (b.startsWith('X') || b.startsWith('Z')) b = b.slice(1);
    if (q.startsWith('X') || q.startsWith('Z')) q = q.slice(1);
    if (b === 'XBT') b = 'BTC';
    if (b === 'XDG') b = 'DOGE';
    return { base: b.toUpperCase(), quote: q.toUpperCase() };
  }
  const quotes = ['USDT', 'USDC', 'USD', 'EUR', 'GBP', 'CAD', 'JPY', 'CHF', 'AUD', 'BTC', 'ETH'];
  for (const q of quotes) {
    if (s.endsWith(q)) {
      let b = s.slice(0, -q.length);
      if (b === 'XBT') b = 'BTC';
      if (b === 'XDG') b = 'DOGE';
      return { base: b.toUpperCase(), quote: q };
    }
  }
  return null;
}

export async function fetchKrakenTickers(): Promise<VenueTickerItem[]> {
  const now = Date.now();
  const snapshot = state.venueSnapshots.Kraken;
  snapshot.lastAttemptAt = now;

  try {
    const res = await fetchJson('https://api.kraken.com/0/public/Ticker', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (isRecord(res) && Array.isArray(res.error) && res.error.length === 0 && isRecord(res.result)) {
      const items: VenueTickerItem[] = [];
      for (const [key, val] of Object.entries(res.result)) {
        if (!isRecord(val)) continue;
        const parsed = parseKrakenPair(key);
        if (!parsed) continue;
        const { base, quote } = parsed;

        const c = Array.isArray(val.c) ? finiteNumber(val.c[0]) : null;

        // Record real observed spot FX rates against USD
        if (quote === 'USD' && c !== null && c > 0) {
          if (base === 'USDT' || base === 'USDC' || base === 'EUR' || base === 'GBP' || base === 'CAD' || base === 'CHF' || base === 'JPY') {
            updateQuoteFxRate(base, c, 'kraken-spot');
          }
        }

        // Retain authentic Kraken quote currency without forcing USD to USDT
        if (quote !== 'USDT' && quote !== 'USDC' && quote !== 'USD' && quote !== 'EUR') continue;

        const o = finiteNumber(val.o);
        const ask = Array.isArray(val.a) ? finiteNumber(val.a[0]) : null;
        const bid = Array.isArray(val.b) ? finiteNumber(val.b[0]) : null;
        if (c === null || c <= 0 || o === null || o <= 0) continue;

        // Skip dead/delisted/halted markets where orderbook has no bids or asks
        if ((bid === null || bid <= 0) && (ask === null || ask <= 0)) continue;

        const change = ((c - o) / o) * 100;
        const hArr = Array.isArray(val.h) ? val.h : [];
        const lArr = Array.isArray(val.l) ? val.l : [];
        const vArr = Array.isArray(val.v) ? val.v : [];
        const pArr = Array.isArray(val.p) ? val.p : [];

        const high = finiteNumber(hArr[1] ?? hArr[0]) ?? c;
        const low = finiteNumber(lArr[1] ?? lArr[0]) ?? c;
        const baseVol = finiteNumber(vArr[1] ?? vArr[0]) ?? 0;
        const vwap = finiteNumber(pArr[1] ?? pArr[0]) ?? c;
        const nativeQuoteVol = baseVol * vwap;

        const baseUpper = base.toUpperCase();
        const canonicalId = resolveCanonicalAssetId('Kraken', baseUpper, key);
        const fx = fxRateToUsd(quote);
        const priceUsd = fx !== null ? c * fx : null;
        const quoteVolume24hUsd = fx !== null ? nativeQuoteVol * fx : null;

        items.push({
          venue: 'Kraken',
          symbol: key,
          base: baseUpper,
          canonicalId,
          assetClass: 'crypto',
          quote, // Preserve genuine quote currency ('USD', 'USDT', etc.)
          price: c,
          priceUsd,
          change24h: change,
          high24h: Math.max(high, c),
          low24h: Math.min(low, c) > 0 ? Math.min(low, c) : c,
          quoteVolume24hNative: nativeQuoteVol,
          quoteVolume24hUsd,
          baseVolume24h: baseVol,
        });
      }
      if (items.length > 0) {
        snapshot.data = items;
        snapshot.fetchedAt = now;
        snapshot.status = 'fresh';
        snapshot.error = undefined;
      }
    }
    if (snapshot.fetchedAt !== now) {
      markVenueRefreshFailure(snapshot, now, 'Kraken returned no valid ticker rows');
    }
  } catch (err) {
    const message = (err as Error).message;
    markVenueRefreshFailure(snapshot, now, message);
    console.warn('[CryptoMarketPulse] Kraken fetch error, using SWR cache:', message);
  }
  // Terminal Invariant #2: Only fresh venue data contributes to active market composites
  return snapshot.status === 'fresh' ? snapshot.data : [];
}
