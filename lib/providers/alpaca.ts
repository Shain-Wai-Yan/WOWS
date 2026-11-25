import type { SymbolQuote } from '../paper-trading/pricing.ts';
import { recordProviderRequest } from '../observability/store.ts';

const ALPACA_BASE_URL = 'https://data.alpaca.markets/v2';
const API_KEY = process.env.ALPACA_API_KEY ?? '';
const API_SECRET = process.env.ALPACA_API_SECRET ?? '';

const CHUNK_SIZE = 100;

interface AlpacaSnapshot {
  latestTrade?: {
    p: number; // price
    t: string; // timestamp
  };
  prevDailyBar?: {
    c: number; // close
  };
  dailyBar?: {
    v: number; // current session cumulative volume
    l?: number;
    h?: number;
  };
}

interface AlpacaSnapshotsResponse {
  [symbol: string]: AlpacaSnapshot;
}

/**
 * Normalizes, deduplicates, and chunks requests to Alpaca's snapshot API.
 * Returns a map of prices and daily percent changes.
 *
 * This is the pure Node.js (non-Server Action) version of the Alpaca client,
 * safe to import from the persistent background worker.
 */
export async function getAlpacaSnapshotsPure(
  symbols: string[]
): Promise<Record<string, SymbolQuote>> {
  if (!API_KEY || !API_SECRET) {
    console.error('Alpaca API keys are not configured');
    return {};
  }

  // Normalize and deduplicate
  const uniqueSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );

  if (uniqueSymbols.length === 0) return {};

  const headers = {
    'APCA-API-KEY-ID': API_KEY,
    'APCA-API-SECRET-KEY': API_SECRET,
    Accept: 'application/json',
  };

  const results: Record<string, SymbolQuote> = {};

  const fetchChunk = async (chunk: string[]): Promise<void> => {
    const url = `${ALPACA_BASE_URL}/stocks/snapshots?symbols=${encodeURIComponent(
      chunk.join(',')
    )}`;

    try {
      const res = await fetch(url, { 
        headers, 
        cache: 'no-store',
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) {
        void recordProviderRequest({ provider: 'alpaca', outcome: res.status === 429 ? 'rate_limited' : 'failure' });
        // Alpaca rejects the entire batch when one symbol is unsupported.
        // Split a bad batch so valid US stocks still get snapshots; a rejected
        // single symbol is simply left for the caller's Yahoo fallback.
        if (res.status === 400) {
          if (chunk.length > 1) {
            const midpoint = Math.ceil(chunk.length / 2);
            await fetchChunk(chunk.slice(0, midpoint));
            await fetchChunk(chunk.slice(midpoint));
          }
          return;
        }
        console.error(`[Alpaca] Failed to fetch snapshots: ${res.status}`);
        return;
      }

      void recordProviderRequest({ provider: 'alpaca', outcome: 'success' });

      const data: AlpacaSnapshotsResponse = await res.json();
      
      for (const symbol of chunk) {
        const snapshot = data[symbol];
        if (!snapshot) continue;

        const latestPrice = snapshot.latestTrade?.p;
        const prevClose = snapshot.prevDailyBar?.c;

        if (typeof latestPrice === 'number' && latestPrice > 0) {
          let changePercent = 0;
          if (typeof prevClose === 'number' && prevClose > 0) {
            changePercent = ((latestPrice - prevClose) / prevClose) * 100;
          }

          results[symbol] = {
            price: latestPrice,
            change: typeof prevClose === 'number' && prevClose > 0
              ? latestPrice - prevClose
              : undefined,
            changePercent,
            volume: typeof snapshot.dailyBar?.v === 'number'
              ? snapshot.dailyBar.v
              : undefined,
            dayLow: snapshot.dailyBar?.l,
            dayHigh: snapshot.dailyBar?.h,
            currency: 'USD',
            timestamp: snapshot.latestTrade?.t ? new Date(snapshot.latestTrade.t).getTime() : undefined,
          };
        }
      }
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      void recordProviderRequest({ provider: 'alpaca', outcome: timedOut ? 'timeout' : 'failure' });
      // A timeout is an expected failover condition: pricing continues through
      // the next provider. Logging the raw DOMException with console.error
      // makes Next dev display a red runtime overlay for a recovered request.
      if (!timedOut) console.error('[Alpaca] Error fetching snapshot chunk', err);
    }
  };

  // Chunk requests to avoid URL length limits / undocumented symbol caps.
  for (let i = 0; i < uniqueSymbols.length; i += CHUNK_SIZE) {
    await fetchChunk(uniqueSymbols.slice(i, i + CHUNK_SIZE));
  }

  return results;
}
