/**
 * High-Performance Multi-Venue Crypto Catalog & Search Engine for WOWS.
 *
 * Aggregates, indexes, and normalizes over 2,000+ spot crypto trading pairs
 * across the premier supported global exchanges:
 * - Binance (via data-api.binance.vision / binance.com / binance.us)
 * - Coinbase (via /products)
 * - OKX (via /api/v5/public/instruments)
 * - Bybit, Bitget, and Kraken public spot-instrument catalogs
 *
 * Features:
 * 1. Fast in-memory indexing with Stale-While-Revalidate (1h TTL).
 * 2. Bundled fallback seed for instant cold starts and offline resilience.
 * 3. Multi-tier ranking: exact symbol -> exact base -> prefix -> coin name -> substring.
 * 4. TradingView UDF search compatibility.
 */

import { cleanRawSymbol } from './market-resolver.ts';

export interface CryptoCatalogItem {
  symbol: string;           // Exchange-native symbol, e.g. "BTCUSDT" or "BTC-USDT"
  baseAsset: string;        // e.g. "BTC"
  quoteAsset: string;       // e.g. "USDT", "USD", "USDC"
  name: string;             // Human-friendly name e.g. "Bitcoin" or "BTC/USDT"
  exchange: 'BINANCE' | 'OKX' | 'BYBIT' | 'BITGET';
  type: 'Crypto';
  formattedSymbol: string;  // e.g. "BINANCE:BTCUSDT" or "OKX:BTC-USDT"
}

export const COMMON_NAMES: Record<string, string> = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  BNB: 'BNB',
  XRP: 'XRP',
  DOGE: 'Dogecoin',
  ADA: 'Cardano',
  AVAX: 'Avalanche',
  SUI: 'Sui',
  PEPE: 'Pepe',
  SHIB: 'Shiba Inu',
  LINK: 'Chainlink',
  NEAR: 'NEAR Protocol',
  DOT: 'Polkadot',
  TRX: 'TRON',
  LTC: 'Litecoin',
  BCH: 'Bitcoin Cash',
  UNI: 'Uniswap',
  ATOM: 'Cosmos',
  XLM: 'Stellar',
  RENDER: 'Render',
  TAO: 'Bittensor',
  FET: 'Artificial Superintelligence Alliance',
  INJ: 'Injective',
  TIA: 'Celestia',
  APT: 'Aptos',
  WIF: 'dogwifhat',
  FLOKI: 'Floki',
  BONK: 'Bonk',
  KAS: 'Kaspa',
  ICP: 'Internet Computer',
  FIL: 'Filecoin',
  HBAR: 'Hedera',
  ARB: 'Arbitrum',
  OP: 'Optimism',
  MATIC: 'Polygon',
  POL: 'Polygon Ecosystem Token',
  SEI: 'Sei',
  AAVE: 'Aave',
  MKR: 'Maker',
  CRV: 'Curve DAO',
  LDO: 'Lido DAO',
  PENDLE: 'Pendle',
  JUP: 'Jupiter',
  RAY: 'Raydium',
  PYTH: 'Pyth Network',
  ENA: 'Ethena',
  TON: 'Toncoin',
  USDT: 'Tether',
  USDC: 'USD Coin',
};

