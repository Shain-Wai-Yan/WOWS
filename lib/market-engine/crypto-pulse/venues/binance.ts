import type { VenueTickerItem } from '../types';
import {
  state,
  DEFAULT_HEADERS,
  fetchJson,
  isRecord,
  finiteNumber,
  markVenueRefreshFailure,
} from '../state';
import { resolveCanonicalAssetId } from '../canonical';
import { fxRateToUsd } from '../fx';

export async function fetchBinanceTickers(): Promise<VenueTickerItem[]> {
  const now = Date.now();
  const snapshot = state.venueSnapshots.Binance;
  snapshot.lastAttemptAt = now;

  try {
    const res = await fetchJson('https://data-api.binance.vision/api/v3/ticker/24hr', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(12000),
    });
    if (Array.isArray(res)) {
      const items: VenueTickerItem[] = [];
      for (const item of res) {
        if (!isRecord(item) || typeof item.symbol !== 'string') continue;
        const sym = item.symbol;
        const price = finiteNumber(item.lastPrice);
        const change = finiteNumber(item.priceChangePercent);
        const quoteVol = finiteNumber(item.quoteVolume);
        const baseVol = finiteNumber(item.volume);
        const high = finiteNumber(item.highPrice);
        const low = finiteNumber(item.lowPrice);
        const bid = finiteNumber(item.bidPrice);
        const ask = finiteNumber(item.askPrice);
        const closeTime = finiteNumber(item.closeTime);
        if (price === null || price <= 0 || change === null) continue;

        // Skip dead/delisted/halted markets where orderbook has no bids or asks,
        // or the 24hr window has not traded in over 48 hours.
        if (bid !== null && bid <= 0 && ask !== null && ask <= 0) continue;
        if (closeTime !== null && now - closeTime > 86400000 * 2) continue;

        let quote = '';
        if (sym.endsWith('USDT')) quote = 'USDT';
        else if (sym.endsWith('USDC')) quote = 'USDC';
        else if (sym.endsWith('FDUSD')) quote = 'FDUSD';
        if (!quote) continue;

        const base = sym.slice(0, -quote.length);
        if (!base || base.length > 12) continue;

        const baseUpper = base.toUpperCase();
        const canonicalId = resolveCanonicalAssetId('Binance', baseUpper, sym);
        const fx = fxRateToUsd(quote);
        const nativeQuoteVol = quoteVol !== null && quoteVol > 0 ? quoteVol : 0;
        const priceUsd = fx !== null ? price * fx : null;
        const quoteVolume24hUsd = fx !== null ? nativeQuoteVol * fx : null;

        items.push({
          venue: 'Binance',
          symbol: sym,
          base: baseUpper,
          canonicalId,
          assetClass: 'crypto',
          quote,
          price,
          priceUsd,
          change24h: change,
          high24h: high !== null && high >= price ? high : price,
          low24h: low !== null && low > 0 && low <= price ? low : price,
          quoteVolume24hNative: nativeQuoteVol,
          quoteVolume24hUsd,
          baseVolume24h: baseVol !== null && baseVol > 0 ? baseVol : 0,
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
      markVenueRefreshFailure(snapshot, now, 'Binance returned no valid ticker rows');
    }
  } catch (err) {
    const message = (err as Error).message;
    markVenueRefreshFailure(snapshot, now, message);
    console.warn('[CryptoMarketPulse] Binance fetch error, using SWR cache:', message);
  }
  // Terminal Invariant #2: Only fresh venue data contributes to active market composites
  return snapshot.status === 'fresh' ? snapshot.data : [];
}

export async function getBinanceLogoMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (state.binanceLogoMap.size > 0 && now < state.binanceLogoMapExpiry) {
    return state.binanceLogoMap;
  }
  try {
    const res = await fetch('https://www.binance.com/bapi/asset/v2/public/asset/asset/get-all-asset', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data)) {
        const nextMap = new Map<string, string>();
        for (const item of json.data) {
          if (item?.assetCode && item?.logoUrl) {
            nextMap.set(item.assetCode.toUpperCase(), item.logoUrl);
          }
        }
        if (nextMap.size > 0) {
          state.binanceLogoMap = nextMap;
          state.binanceLogoMapExpiry = now + 3600_000;
        }
      }
    }
  } catch {}
  return state.binanceLogoMap;
}
