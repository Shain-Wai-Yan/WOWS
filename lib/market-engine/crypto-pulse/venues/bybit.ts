import type { MarketAssetClass, VenueTickerItem } from '../types';
import { state, DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber, markVenueRefreshFailure } from '../state';
import { resolveCanonicalAssetId } from '../canonical';
import { fxRateToUsd } from '../fx';

/**
 * Classifies a Bybit instrument according to official V5 exchange product metadata.
 * Distinguishes genuine spot crypto from Bybit tokenized stocks (xstocks/TradFi) and RWA products.
 */
export function classifyBybitInstrument(item: {
  symbol?: string;
  symbolType?: string;
  baseCoin?: string;
  quoteCoin?: string;
  status?: string;
}): MarketAssetClass {
  const symbolType = String(item.symbolType ?? '').toLowerCase();
  const sym = String(item.symbol ?? '').toUpperCase();
  const base = String(item.baseCoin ?? '').toUpperCase();

  if (symbolType === 'xstocks' || symbolType === 'mstocks' || symbolType === 'stock') {
    return 'tokenized_equity';
  }
  if (symbolType === 'etf') return 'tokenized_etf';
  if (symbolType === 'commodity') {
    return 'rwa';
  }
  if (symbolType === 'forex') {
    return 'unknown';
  }

  // TradFi / Tokenized Equity fail-safe: e.g. TSLAX, NVDAX, AAPLX, SPYX, QQQX
  if (sym.endsWith('XUSDT') || sym.endsWith('XUSDC')) {
    const nonXBase = base.endsWith('X') ? base.slice(0, -1) : base;
    if (['TSLA', 'NVDA', 'AAPL', 'MSFT', 'AMZN', 'GOOGL', 'META', 'SPY', 'QQQ', 'COIN'].includes(nonXBase)) {
      return 'tokenized_equity';
    }
  }

  // Bybit's documented ordinary spot region is `adventure`. `spot` and
  // `crypto` are retained for backwards-compatible fixtures/older payloads.
  if (symbolType === 'adventure' || symbolType === 'spot' || symbolType === 'crypto' || !symbolType) {
    return 'crypto';
  }
  return 'unknown';
}

/**
 * Fetches Bybit v5 SPOT instruments metadata and extracts the set of genuine crypto symbols.
 * Caches for 1 hour to avoid redundant exchange round-trips.
 */
