import { NextResponse } from 'next/server';
import {
  CryptoScreenerRow,
  CRYPTO_CATEGORY_TAGS,
  formatTvCompact,
  formatCryptoScreenerPrice,
} from '@/lib/market-engine/crypto-screener';
import { state } from '@/lib/market-engine/crypto-pulse/state';
import { FAST_CRYPTO_LOGOS } from '@/lib/market-engine/crypto-pulse/constants';

export const dynamic = 'force-dynamic';

const CACHE_TTL_MS = 60_000; // 1 minute in memory
const RETRY_DELAY_MS = 5_000;
let cachedRows: CryptoScreenerRow[] = [];
let cachedExpiresAt = 0;
let lastSuccessfulFetch = 0;
let retryAt = 0;
let refreshLock: Promise<void> | null = null;

interface CoinGeckoMarketItem {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  current_price?: number;
  market_cap?: number;
  market_cap_rank?: number;
  fully_diluted_valuation?: number;
  total_volume?: number;
  high_24h?: number;
  low_24h?: number;
  price_change_24h?: number;
  price_change_percentage_24h?: number;
  circulating_supply?: number;
  total_supply?: number;
  max_supply?: number;
  ath?: number;
  ath_change_percentage?: number;
  price_change_percentage_1h_in_currency?: number;
  price_change_percentage_24h_in_currency?: number;
  price_change_percentage_7d_in_currency?: number;
}

export async function GET() {
  if (Date.now() >= cachedExpiresAt) {
    // All callers on this instance share the same refresh, including a failed one.
    if (!refreshLock && Date.now() >= retryAt) {
      refreshLock = refreshRows().finally(() => { refreshLock = null; });
    }
    await refreshLock;
  }

  if (cachedRows.length > 0) {
    const stale = Date.now() >= cachedExpiresAt;
    return NextResponse.json(
      { s: 'ok', updatedAt: lastSuccessfulFetch, data: cachedRows, ...(stale ? { stale: true } : {}) },
      {
        headers: {
          'Cache-Control': stale
            ? 'public, max-age=10, s-maxage=30, stale-while-revalidate=120'
            : 'public, max-age=30, s-maxage=60, stale-while-revalidate=180',
        },
      },
    );
  }

  return NextResponse.json(
    { error: 'Crypto screener temporarily unavailable' },
    {
      status: 503,
      headers: {
        'Cache-Control': 'no-store',
        'Retry-After': String(Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))),
      },
    },
  );
}

