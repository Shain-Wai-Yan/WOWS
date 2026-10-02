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
import { LEGACY_COINS } from '../constants';

export async function fetchOkxTickers(): Promise<VenueTickerItem[]> {
  const now = Date.now();
  const snapshot = state.venueSnapshots.OKX;
  snapshot.lastAttemptAt = now;

  try {
    const res = await fetchJson('https://www.okx.com/api/v5/market/tickers?instType=SPOT', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (isRecord(res) && (res.code === undefined || res.code === '0') && Array.isArray(res.data)) {
      const items: VenueTickerItem[] = [];
      for (const item of res.data) {
        if (!isRecord(item) || typeof item.instId !== 'string' || !item.instId.includes('-')) continue;
        const [base, quote] = item.instId.split('-');
        if (quote !== 'USDT' && quote !== 'USDC') continue;
        const last = finiteNumber(item.last);
        const open24 = finiteNumber(item.open24h);
        const volCcy = finiteNumber(item.volCcy24h);
        const vol = finiteNumber(item.vol24h);
        const high = finiteNumber(item.high24h);
        const low = finiteNumber(item.low24h);
        const bid = finiteNumber(item.bidPx);
        const ask = finiteNumber(item.askPx);
        const ts = finiteNumber(item.ts);
        if (last === null || last <= 0) continue;

        // Skip dead/delisted/halted markets where orderbook has no bids or asks,
        // or the ticker has not traded in over 48 hours.
        if ((bid === null || bid <= 0) && (ask === null || ask <= 0)) continue;
        if (ts !== null && now - ts > 86400000 * 2) continue;

        const change = (open24 !== null && open24 > 0) ? ((last - open24) / open24) * 100 : null;
        if (change === null) continue;

        const baseUpper = base.toUpperCase();
        const canonicalId = resolveCanonicalAssetId('OKX', baseUpper, item.instId);
        const fx = fxRateToUsd(quote);
        const nativeQuoteVol = volCcy !== null && volCcy > 0 ? volCcy : 0;
        const priceUsd = fx !== null ? last * fx : null;
        const quoteVolume24hUsd = fx !== null ? nativeQuoteVol * fx : null;

        items.push({
          venue: 'OKX',
          symbol: item.instId,
          base: baseUpper,
          canonicalId,
          assetClass: 'crypto',
          quote,
          price: last,
          priceUsd,
          change24h: change,
          high24h: high !== null && high >= last ? high : last,
          low24h: low !== null && low > 0 && low <= last ? low : last,
          quoteVolume24hNative: nativeQuoteVol,
          quoteVolume24hUsd,
          baseVolume24h: vol !== null && vol > 0 ? vol : 0,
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
      markVenueRefreshFailure(snapshot, now, 'OKX returned no valid ticker rows');
    }
  } catch (err) {
    const message = (err as Error).message;
    markVenueRefreshFailure(snapshot, now, message);
    console.warn('[CryptoMarketPulse] OKX fetch error, using SWR cache:', message);
  }
  // Terminal Invariant #2: Only fresh venue data contributes to active market composites
  return snapshot.status === 'fresh' ? snapshot.data : [];
}

interface OkxInstrumentRaw {
  instId?: string;
  baseCcy?: string;
  quoteCcy?: string;
  state?: string;
  listTime?: string;
}

export async function getOkxNewListings(): Promise<Array<{ base: string; quote: string; listTime: number }>> {
  const now = Date.now();
  if (state.okxNewListingsCache.length > 0 && now < state.okxNewListingsExpiry) {
    return state.okxNewListingsCache;
  }
  try {
    const res = await fetch('https://www.okx.com/api/v5/public/instruments?instType=SPOT', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data)) {
        const rawList = json.data as OkxInstrumentRaw[];
        const parsed = rawList
          .filter((i) => Boolean(i.baseCcy && i.quoteCcy && (i.quoteCcy === 'USDT' || i.quoteCcy === 'USDC') && i.state === 'live'))
          .filter((i) => !i.baseCcy!.startsWith('X') || i.baseCcy === 'XRP' || i.baseCcy === 'XCN')
          .filter((i) => !LEGACY_COINS.has(i.baseCcy!.toUpperCase()))
          .map((i) => ({
            base: i.baseCcy!.toUpperCase(),
            quote: i.quoteCcy!.toUpperCase(),
            listTime: Number(i.listTime),
          }))
          .filter((i) => !isNaN(i.listTime) && i.listTime > 0)
          .sort((a, b) => b.listTime - a.listTime);

        const seen = new Set<string>();
        const deduped: Array<{ base: string; quote: string; listTime: number }> = [];
        for (const item of parsed) {
          if (!seen.has(item.base)) {
            seen.add(item.base);
            deduped.push(item);
          }
        }

        if (deduped.length > 0) {
          state.okxNewListingsCache = deduped;
          state.okxNewListingsExpiry = now + 1800_000;
        }
      }
    }
  } catch (err) {
    console.warn('[CryptoMarketPulse] OKX new listings fetch failed:', (err as Error).message);
  }
  return state.okxNewListingsCache;
}
