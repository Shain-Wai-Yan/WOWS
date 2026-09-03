import { cache } from 'react';
import { recordProviderRequest } from '../observability/store.ts';

const STATIC_COIN_MAP: Record<string, string> = {
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'USDT': 'tether',
  'BNB': 'binancecoin',
  'SOL': 'solana',
  'USDC': 'usd-coin',
  'XRP': 'ripple',
  'DOGE': 'dogecoin',
  'TON': 'the-open-network',
  'ADA': 'cardano',
  'SHIB': 'shiba-inu',
  'AVAX': 'avalanche-2',
  'TRX': 'tron',
  'DOT': 'polkadot',
  'BCH': 'bitcoin-cash',
  'LINK': 'chainlink',
  'MATIC': 'matic-network',
  'LTC': 'litecoin',
  'NEAR': 'near',
  'UNI': 'uniswap',
};

function getApiKey() {
  return process.env.COINGEKO_API_KEY || process.env.COINGECKO_API_KEY;
}

export interface CryptoMarketData {
  marketCap: number;
  currency: string;
}

interface CoinGeckoSearchItem {
  id: string;
  name: string;
  symbol: string;
  market_cap_rank?: number | null;
}

/**
 * Resolves a Binance-style symbol (e.g., ETHUSDT) to a CoinGecko canonical ID (ethereum).
 * Caches the result long-term.
 */
export const resolveCoinId = cache(async (symbol: string): Promise<string | null> => {
  if (!symbol) return null;

  // Extract base asset (e.g., ETH from ETHUSDT or BINANCE:ETHUSDT)
  let baseAsset = symbol.toUpperCase().replace(/^(BINANCE|BITSTAMP|COINBASE|KRAKEN|CRYPTO):/, '');
  if (baseAsset.endsWith('USDT')) baseAsset = baseAsset.slice(0, -4).replace(/-$/, '');
  else if (baseAsset.endsWith('USD')) baseAsset = baseAsset.slice(0, -3).replace(/-$/, '');

  // 1. Check static map
  if (STATIC_COIN_MAP[baseAsset]) {
    return STATIC_COIN_MAP[baseAsset];
  }

  // 2. Dynamic Search Fallback
  const apiKey = getApiKey();
  try {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
    };
    if (apiKey) headers['x-cg-demo-api-key'] = apiKey;

    const url = `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(baseAsset)}`;
    const res = await fetch(url, { headers });

    if (!res.ok) {
      void recordProviderRequest({ provider: 'coingecko', outcome: res.status === 429 ? 'rate_limited' : 'failure' });
      console.error(`[CoinGecko] Search failed for ${baseAsset}: ${res.status}`);
      return null;
    }

    void recordProviderRequest({ provider: 'coingecko', outcome: 'success' });

    const data = await res.json();
    if (!data || !Array.isArray(data.coins) || data.coins.length === 0) {
      return null;
    }

    // Strict validation: find candidates that exactly match the symbol
    const candidates: CoinGeckoSearchItem[] = data.coins.filter(
      (c: CoinGeckoSearchItem) => c.symbol && c.symbol.toUpperCase() === baseAsset
    );

    if (candidates.length === 0) {
      return null;
    }

    // Sort by market_cap_rank (lower is better, null/missing is worse)
    candidates.sort((a: CoinGeckoSearchItem, b: CoinGeckoSearchItem) => {
      const rankA = typeof a.market_cap_rank === 'number' ? a.market_cap_rank : Infinity;
      const rankB = typeof b.market_cap_rank === 'number' ? b.market_cap_rank : Infinity;
      return rankA - rankB;
    });

    // The strongest candidate is the first one after sorting
    const bestMatch = candidates[0];
    
    if (bestMatch && bestMatch.id) {
      console.log(`[CoinGecko] Resolved ${baseAsset} -> ${bestMatch.id} (Rank: ${bestMatch.market_cap_rank})`);
      return bestMatch.id;
    }

    return null;
  } catch (e) {
    void recordProviderRequest({ provider: 'coingecko', outcome: 'failure' });
    console.error(`[CoinGecko] Error resolving coin ID for ${baseAsset}:`, e);
    return null;
  }
});

/**
 * Fetches the raw Market Cap for a crypto asset.
 * Revalidated every 1 hour to respect API limits.
 */
export async function getCryptoMarketCap(symbol: string): Promise<CryptoMarketData | null> {
  const coinId = await resolveCoinId(symbol);
  if (!coinId) return null;

  const apiKey = getApiKey();
  try {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
    };
    if (apiKey) headers['x-cg-demo-api-key'] = apiKey;

    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coinId)}&vs_currencies=usd&include_market_cap=true`;
    
    const res = await fetch(url, {
      headers,
      next: { revalidate: 3600 }, // 1-hour cache
    });

    if (!res.ok) {
      void recordProviderRequest({ provider: 'coingecko', outcome: res.status === 429 ? 'rate_limited' : 'failure' });
      console.error(`[CoinGecko] Price fetch failed for ${coinId}: ${res.status}`);
      return null;
    }

    void recordProviderRequest({ provider: 'coingecko', outcome: 'success' });

    const data = await res.json();
    const coinData = data[coinId];

    if (!coinData || typeof coinData.usd_market_cap !== 'number') {
      return null;
    }

    return {
      marketCap: coinData.usd_market_cap,
      currency: 'USD',
    };
  } catch (e) {
    void recordProviderRequest({ provider: 'coingecko', outcome: 'failure' });
    console.error(`[CoinGecko] Error fetching market cap for ${coinId}:`, e);
    return null;
  }
}
