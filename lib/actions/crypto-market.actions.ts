import { cache } from 'react';
import { recordProviderRequest } from '../observability/store.ts';

/**
 * Native Canonical Coin Map for crypto instruments
 * Completely replaces external CoinGecko dependency with instant local resolution
 */
const CANONICAL_COIN_MAP: Record<string, string> = {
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
  'POL': 'polygon-ecosystem-token',
  'LTC': 'litecoin',
  'NEAR': 'near',
  'UNI': 'uniswap',
  'SUI': 'sui',
  'APT': 'aptos',
  'INJ': 'injective-protocol',
  'PEPE': 'pepe',
  'WIF': 'dogwifcoin',
  'RENDER': 'render-token',
  'FET': 'fetch-ai',
  'TAO': 'bittensor',
  'TIA': 'celestia',
  'ARB': 'arbitrum',
  'OP': 'optimism',
  'KAS': 'kaspa',
  'FIL': 'filecoin',
};

// Known circulating supplies for crypto market cap derivation
const CIRCULATING_SUPPLIES: Record<string, number> = {
  'BTC': 19_840_000,
  'ETH': 120_450_000,
  'SOL': 472_000_000,
  'BNB': 145_000_000,
  'XRP': 57_200_000_000,
  'DOGE': 147_000_000_000,
  'ADA': 35_700_000_000,
  'AVAX': 406_000_000,
  'SUI': 2_850_000_000,
  'BCH': 19_780_000,
  'LINK': 608_000_000,
  'NEAR': 1_220_000_000,
  'LTC': 75_200_000,
  'DOT': 1_440_000_000,
  'SHIB': 589_000_000_000_000,
  'PEPE': 420_690_000_000_000,
  'TRX': 86_300_000_000,
  'TON': 2_540_000_000,
  'UNI': 600_000_000,
  'APT': 490_000_000,
  'RENDER': 518_000_000,
  'FET': 2_600_000_000,
  'TAO': 7_380_000,
  'TIA': 210_000_000,
  'ARB': 4_100_000_000,
  'OP': 1_250_000_000,
  'KAS': 25_000_000_000,
  'FIL': 590_000_000,
  'ETC': 149_000_000,
  'XLM': 30_000_000_000,
  'INJ': 100_000_000,
  'STX': 1_500_000_000,
  'POL': 8_000_000_000,
  'MATIC': 10_000_000_000,
  'ATOM': 390_000_000,
  'HBAR': 37_600_000_000,
  'ICP': 470_000_000,
  'ALGO': 8_300_000_000,
  'AAVE': 15_000_000,
  'CRV': 1_250_000_000,
  'MKR': 920_000,
  'LDO': 895_000_000,
  'XMR': 18_400_000,
  'WIF': 998_900_000,
  'BONK': 75_000_000_000_000,
  'FLOKI': 9_680_000_000_000,
  'SEI': 3_050_000_000,
  'PYTH': 3_625_000_000,
  'JUP': 1_350_000_000,
  'W': 1_800_000_000,
  'ENA': 1_800_000_000,
  'PENDLE': 160_000_000,
  'ONDO': 1_430_000_000,
  'MNT': 3_260_000_000,
  'VET': 80_985_000_000,
  'USDT': 118_000_000_000,
  'USDC': 35_000_000_000,
};

export interface CryptoMarketData {
  marketCap: number;
  currency: string;
}

/**
 * Resolves a Binance-style or exchange symbol (e.g., ETHUSDT, OKX:BTC-USDT) to a canonical ID (ethereum).
 * Uses high-speed local resolution, eliminating third-party API dependencies.
 */
