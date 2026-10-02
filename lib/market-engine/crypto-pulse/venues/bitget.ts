import { MarketAssetClass, VenueTickerItem } from '../types';
import { state, DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber, markVenueRefreshFailure } from '../state';
import { resolveCanonicalAssetId } from '../canonical';
import { fxRateToUsd } from '../fx';

/**
 * Classifies a Bitget instrument according to official exchange product metadata.
 * Distinguishes genuine spot crypto from Bitget Reality (rToken) tokenized stocks/ETFs and RWA products.
 */
export function classifyBitgetInstrument(item: {
  symbol?: string;
  symbolType?: string;
  isReality?: string;
  isRwa?: string;
  baseCoin?: string;
}): MarketAssetClass {
  const isReality = String(item.isReality ?? '').toLowerCase() === 'yes';
  const isRwa = String(item.isRwa ?? '').toUpperCase() === 'YES';
  const symbolType = String(item.symbolType ?? '').toLowerCase();

  if (isRwa) return 'rwa';
  if (isReality || symbolType === 'stock') {
    const sym = String(item.symbol ?? item.baseCoin ?? '').toUpperCase();
    if (
      sym.includes('SPY') ||
      sym.includes('QQQ') ||
      sym.includes('IWM') ||
      sym.includes('SOXX') ||
      sym.includes('TLT') ||
      sym.includes('HYG') ||
      sym.includes('LQD') ||
      sym.includes('WBD')
    ) {
      return 'tokenized_etf';
    }
    return 'tokenized_equity';
  }
  if (symbolType === 'crypto' || symbolType === 'metal' || !symbolType) {
    return 'crypto';
  }
  return 'unknown';
}

/**
 * Fetches Bitget v3 SPOT instruments metadata and extracts the set of genuine crypto symbols.
 * Caches for 1 hour to avoid redundant exchange round-trips.
 */
export async function getBitgetCryptoSymbols(): Promise<Set<string>> {
  const now = Date.now();
  if (state.bitgetCryptoSymbols && state.bitgetCryptoSymbols.size > 0 && now < state.bitgetCryptoSymbolsExpiry) {
    return state.bitgetCryptoSymbols;
  }

  try {
    const res = await fetchJson('https://api.bitget.com/api/v3/market/instruments?category=SPOT', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (isRecord(res) && Array.isArray(res.data)) {
      const cryptoSymbols = new Set<string>();
      for (const item of res.data) {
        if (!isRecord(item) || typeof item.symbol !== 'string') continue;
        const status = String(item.status ?? '').toLowerCase();
        if (status !== 'online') continue;

        const assetClass = classifyBitgetInstrument(item as {
          symbol?: string;
          symbolType?: string;
          isReality?: string;
          isRwa?: string;
          baseCoin?: string;
        });
        if (assetClass === 'crypto') {
          cryptoSymbols.add(item.symbol);
        }
      }
      if (cryptoSymbols.size > 0) {
        state.bitgetCryptoSymbols = cryptoSymbols;
        state.bitgetCryptoSymbolsExpiry = now + 3_600_000; // 1-hour cache
        return cryptoSymbols;
      }
    }
  } catch (err) {
    console.warn('[CryptoMarketPulse] Bitget instruments metadata fetch error, using cached symbols:', (err as Error).message);
  }

  if (state.bitgetCryptoSymbols && state.bitgetCryptoSymbols.size > 0) {
    return state.bitgetCryptoSymbols;
  }

  return new Set<string>();
}

export function setBitgetCryptoSymbolsForTesting(symbols: Set<string> | null): void {
  if (symbols === null) {
    state.bitgetCryptoSymbols = new Set();
    state.bitgetCryptoSymbolsExpiry = 0;
  } else {
    state.bitgetCryptoSymbols = symbols;
    state.bitgetCryptoSymbolsExpiry = Date.now() + 3_600_000;
  }
}

export async function fetchBitgetTickers(): Promise<VenueTickerItem[]> {
  const now = Date.now();
  const snapshot = state.venueSnapshots.Bitget;
  snapshot.lastAttemptAt = now;

  try {
    const [cryptoSymbols, res] = await Promise.all([
      getBitgetCryptoSymbols(),
      fetchJson('https://api.bitget.com/api/v2/spot/market/tickers', {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(8000),
      }),
    ]);
    if (isRecord(res) && Array.isArray(res.data)) {
      const items: VenueTickerItem[] = [];
      for (const item of res.data) {
        if (!isRecord(item) || typeof item.symbol !== 'string') continue;
        const sym = item.symbol;

        // Exclude Bitget Reality tokens (rTokens), tokenized equities/ETFs, and non-crypto instruments via official instruments metadata
        if (cryptoSymbols.size > 0 && !cryptoSymbols.has(sym)) {
          continue;
        }

        let quote = '';
        if (sym.endsWith('USDT')) quote = 'USDT';
        else if (sym.endsWith('USDC')) quote = 'USDC';
        if (!quote) continue;

        const base = sym.slice(0, -quote.length);
        if (!base || base.length > 12) continue;

        const baseUpper = base.toUpperCase();

        // Fail-safe if instruments metadata was completely unreachable on cold boot:
        // Exclude known reality stock prefix patterns without ever blocking legitimate crypto like RENDER, RAY, RUNE
        if (cryptoSymbols.size === 0 && sym.startsWith('R') && !['RENDER', 'RAY', 'RUNE', 'RON', 'ROSE', 'RLC', 'RSR', 'REZ', 'RARE', 'RLUSD', 'RATS', 'RIF', 'RIVER'].includes(baseUpper)) {
          continue;
        }

        const last = finiteNumber(item.lastPr);
        const ch = finiteNumber(item.change24h);
        const bid = finiteNumber(item.bidPr);
        const ask = finiteNumber(item.askPr);
        const ts = finiteNumber(item.ts);
        if (last === null || last <= 0 || ch === null) continue;

        // Skip dead/delisted/halted markets where orderbook has no bids or asks,
        // or the ticker has not traded in over 48 hours.
        if ((bid === null || bid <= 0) && (ask === null || ask <= 0)) continue;
        if (ts !== null && now - ts > 86400000 * 2) continue;

        // Bitget change24h is a decimal ratio (e.g. -0.0214 for -2.14%)
        const change = ch * 100;
        const high = finiteNumber(item.high24h);
        const low = finiteNumber(item.low24h);
        const quoteVol = finiteNumber(item.usdtVolume ?? item.quoteVolume);
        const baseVol = finiteNumber(item.baseVolume);

        const canonicalId = resolveCanonicalAssetId('Bitget', baseUpper, sym);
        const fx = fxRateToUsd(quote);
        const nativeQuoteVol = quoteVol !== null && quoteVol > 0 ? quoteVol : 0;
        const priceUsd = fx !== null ? last * fx : null;
        const quoteVolume24hUsd = fx !== null ? nativeQuoteVol * fx : null;

        items.push({
          venue: 'Bitget',
          symbol: sym,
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
      markVenueRefreshFailure(snapshot, now, 'Bitget returned no valid ticker rows');
    }
  } catch (err) {
    const message = (err as Error).message;
    markVenueRefreshFailure(snapshot, now, message);
    console.warn('[CryptoMarketPulse] Bitget fetch error, using SWR cache:', message);
  }
  // Terminal Invariant #2: Only fresh venue data contributes to active market composites
  return snapshot.status === 'fresh' ? snapshot.data : [];
}
