import { state, DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber } from '../state';

export interface GlobalMacroMetrics {
  totalCap: number;
  volume24h: number;
  btcDominance: number | null;
  capChange24h: number | null;
  cryptosCount: number | null;
  fetchedAt: number;
  status: 'fresh' | 'stale';
}

/**
 * Global Macro Metrics from CoinPaprika /v1/global.
 */
export async function fetchGlobalMacroMetrics(): Promise<GlobalMacroMetrics | null> {
  const now = Date.now();
  if (state.macroCache && now - state.macroCache.fetchedAt < 120_000) {
    return { ...state.macroCache, status: 'fresh' };
  }
  try {
    const res = await fetchJson('https://api.coinpaprika.com/v1/global', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (isRecord(res)) {
      const c = finiteNumber(res.market_cap_usd);
      const v = finiteNumber(res.volume_24h_usd);
      const d = finiteNumber(res.bitcoin_dominance_percentage);
      const ch = finiteNumber(res.market_cap_change_24h);
      const count = finiteNumber(res.cryptocurrencies_number);

      if (c !== null && c > 0 && v !== null && v > 0) {
        state.macroCache = {
          totalCap: c,
          volume24h: v,
          btcDominance: d !== null ? Number(d.toFixed(1)) : null,
          capChange24h: ch !== null ? Number(ch.toFixed(2)) : null,
          cryptosCount: count,
          fetchedAt: now,
        };
        return { ...state.macroCache, status: 'fresh' };
      }
    }
  } catch (err) {
    console.warn('[CryptoMarketPulse] CoinPaprika fetch error:', (err as Error).message);
  }

  // Graceful degradation: return last known real observation if within 15 minutes
  if (state.macroCache && now - state.macroCache.fetchedAt < 900_000) {
    return { ...state.macroCache, status: 'stale' };
  }

  return null;
}