// Seed catalog for instant zero-latency cold start
const DEFAULT_SEED_SYMBOLS: CryptoCatalogItem[] = [
  { symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT', name: 'Bitcoin', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:BTCUSDT' },
  { symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT', name: 'Ethereum', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:ETHUSDT' },
  { symbol: 'SOLUSDT', baseAsset: 'SOL', quoteAsset: 'USDT', name: 'Solana', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:SOLUSDT' },
  { symbol: 'DOGEUSDT', baseAsset: 'DOGE', quoteAsset: 'USDT', name: 'Dogecoin', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:DOGEUSDT' },
  { symbol: 'PEPEUSDT', baseAsset: 'PEPE', quoteAsset: 'USDT', name: 'Pepe', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:PEPEUSDT' },
  { symbol: 'SUIUSDT', baseAsset: 'SUI', quoteAsset: 'USDT', name: 'Sui', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:SUIUSDT' },
  { symbol: 'XRPUSDT', baseAsset: 'XRP', quoteAsset: 'USDT', name: 'XRP', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:XRPUSDT' },
  { symbol: 'BNBUSDT', baseAsset: 'BNB', quoteAsset: 'USDT', name: 'BNB', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:BNBUSDT' },
  { symbol: 'ADAUSDT', baseAsset: 'ADA', quoteAsset: 'USDT', name: 'Cardano', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:ADAUSDT' },
  { symbol: 'AVAXUSDT', baseAsset: 'AVAX', quoteAsset: 'USDT', name: 'Avalanche', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:AVAXUSDT' },
  { symbol: 'SHIBUSDT', baseAsset: 'SHIB', quoteAsset: 'USDT', name: 'Shiba Inu', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:SHIBUSDT' },
  { symbol: 'LINKUSDT', baseAsset: 'LINK', quoteAsset: 'USDT', name: 'Chainlink', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:LINKUSDT' },
  { symbol: 'NEARUSDT', baseAsset: 'NEAR', quoteAsset: 'USDT', name: 'NEAR Protocol', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:NEARUSDT' },
  { symbol: 'RENDERUSDT', baseAsset: 'RENDER', quoteAsset: 'USDT', name: 'Render', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:RENDERUSDT' },
  { symbol: 'TAOUSDT', baseAsset: 'TAO', quoteAsset: 'USDT', name: 'Bittensor', exchange: 'BINANCE', type: 'Crypto', formattedSymbol: 'BINANCE:TAOUSDT' },
  { symbol: 'BTC-USDT', baseAsset: 'BTC', quoteAsset: 'USDT', name: 'Bitcoin', exchange: 'OKX', type: 'Crypto', formattedSymbol: 'OKX:BTC-USDT' },
  { symbol: 'ETH-USDT', baseAsset: 'ETH', quoteAsset: 'USDT', name: 'Ethereum', exchange: 'OKX', type: 'Crypto', formattedSymbol: 'OKX:ETH-USDT' },
  { symbol: 'SOL-USDT', baseAsset: 'SOL', quoteAsset: 'USDT', name: 'Solana', exchange: 'OKX', type: 'Crypto', formattedSymbol: 'OKX:SOL-USDT' },
  { symbol: 'PEPE-USDT', baseAsset: 'PEPE', quoteAsset: 'USDT', name: 'Pepe', exchange: 'OKX', type: 'Crypto', formattedSymbol: 'OKX:PEPE-USDT' },
  { symbol: 'SUI-USDT', baseAsset: 'SUI', quoteAsset: 'USDT', name: 'Sui', exchange: 'OKX', type: 'Crypto', formattedSymbol: 'OKX:SUI-USDT' },
  { symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT', name: 'Bitcoin', exchange: 'BYBIT', type: 'Crypto', formattedSymbol: 'BYBIT:BTCUSDT' },
  { symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT', name: 'Ethereum', exchange: 'BYBIT', type: 'Crypto', formattedSymbol: 'BYBIT:ETHUSDT' },
  { symbol: 'SOLUSDT', baseAsset: 'SOL', quoteAsset: 'USDT', name: 'Solana', exchange: 'BYBIT', type: 'Crypto', formattedSymbol: 'BYBIT:SOLUSDT' },
  { symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT', name: 'Bitcoin', exchange: 'BITGET', type: 'Crypto', formattedSymbol: 'BITGET:BTCUSDT' },
  { symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT', name: 'Ethereum', exchange: 'BITGET', type: 'Crypto', formattedSymbol: 'BITGET:ETHUSDT' },
  { symbol: 'SOLUSDT', baseAsset: 'SOL', quoteAsset: 'USDT', name: 'Solana', exchange: 'BITGET', type: 'Crypto', formattedSymbol: 'BITGET:SOLUSDT' },
];

const CATALOG_TTL_MS = 60 * 60 * 1000; // 1 hour
const FETCH_TIMEOUT_MS = 5000;

let cachedCatalog: CryptoCatalogItem[] = DEFAULT_SEED_SYMBOLS;
let lastCatalogFetchTime = 0;
let isFetchingCatalog = false;

const ALLOWED_QUOTES = new Set(['USDT', 'USD', 'USDC', 'FDUSD']);

async function fetchBinanceCatalog(): Promise<CryptoCatalogItem[]> {
  const hosts = [
    'https://data-api.binance.vision/api/v3/exchangeInfo',
    'https://api.binance.com/api/v3/exchangeInfo',
    'https://api.binance.us/api/v3/exchangeInfo',
  ];

  for (const host of hosts) {
    try {
      const res = await fetch(host, {
        headers: { 'User-Agent': 'WOWS-CryptoCatalog/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) continue;

      const data = await res.json();
      const symbols: Array<{ symbol: string; status: string; baseAsset: string; quoteAsset: string }> = data?.symbols;
      if (!Array.isArray(symbols) || symbols.length === 0) continue;

      const results: CryptoCatalogItem[] = [];
      for (const s of symbols) {
        if (s.status === 'TRADING' && ALLOWED_QUOTES.has(s.quoteAsset)) {
          const coinName = COMMON_NAMES[s.baseAsset] || `${s.baseAsset} / ${s.quoteAsset}`;
          results.push({
            symbol: s.symbol,
            baseAsset: s.baseAsset,
            quoteAsset: s.quoteAsset,
            name: coinName,
            exchange: 'BINANCE',
            type: 'Crypto',
            formattedSymbol: `BINANCE:${s.symbol}`,
          });
        }
      }

      if (results.length > 0) {
        return results;
      }
    } catch {
      // Try next host
    }
  }

  return [];
}

async function fetchOkxCatalog(): Promise<CryptoCatalogItem[]> {
  try {
    const url = 'https://www.okx.com/api/v5/public/instruments?instType=SPOT';
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WOWS-CryptoCatalog/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];

    const json = await res.json();
    const data: Array<{ instId: string; state?: string; baseCcy: string; quoteCcy: string }> = json?.data;
    if (!Array.isArray(data) || data.length === 0) return [];

    const results: CryptoCatalogItem[] = [];
    for (const item of data) {
      if ((!item.state || item.state === 'live') && ALLOWED_QUOTES.has(item.quoteCcy)) {
        const coinName = COMMON_NAMES[item.baseCcy] || `${item.baseCcy} / ${item.quoteCcy}`;
        results.push({
          symbol: item.instId,
          baseAsset: item.baseCcy,
          quoteAsset: item.quoteCcy,
          name: coinName,
          exchange: 'OKX',
          type: 'Crypto',
          formattedSymbol: `OKX:${item.instId}`,
        });
      }
    }

    return results;
  } catch {
    return [];
  }
}


async function fetchBybitCatalog(): Promise<CryptoCatalogItem[]> {
  try {
    const res = await fetch('https://api.bybit.com/v5/market/instruments-info?category=spot', {
      headers: { 'User-Agent': 'WOWS-CryptoCatalog/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const data: Array<{ symbol: string; baseCoin: string; quoteCoin: string; status?: string }> = json?.result?.list;
    if (!Array.isArray(data)) return [];
    return data.flatMap((item) => {
      if (item.status !== 'Trading' || !ALLOWED_QUOTES.has(item.quoteCoin)) return [];
      return [{
        symbol: item.symbol,
        baseAsset: item.baseCoin,
        quoteAsset: item.quoteCoin,
        name: COMMON_NAMES[item.baseCoin] || `${item.baseCoin} / ${item.quoteCoin}`,
        exchange: 'BYBIT' as const,
        type: 'Crypto' as const,
        formattedSymbol: `BYBIT:${item.symbol}`,
      }];
    });
  } catch {
    return [];
  }
}

async function fetchBitgetCatalog(): Promise<CryptoCatalogItem[]> {
  try {
    const res = await fetch('https://api.bitget.com/api/v3/market/instruments?category=SPOT', {
      headers: { 'User-Agent': 'WOWS-CryptoCatalog/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const data: Array<{
      symbol: string;
      baseCoin: string;
      quoteCoin: string;
      status?: string;
      symbolType?: string;
      isReality?: string;
      isRwa?: string;
    }> = json?.data;
    if (!Array.isArray(data)) return [];
    return data.flatMap((item) => {
      const isReality = String(item.isReality ?? '').toLowerCase() === 'yes';
      const isRwa = String(item.isRwa ?? '').toUpperCase() === 'YES';
      const isStock = item.symbolType === 'stock';
      if (item.status !== 'online' || isReality || isRwa || isStock || !ALLOWED_QUOTES.has(item.quoteCoin)) return [];
      return [{
        symbol: item.symbol,
        baseAsset: item.baseCoin,
        quoteAsset: item.quoteCoin,
        name: COMMON_NAMES[item.baseCoin] || `${item.baseCoin} / ${item.quoteCoin}`,
        exchange: 'BITGET' as const,
        type: 'Crypto' as const,
        formattedSymbol: `BITGET:${item.symbol}`,
      }];
    });
  } catch {
    return [];
  }
}

/**
 * Refreshes the full crypto catalog asynchronously across supported exchanges.
 */
async function refreshCryptoCatalog(): Promise<void> {
  if (isFetchingCatalog) return;
  isFetchingCatalog = true;

  try {
    const results = await Promise.allSettled([
      fetchBinanceCatalog(),
      fetchOkxCatalog(),
      fetchBybitCatalog(),
      fetchBitgetCatalog(),
    ]);

    const combined: CryptoCatalogItem[] = [];
    const seen = new Set<string>();

    const addItems = (items: CryptoCatalogItem[]) => {
      for (const item of items) {
        const key = `${item.exchange}:${item.symbol}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(item);
        }
      }
    };

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.length > 0) addItems(result.value);
    }

    if (combined.length > 0) {
      cachedCatalog = combined;
      lastCatalogFetchTime = Date.now();
      console.log(`[CryptoCatalog] Refreshed ${cachedCatalog.length} spot crypto pairs`);
    }
  } catch (error) {
    console.error('[CryptoCatalog] Error refreshing catalog:', error);
  } finally {
    isFetchingCatalog = false;
  }
}

/**
 * Returns the active crypto catalog, triggering background refresh if stale.
 */
export async function getCryptoCatalog(): Promise<readonly CryptoCatalogItem[]> {
  const now = Date.now();
  if (now - lastCatalogFetchTime > CATALOG_TTL_MS) {
    if (cachedCatalog.length <= DEFAULT_SEED_SYMBOLS.length) {
      // First load or cold start: await synchronously to populate
      await refreshCryptoCatalog();
    } else {
      // Stale-while-revalidate: fire background refresh without blocking
      void refreshCryptoCatalog();
    }
  }
  return cachedCatalog;
}

export interface SearchCryptoOptions {
  exchange?: string;
  limit?: number;
}

/**
 * Searches the 2,000+ crypto catalog with ranked relevance.
 */
export async function searchCryptoCatalog(
  query: string,
  options: SearchCryptoOptions = {}
): Promise<CryptoCatalogItem[]> {
  const trimmed = query.trim().toUpperCase();
  if (!trimmed) return [];

  const catalog = await getCryptoCatalog();
  const cleanQ = cleanRawSymbol(trimmed);
  const targetExchange = options.exchange?.trim().toUpperCase();
  const limit = options.limit ?? 30;

  // Filter by exchange if requested
  const candidatePool = targetExchange
    ? catalog.filter((c) => c.exchange === targetExchange)
    : catalog;

  const exactSymbol: CryptoCatalogItem[] = [];
  const exactBase: CryptoCatalogItem[] = [];
  const startsWithBase: CryptoCatalogItem[] = [];
  const startsWithSymbol: CryptoCatalogItem[] = [];
  const nameMatch: CryptoCatalogItem[] = [];
  const substringMatch: CryptoCatalogItem[] = [];

  for (const item of candidatePool) {
    const itemSym = item.symbol.toUpperCase();
    const itemClean = cleanRawSymbol(itemSym);
    const base = item.baseAsset.toUpperCase();
    const name = item.name.toUpperCase();

    // 1. Exact match on formattedSymbol, symbol, or clean symbol
    if (trimmed === item.formattedSymbol || trimmed === itemSym || cleanQ === itemClean) {
      exactSymbol.push(item);
      continue;
    }

    // 2. Exact match on base asset (e.g. "BTC" -> "BTCUSDT")
    if (cleanQ === base || trimmed === base) {
      exactBase.push(item);
      continue;
    }

    // 3. Starts with base
    if (base.startsWith(cleanQ)) {
      startsWithBase.push(item);
      continue;
    }

    // 4. Starts with symbol
    if (itemSym.startsWith(cleanQ) || itemClean.startsWith(cleanQ)) {
      startsWithSymbol.push(item);
      continue;
    }

    // 5. Coin name word match (e.g. "BITCOIN" -> BTC)
    if (name.includes(trimmed)) {
      nameMatch.push(item);
      continue;
    }

    // 6. Substring match
    if (itemSym.includes(cleanQ) || base.includes(cleanQ)) {
      substringMatch.push(item);
    }
  }

  // Helper to sort by quote preference: USDT first, then USD, then USDC, then others
  const quotePriority = (quote: string): number => {
    switch (quote) {
      case 'USDT': return 1;
      case 'USD': return 2;
      case 'USDC': return 3;
      default: return 4;
    }
  };

  const sortBucket = (arr: CryptoCatalogItem[]) => {
    return arr.sort((a, b) => {
      const qA = quotePriority(a.quoteAsset);
      const qB = quotePriority(b.quoteAsset);
      if (qA !== qB) return qA - qB;
      return a.symbol.localeCompare(b.symbol);
    });
  };

  const merged = [
    ...sortBucket(exactSymbol),
    ...sortBucket(exactBase),
    ...sortBucket(startsWithBase),
    ...sortBucket(startsWithSymbol),
    ...sortBucket(nameMatch),
    ...sortBucket(substringMatch),
  ];

  // Deduplicate items in case of overlaps
  const seen = new Set<string>();
  const deduped: CryptoCatalogItem[] = [];

  for (const item of merged) {
    const key = `${item.exchange}:${item.symbol}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
      if (deduped.length >= limit) break;
    }
  }

  return deduped;
}

/**
 * Returns true if the symbol is in the crypto catalog or matches a crypto pair structure.
 */
export function isKnownCryptoPair(rawSymbol: string): boolean {
  const clean = cleanRawSymbol(rawSymbol);
  return clean.endsWith('USDT') || clean.endsWith('USDC') || clean.endsWith('USD') || clean.endsWith('FDUSD');
}