async function refreshRows() {
  try {
    const cgKey = process.env.COINGECKO_API_KEY || process.env.COINGEKO_API_KEY;
    const isPro = Boolean(process.env.COINGECKO_IS_PRO === 'true' || cgKey?.startsWith('CG-PRO-'));
    const url = isPro
      ? 'https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false&price_change_percentage=1h,24h,7d'
      : 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false&price_change_percentage=1h,24h,7d';

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'WOWS-CryptoScreener/1.0',
    };
    if (cgKey) {
      if (isPro) {
        headers['x-cg-pro-api-key'] = cgKey;
      } else {
        headers['x-cg-demo-api-key'] = cgKey;
      }
    }

    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });

    if (!res.ok) {
      throw new Error(`CoinGecko markets returned HTTP ${res.status}`);
    }

    const items = (await res.json()) as CoinGeckoMarketItem[];
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Unexpected CoinGecko response structure');
    }

    // Map into clean CryptoScreenerRow models
    const rows: CryptoScreenerRow[] = items.map((item) => {
      const sym = item.symbol ? item.symbol.toUpperCase() : 'UNKNOWN';
      const name = item.name || sym;
      const price = Number.isFinite(item.current_price) && item.current_price! > 0 ? item.current_price! : 0;
      const mcap = Number.isFinite(item.market_cap) && item.market_cap! > 0 ? item.market_cap! : 0;
      const fdv = Number.isFinite(item.fully_diluted_valuation) && item.fully_diluted_valuation! > 0
        ? item.fully_diluted_valuation!
        : mcap;
      const circSupply = Number.isFinite(item.circulating_supply) && item.circulating_supply! > 0
        ? item.circulating_supply!
        : null;
      const totSupply = Number.isFinite(item.max_supply) && item.max_supply! > 0
        ? item.max_supply!
        : Number.isFinite(item.total_supply) && item.total_supply! > 0
          ? item.total_supply!
          : circSupply;
      const vol24h = Number.isFinite(item.total_volume) && item.total_volume! >= 0 ? item.total_volume! : 0;
      const c1h = Number.isFinite(item.price_change_percentage_1h_in_currency)
        ? Number(item.price_change_percentage_1h_in_currency!.toFixed(2))
        : null;
      const c24h = Number.isFinite(item.price_change_percentage_24h_in_currency)
        ? Number(item.price_change_percentage_24h_in_currency!.toFixed(2))
        : Number.isFinite(item.price_change_percentage_24h)
          ? Number(item.price_change_percentage_24h!.toFixed(2))
          : 0;
      const c7d = Number.isFinite(item.price_change_percentage_7d_in_currency)
        ? Number(item.price_change_percentage_7d_in_currency!.toFixed(2))
        : null;

      const logo = item.image || FAST_CRYPTO_LOGOS[sym];
      const category = CRYPTO_CATEGORY_TAGS[sym] || (sym.endsWith('USD') || sym.endsWith('USDT') ? 'Stablecoins' : 'Altcoin');

      return {
        id: item.id || sym.toLowerCase(),
        symbol: sym,
        name,
        logoUrl: logo,
        price,
        priceFormatted: formatCryptoScreenerPrice(price),
        change1h: c1h,
        change24h: c24h,
        change7d: c7d,
        marketCap: mcap,
        marketCapFormatted: formatTvCompact(mcap),
        marketCapRank: item.market_cap_rank ?? 999,
        fdv,
        fdvFormatted: formatTvCompact(fdv),
        availableCoins: circSupply,
        availableCoinsFormatted: formatTvCompact(circSupply),
        totalCoins: totSupply,
        totalCoinsFormatted: formatTvCompact(totSupply),
        tradedVolume: vol24h,
        tradedVolumeFormatted: formatTvCompact(vol24h),
        high24h: item.high_24h ?? null,
        low24h: item.low_24h ?? null,
        ath: item.ath ?? null,
        athChangePercent: Number.isFinite(item.ath_change_percentage)
          ? Number(item.ath_change_percentage!.toFixed(2))
          : null,
        category,
      };
    });

    // Enrich with live multi-exchange pulse tickers when available
    if (state.cachedPulseData?.movers) {
      const volumeLeaders = state.cachedPulseData.movers.volume || [];
      const leaderMap = new Map(volumeLeaders.map((m) => [m.base.toUpperCase(), m]));
      for (const row of rows) {
        const leader = leaderMap.get(row.symbol);
        if (leader) {
          if (leader.price > 0) {
            row.price = leader.price;
            row.priceFormatted = formatCryptoScreenerPrice(leader.price);
          }
          if (Number.isFinite(leader.change24h)) {
            row.change24h = leader.change24h;
          }
          if (leader.volume24h > 0) {
            row.tradedVolume = leader.volume24h;
            row.tradedVolumeFormatted = formatTvCompact(leader.volume24h);
          }
          if (leader.primaryVenue) {
            row.primaryVenue = leader.primaryVenue;
          }
        }
      }
    }

    if (rows.length === 0) throw new Error('CoinGecko returned no usable market rows');
    cachedRows = rows;
    lastSuccessfulFetch = Date.now();
    cachedExpiresAt = lastSuccessfulFetch + CACHE_TTL_MS;
    retryAt = 0;
  } catch (error) {
    retryAt = Date.now() + RETRY_DELAY_MS;
    console.warn('[CryptoScreener] Upstream fetch warning:', (error as Error).message);
  }
}
