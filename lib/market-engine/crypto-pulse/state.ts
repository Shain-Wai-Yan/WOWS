import type { GlobalPulseState, VenueSnapshotState } from './types';

/**
 * Global crypto pulse engine state version.
 * IMPORTANT: Whenever modifying the shape of GlobalPulseState or any nested structures,
 * increment ENGINE_VERSION so that hot module reload (HMR) in development and cross-version
 * state in globalThis resets properly instead of retaining incompatible object shapes.
 */
export const ENGINE_VERSION = 12;

export function createEmptyVenueSnapshot(): VenueSnapshotState {
  return {
    data: [],
    fetchedAt: null,
    lastAttemptAt: 0,
    status: 'unavailable',
  };
}

const g = globalThis as unknown as { __cryptoPulseState?: GlobalPulseState };

if (!g.__cryptoPulseState || g.__cryptoPulseState.version !== ENGINE_VERSION) {
  g.__cryptoPulseState = {
    version: ENGINE_VERSION,
    cachedPulseData: null,
    cacheExpiresAt: 0,
    pulseRefreshPromise: null,
    quoteFxRefreshPromise: null,
    venueSnapshots: {
      Binance: createEmptyVenueSnapshot(),
      OKX: createEmptyVenueSnapshot(),
      Bitget: createEmptyVenueSnapshot(),
      Kraken: createEmptyVenueSnapshot(),
      Bybit: createEmptyVenueSnapshot(),
    },
    binanceLogoMap: new Map(),
    binanceLogoMapExpiry: 0,
    bitgetCryptoSymbols: new Set(),
    bitgetCryptoSymbolsExpiry: 0,
    bybitCryptoSymbols: new Set(),
    bybitCryptoSymbolsExpiry: 0,
    okxNewListingsCache: [],
    okxNewListingsExpiry: 0,
    topCoinsSnapshotCache: new Map(),
    topCoinsSnapshotExpiry: 0,
    macroCache: null,
    compositesByBase: new Map(),
    compositesByCanonical: new Map(),
  };
}

export const state: GlobalPulseState = g.__cryptoPulseState;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function finitePositive(value: unknown): number | null {
  const num = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function finiteNumber(value: unknown): number | null {
  const num = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(num) ? num : null;
}

export const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'application/json',
};

export async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...DEFAULT_HEADERS,
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} returned HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

export function markVenueRefreshFailure(snapshot: VenueSnapshotState, now: number, error: string): void {
  snapshot.error = error;
  const age = snapshot.fetchedAt === null ? Number.POSITIVE_INFINITY : now - snapshot.fetchedAt;
  snapshot.status = age < 90_000 ? 'fresh' : age < 300_000 ? 'stale' : 'unavailable';
}