export const resolveCoinId = cache(async (symbol: string): Promise<string | null> => {
  if (!symbol) return null;

  // Extract base asset (e.g., ETH from ETHUSDT or BINANCE:ETHUSDT)
  let baseAsset = symbol.toUpperCase().replace(/^(BINANCE|BITSTAMP|COINBASE|KRAKEN|CRYPTO|OKX):/, '');
  if (baseAsset === 'USDC' || baseAsset === 'USDT') {
    // Keep stablecoin base intact
  } else if (baseAsset.includes('-')) {
    baseAsset = baseAsset.split('-')[0];
  } else if (baseAsset.length > 4 && baseAsset.endsWith('USDT')) {
    baseAsset = baseAsset.slice(0, -4);
  } else if (baseAsset.length > 4 && baseAsset.endsWith('USDC')) {
    baseAsset = baseAsset.slice(0, -4);
  } else if (baseAsset.length > 3 && baseAsset.endsWith('USD')) {
    baseAsset = baseAsset.slice(0, -3);
  }

  // 1. Check known canonical map
  if (CANONICAL_COIN_MAP[baseAsset]) {
    return CANONICAL_COIN_MAP[baseAsset];
  }

  // 2. Fallback: check if the asset is active on our native exchange mirror (Binance Vision / OKX)
  try {
    const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(baseAsset)}USDT`, {
      headers: { 'User-Agent': 'WOWS/1.0' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = await res.json();
      const price = Number(data?.lastPrice ?? data?.price);
      const bid = Number(data?.bidPrice);
      const ask = Number(data?.askPrice);
      const hasOrderbook = Number.isFinite(bid) && Number.isFinite(ask);
      const isDead = hasOrderbook && bid <= 0 && ask <= 0;
      if (price > 0 && !isDead) {
        return baseAsset.toLowerCase();
      }
    }
  } catch {}

  // 3. Fallback: OKX spot ticker check
  try {
    const res = await fetch(`https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(baseAsset)}-USDT`, {
      headers: { 'User-Agent': 'WOWS/1.0' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const json = await res.json();
      const item = json?.data?.[0];
      const bid = Number(item?.bidPx);
      const ask = Number(item?.askPx);
      if (item?.last && (bid > 0 || ask > 0)) {
        return baseAsset.toLowerCase();
      }
    }
  } catch {}

  return null;
});

/**
 * Fetches the raw Market Cap for a crypto asset using native exchange market feeds.
 * Replaces rate-limited third-party endpoints.
 */
export async function getCryptoMarketCap(symbol: string): Promise<CryptoMarketData | null> {
  if (!symbol) return null;

  let baseAsset = symbol.toUpperCase().replace(/^(BINANCE|BITSTAMP|COINBASE|KRAKEN|CRYPTO|OKX):/, '');
  if (baseAsset === 'USDC' || baseAsset === 'USDT') {
    // Keep stablecoin base intact
  } else if (baseAsset.includes('-')) {
    baseAsset = baseAsset.split('-')[0];
  } else if (baseAsset.length > 4 && baseAsset.endsWith('USDT')) {
    baseAsset = baseAsset.slice(0, -4);
  } else if (baseAsset.length > 4 && baseAsset.endsWith('USDC')) {
    baseAsset = baseAsset.slice(0, -4);
  } else if (baseAsset.length > 3 && baseAsset.endsWith('USD')) {
    baseAsset = baseAsset.slice(0, -3);
  }

  const knownSupply = CIRCULATING_SUPPLIES[baseAsset];
  if (!knownSupply) return null;

  // 1. Query Binance Vision public mirror for real-time exchange price
  try {
    const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(baseAsset)}USDT`, {
      headers: { 'User-Agent': 'WOWS/1.0' },
      next: { revalidate: 300 }, // 5 minutes cache
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const item = await res.json();
      const price = Number(item?.lastPrice ?? item?.price);
      const bid = Number(item?.bidPrice);
      const ask = Number(item?.askPrice);
      const closeTime = Number(item?.closeTime);
      const now = Date.now();
      const hasOrderbook = Number.isFinite(bid) && Number.isFinite(ask);
      const isDead = (hasOrderbook && bid <= 0 && ask <= 0) || (Number.isFinite(closeTime) && closeTime > 0 && now - closeTime > 86400000 * 2);

      if (!isDead && Number.isFinite(price) && price > 0) {
        void recordProviderRequest({ provider: 'binance', outcome: 'success' });
        return {
          marketCap: price * knownSupply,
          currency: 'USD',
        };
      }
    }
  } catch {}

  // 2. Query OKX public REST
  try {
    const okxRes = await fetch(`https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(baseAsset)}-USDT`, {
      headers: { 'User-Agent': 'WOWS/1.0' },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });

    if (okxRes.ok) {
      const json = await okxRes.json();
      const item = json?.data?.[0];
      const last = Number(item?.last);
      const bid = Number(item?.bidPx);
      const ask = Number(item?.askPx);
      const isDead = (!Number.isFinite(bid) || bid <= 0) && (!Number.isFinite(ask) || ask <= 0);
      if (!isDead && Number.isFinite(last) && last > 0) {
        void recordProviderRequest({ provider: 'okx', outcome: 'success' });
        return {
          marketCap: last * knownSupply,
          currency: 'USD',
        };
      }
    }
  } catch {}

  return null;
}
