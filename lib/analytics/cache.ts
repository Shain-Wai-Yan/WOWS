import type { OHLCV } from './types.ts';
import { normalizeBars } from './normalize.ts';

const HISTORY_TTL_MS = 5 * 60 * 1000;
const HISTORY_CACHE_MAX_ENTRIES = 100;

// Session-level LRU cache plus in-flight de-duplication. The previous exact
// `toSec` key changed on every 30-second portfolio refresh, so it never hit.
const historyCache = new Map<string, { expiresAt: number; bars: OHLCV[] }>();
interface InFlightEntry {
  promise: Promise<OHLCV[]>;
  controller: AbortController;
  activeConsumers: number;
}

const inFlight = new Map<string, InFlightEntry>();

function bucketSeconds(resolution: string): number {
  return /D|W|M/i.test(resolution) ? 300 : 60;
}

export function normalizeHistoryWindow(
  resolution: string,
  fromSec: number,
  toSec: number,
): { fromSec: number; toSec: number } {
  const bucket = bucketSeconds(resolution);
  const normalizedTo = Math.floor(toSec / bucket) * bucket;
  return {
    fromSec: normalizedTo - Math.max(0, toSec - fromSec),
    toSec: normalizedTo,
  };
}

function touch(key: string, value: { expiresAt: number; bars: OHLCV[] }): void {
  historyCache.delete(key);
  historyCache.set(key, value);
  while (historyCache.size > HISTORY_CACHE_MAX_ENTRIES) {
    const oldest = historyCache.keys().next().value as string | undefined;
    if (!oldest) break;
    historyCache.delete(oldest);
  }
}

/**
 * Fetch and normalize historical bars, leveraging a session-based cache.
 * Key format: {symbol}:{resolution}:{fromSec}:{toSec}
 */
export async function fetchBarsCached(
  symbol: string,
  resolution: string,
  fromSec: number,
  toSec: number,
  signal?: AbortSignal,
): Promise<OHLCV[]> {
  if (signal?.aborted) return [];

  const window = normalizeHistoryWindow(resolution, fromSec, toSec);
  const cacheKey = `${symbol.toUpperCase()}:${resolution}:${window.fromSec}:${window.toSec}`;
  const cached = historyCache.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    touch(cacheKey, cached);
    return cached.bars;
  }
  if (cached) historyCache.delete(cacheKey);

  let entry = inFlight.get(cacheKey);
  if (entry?.controller.signal.aborted) {
    inFlight.delete(cacheKey);
    entry = undefined;
  }
  if (!entry) {
    const controller = new AbortController();
    const promise = (async () => {
      try {
        const query = new URLSearchParams({
          symbol,
          resolution,
          from: String(window.fromSec),
          to: String(window.toSec),
        });
        const res = await fetch(`/api/tradingview/history?${query}`, { signal: controller.signal });
        if (!res.ok) return [];

        const normalized = normalizeBars(await res.json());
        if (normalized.length > 0) {
          touch(cacheKey, { expiresAt: Date.now() + HISTORY_TTL_MS, bars: normalized });
        }
        return normalized;
      } catch (err: unknown) {
        const isAbort = (err as { name?: string })?.name === 'AbortError' || controller.signal.aborted;
        if (!isAbort) {
          console.warn(`Error fetching bars for ${symbol}`, err);
        }
        return [];
      } finally {
        if (inFlight.get(cacheKey)?.controller === controller) {
          inFlight.delete(cacheKey);
        }
      }
    })();

    entry = { promise, controller, activeConsumers: 0 };
    inFlight.set(cacheKey, entry);
  }

  entry.activeConsumers += 1;

  if (!signal) {
    return entry.promise;
  }

  const currentEntry = entry;
  return new Promise<OHLCV[]>((resolve) => {
    let settled = false;
    const cleanup = () => {
      if (!settled) {
        settled = true;
        signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      cleanup();
      currentEntry.activeConsumers -= 1;
      if (currentEntry.activeConsumers <= 0) {
        currentEntry.controller.abort();
        if (inFlight.get(cacheKey) === currentEntry) {
          inFlight.delete(cacheKey);
        }
      }
      resolve([]);
    };

    signal.addEventListener('abort', onAbort, { once: true });
    currentEntry.promise.then(
      (res) => {
        cleanup();
        resolve(res);
      },
      () => {
        cleanup();
        resolve([]);
      },
    );
  });
}