export async function getBybitCryptoSymbols(): Promise<Set<string>> {
  const now = Date.now();
  if (state.bybitCryptoSymbols && state.bybitCryptoSymbols.size > 0 && now < (state.bybitCryptoSymbolsExpiry ?? 0)) {
    return state.bybitCryptoSymbols;
  }

  try {
    const res = await fetchJson('https://api.bybit.com/v5/market/instruments-info?category=spot', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (!isRecord(res) || finiteNumber(res.retCode) !== 0) {
      throw new Error('Bybit instruments request was rejected');
    }
    if (isRecord(res.result) && res.result.category === 'spot' && Array.isArray(res.result.list)) {
      const cryptoSymbols = new Set<string>();
      for (const item of res.result.list) {
        if (!isRecord(item) || typeof item.symbol !== 'string') continue;
        const status = String(item.status ?? '');
        if (status !== 'Trading') continue;

        const assetClass = classifyBybitInstrument(item as {
          symbol?: string;
          symbolType?: string;
          baseCoin?: string;
          quoteCoin?: string;
          status?: string;
        });
        if (assetClass === 'crypto') {
          cryptoSymbols.add(item.symbol);
        }
      }
      if (cryptoSymbols.size > 0) {
        state.bybitCryptoSymbols = cryptoSymbols;
        state.bybitCryptoSymbolsExpiry = now + 3_600_000; // 1-hour cache
        return cryptoSymbols;
      }
    }
  } catch (err) {
    console.warn('[CryptoMarketPulse] Bybit instruments metadata fetch error, using cached symbols:', (err as Error).message);
  }

  if (state.bybitCryptoSymbols && state.bybitCryptoSymbols.size > 0) {
    return state.bybitCryptoSymbols;
  }

  return new Set<string>();
}

export function setBybitCryptoSymbolsForTesting(symbols: Set<string> | null): void {
  if (symbols === null) {
    state.bybitCryptoSymbols = new Set();
    state.bybitCryptoSymbolsExpiry = 0;
  } else {
    state.bybitCryptoSymbols = symbols;
    state.bybitCryptoSymbolsExpiry = Date.now() + 3_600_000;
  }
}

/**
 * Fetches Bybit v5 SPOT tickers.
 * Decoupled with its own SWR cache and error boundary: failures or geo-blocks
 * never disrupt the other venues and never switch to a third-party source.
 */
export async function fetchBybitTickers(): Promise<VenueTickerItem[]> {
  const now = Date.now();
  const snapshot = state.venueSnapshots.Bybit;
  snapshot.lastAttemptAt = now;

  try {
    const [cryptoSymbols, res] = await Promise.all([
      getBybitCryptoSymbols(),
      fetchJson('https://api.bybit.com/v5/market/tickers?category=spot', {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    // Instrument metadata is the authoritative asset-class allowlist. Failing
    // closed prevents new tokenized securities from leaking into crypto pulse.
    if (cryptoSymbols.size === 0) {
      throw new Error('Bybit crypto instrument metadata is unavailable');
    }
    if (!isRecord(res) || finiteNumber(res.retCode) !== 0) {
      throw new Error('Bybit ticker request was rejected');
    }
    if (isRecord(res.result) && res.result.category === 'spot' && Array.isArray(res.result.list)) {
      const items: VenueTickerItem[] = [];
      for (const item of res.result.list) {
        if (!isRecord(item) || typeof item.symbol !== 'string') continue;
        const sym = item.symbol;

        // Exclude Bybit tokenized stocks (xstocks/TradFi) and non-crypto instruments via instruments metadata
        if (!cryptoSymbols.has(sym)) continue;

        let quote = '';
        if (sym.endsWith('USDT')) quote = 'USDT';
        else if (sym.endsWith('USDC')) quote = 'USDC';
        else if (sym.endsWith('EUR')) quote = 'EUR';
        else if (sym.endsWith('USD')) quote = 'USD';
        if (!quote) continue;

        const base = sym.slice(0, -quote.length);
        if (!base || base.length > 12) continue;

        const baseUpper = base.toUpperCase();

        const last = finiteNumber(item.lastPrice);
        const pcnt = finiteNumber(item.price24hPcnt);
        const bid = finiteNumber(item.bid1Price ?? item.bidPrice);
        const ask = finiteNumber(item.ask1Price ?? item.askPrice);
        if (last === null || last <= 0 || pcnt === null) continue;

        // Skip dead/delisted/halted markets where orderbook has no bids or asks
        if ((bid === null || bid <= 0) && (ask === null || ask <= 0)) continue;

        // Bybit price24hPcnt is a decimal ratio (e.g. 0.0214 for +2.14%)
        const change = pcnt * 100;
        const high = finiteNumber(item.highPrice24h);
        const low = finiteNumber(item.lowPrice24h);
        const quoteVol = finiteNumber(item.turnover24h);
        const baseVol = finiteNumber(item.volume24h);

        const canonicalId = resolveCanonicalAssetId('Bybit', baseUpper, sym);
        const fx = fxRateToUsd(quote);
        const nativeQuoteVol = quoteVol !== null && quoteVol > 0 ? quoteVol : 0;
        const priceUsd = fx !== null ? last * fx : null;
        const quoteVolume24hUsd = fx !== null ? nativeQuoteVol * fx : null;

        items.push({
          venue: 'Bybit',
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
      markVenueRefreshFailure(snapshot, now, 'Bybit returned no valid ticker rows');
    }
  } catch (err) {
    const message = (err as Error).message;
    markVenueRefreshFailure(snapshot, now, message);
    console.warn('[CryptoMarketPulse] Bybit fetch error, using exchange SWR cache:', message);
  }

  // Terminal Invariant #2: Only fresh venue data contributes to active market composites
  return snapshot.status === 'fresh' ? snapshot.data : [];
}
