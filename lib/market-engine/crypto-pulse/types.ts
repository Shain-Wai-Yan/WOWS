export type MarketAssetClass =
  | 'crypto'
  | 'tokenized_equity'
  | 'tokenized_etf'
  | 'rwa'
  | 'unknown';

export type PulseVenue = 'Binance' | 'OKX' | 'Bitget' | 'Kraken' | 'Bybit';

export interface MarketPulseGlobal {
  totalCap: number | null;
  totalCapFormatted: string | null;
  capChange24h: number | null;
  volume24h: number | null;
  volume24hFormatted: string | null;
  volumeCapRatio: number | null;
  btcDominance: number | null;
  macroStatus: 'fresh' | 'stale' | 'unavailable';
  macroUpdatedAt: number | null;
  btc: {
    price: number | null;
    priceFormatted: string | null;
    change24h: number | null;
    venue: 'binance' | 'okx' | 'bitget' | 'kraken' | 'bybit' | null;
  };
  trackedVenues: PulseVenue[];
  venueStatus: Record<PulseVenue, {
    status: 'fresh' | 'stale' | 'unavailable';
    marketsCount: number;
    lastSuccessAt: number | null;
  }>;
  trackedSpotVolume24h: number | null;
  trackedSpotVolume24hFormatted: string | null;
  trackedMarketsCount: number;
  uniqueAssetsCount: number;
  breadth: {
    totalAssets: number;
    totalPairs: number;
    up: number;
    down: number;
    flat: number;
    source: string;
  };
  fearAndGreed: {
    value: number | null;
    classification: string | null;
    updatedAt: number | null;
    source: 'Alternative.me';
  };
}

export interface MoverItem {
  rank: number;
  pair: string;       // e.g. "BTC-USDT"
  base: string;       // e.g. "BTC"
  quote: string;      // native quote, e.g. "USDT", "USD"
  canonicalId?: string;
  assetClass?: MarketAssetClass;
  tag?: string;       // e.g. "DeFi", "Layer 1", "Meme"
  logoUrl?: string;   // Official exchange asset logo CDN URL
  price: number;
  priceFormatted: string;
  change1h: number | null;
  change24h: number;
  change7d: number | null;
  volume24h: number;      // Volume in USD
  volumeFormatted: string;
  volumeMultiple: number | null; // Turnover multiple against median (only when marketCap is known, else null)
  primaryVenue?: PulseVenue;
  venues?: PulseVenue[];
}

export interface TopCryptoItem {
  rank: number;
  symbol: string;        // e.g. "BTC"
  name: string;          // e.g. "Bitcoin"
  pair: string;          // e.g. "BTC-USDT"
  price: number | null;
  priceFormatted: string | null;
  change24h: number | null;
  volume24h: number | null;
  volumeFormatted: string | null;
  marketCap: number | null;
  marketCapFormatted: string | null;
  logoUrl?: string;
  primaryVenue?: PulseVenue;
  venues?: PulseVenue[];
}

export interface CryptoMarketPulseData {
  global: MarketPulseGlobal;
  movers: {
    gainers: MoverItem[];
    gainers1h: MoverItem[];
    gainers7d: MoverItem[];
    losers: MoverItem[];
    losers1h: MoverItem[];
    losers7d: MoverItem[];
    volume: MoverItem[];
    volatility: MoverItem[];
    newListings: MoverItem[];
    unusual: MoverItem[];
  };
  topCoins: TopCryptoItem[];
  lastUpdated: number;
}

export interface VenueTickerItem {
  venue: PulseVenue;
  symbol: string;
  base: string;
  quote: string;             // Native quote currency, e.g. "USDT", "USD", "EUR"
  canonicalId: string;       // Resolved asset ID, e.g. "bitcoin", "ethereum"
  assetClass: MarketAssetClass;
  price: number;             // Price in native quote
  priceUsd: number | null;   // Converted to USD via real observed FX (or null)
  change24h: number;
  high24h: number;           // High in native quote
  low24h: number;            // Low in native quote
  quoteVolume24hNative: number;
  quoteVolume24hUsd: number | null; // Volume normalized to USD (or null)
  baseVolume24h: number;
}

export interface CompositeCryptoAsset {
  base: string;
  canonicalId: string;
  primaryQuote: string;
  assetClass: MarketAssetClass;
  price: number;             // USD-normalized price
  priceFormatted: string;
  change24h: number;         // USD-volume-weighted 24h change %
  high24h: number;           // From primary venue in USD
  low24h: number;            // From primary venue in USD
  volume24h: number;         // Aggregate 24h volume in USD across all venues
  volumeFormatted: string;
  primaryVenue: PulseVenue;
  venues: PulseVenue[];
  tag?: string;
  logoUrl?: string;
  marketCap: number | null;
}

export interface VenueSnapshotState {
  data: VenueTickerItem[];
  fetchedAt: number | null;
  lastAttemptAt: number;
  status: 'fresh' | 'stale' | 'unavailable';
  error?: string;
}

export interface QuoteFxSnapshot {
  rate: number;
  updatedAt: number;
  source: string;
}

export interface GlobalPulseState {
  version: number;
  cachedPulseData: CryptoMarketPulseData | null;
  cacheExpiresAt: number;
  pulseRefreshPromise: Promise<CryptoMarketPulseData> | null;
  quoteFxRefreshPromise: Promise<void> | null;
  venueSnapshots: Record<PulseVenue, VenueSnapshotState>;
  binanceLogoMap: Map<string, string>;
  binanceLogoMapExpiry: number;
  bitgetCryptoSymbols: Set<string>;
  bitgetCryptoSymbolsExpiry: number;
  bybitCryptoSymbols: Set<string>;
  bybitCryptoSymbolsExpiry: number;
  okxNewListingsCache: Array<{ base: string; quote: string; listTime: number }>;
  okxNewListingsExpiry: number;
  topCoinsSnapshotCache: Map<string, {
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
  }>;
  topCoinsSnapshotExpiry: number;
  macroCache: {
    totalCap: number;
    volume24h: number;
    btcDominance: number | null;
    capChange24h: number | null;
    cryptosCount: number | null;
    fetchedAt: number;
  } | null;
  compositesByBase?: Map<string, CompositeCryptoAsset>;
  compositesByCanonical?: Map<string, CompositeCryptoAsset>;
}
