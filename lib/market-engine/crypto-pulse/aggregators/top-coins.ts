import { state, DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber, finitePositive } from '../state';
import { updateQuoteFxRate } from '../fx';
import { COINGECKO_TOP_COINS_URL } from '../constants';

export interface TopCoinSnapshotItem {
  id: string;
  name: string;
  symbol: string;
  currentPrice: number | null;
  totalVolume: number | null;
  marketCap: number;
  marketCapRank: number;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  logoUrl?: string;
}

/**
 * Compact CoinGecko metadata snapshot for market-cap ranking and logos.
 * Trend history is deliberately fetched from the mover's own exchange only
 * when its row approaches the viewport.
 */
export async function fetchTopCoinsSnapshot(): Promise<Map<string, TopCoinSnapshotItem>> {
  const now = Date.now();
  if (state.topCoinsSnapshotCache.size > 0 && now < state.topCoinsSnapshotExpiry) {
    return state.topCoinsSnapshotCache;
  }
  try {
    const res = await fetchJson(COINGECKO_TOP_COINS_URL, {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (Array.isArray(res)) {
      const nextMap = new Map<string, TopCoinSnapshotItem>();
      for (const item of res) {
        if (!isRecord(item) || typeof item.symbol !== 'string') continue;
        const sym = item.symbol.toUpperCase();
        const id = typeof item.id === 'string' ? item.id : sym.toLowerCase();
        const name = typeof item.name === 'string' ? item.name : sym;
        const currentPrice = finitePositive(item.current_price);
        const totalVolume = finitePositive(item.total_volume);
        const mcap = finiteNumber(item.market_cap);
        const rank = finiteNumber(item.market_cap_rank) ?? 0;
        const c1h = finiteNumber(item.price_change_percentage_1h_in_currency);
        const c24h = finiteNumber(item.price_change_percentage_24h_in_currency);
        const c7d = finiteNumber(item.price_change_percentage_7d_in_currency);
        const img = typeof item.image === 'string' ? item.image : undefined;

        // Record observed stablecoin rates from CoinGecko markets
        if (currentPrice !== null && (sym === 'USDT' || sym === 'USDC' || sym === 'FDUSD' || sym === 'DAI' || sym === 'PYUSD')) {
          updateQuoteFxRate(sym, currentPrice, 'coingecko');
        }

        const entry: TopCoinSnapshotItem = {
          id,
          name,
          symbol: sym,
          currentPrice,
          totalVolume,
          marketCap: mcap !== null && mcap > 0 ? mcap : 0,
          marketCapRank: rank,
          change1h: c1h !== null ? Number(c1h.toFixed(2)) : null,
          change24h: c24h !== null ? Number(c24h.toFixed(2)) : null,
          change7d: c7d !== null ? Number(c7d.toFixed(2)) : null,
          logoUrl: img,
        };

        nextMap.set(sym, entry);
        if (!nextMap.has(id)) {
          nextMap.set(id, entry);
        }
      }
      if (nextMap.size > 0) {
        state.topCoinsSnapshotCache = nextMap;
        state.topCoinsSnapshotExpiry = now + 300_000;
      }
    }
  } catch (err) {
    console.warn('[CryptoMarketPulse] Top coins snapshot fetch warning, using SWR cache:', (err as Error).message);
  }
  return state.topCoinsSnapshotCache;
}
