export interface CryptoScreenerRow {
  id: string;
  symbol: string;
  name: string;
  logoUrl?: string;
  price: number;
  priceFormatted: string;
  change1h: number | null;
  change24h: number;
  change7d: number | null;
  marketCap: number; // MKT CAP
  marketCapFormatted: string;
  marketCapRank: number;
  fdv: number | null; // FD MKT CAP
  fdvFormatted: string;
  availableCoins: number | null; // AVAIL COINS (circulating supply)
  availableCoinsFormatted: string;
  totalCoins: number | null; // TOTAL COINS (max_supply ?? total_supply)
  totalCoinsFormatted: string;
  tradedVolume: number; // TRADED VOL (24h volume)
  tradedVolumeFormatted: string;
  high24h: number | null;
  low24h: number | null;
  ath: number | null;
  athChangePercent: number | null;
  category: string;
  primaryVenue?: string;
}

export type CryptoScreenerTab = 'overview' | 'performance' | 'valuation';

export const CRYPTO_CATEGORIES = [
  'All categories',
  'Layer 1',
  'DeFi',
  'Meme',
  'AI & Data',
  'Layer 2',
  'Stablecoins',
  'Payments',
  'DePIN & Storage',
  'Gaming',
  'Infrastructure',
] as const;

export type CryptoCategory = typeof CRYPTO_CATEGORIES[number];

export const CRYPTO_CATEGORY_TAGS: Record<string, string> = {
  // Layer 1
  BTC: 'Layer 1', ETH: 'Layer 1', SOL: 'Layer 1', BNB: 'Layer 1', ADA: 'Layer 1',
  AVAX: 'Layer 1', SUI: 'Layer 1', APT: 'Layer 1', NEAR: 'Layer 1', DOT: 'Layer 1',
  KAS: 'Layer 1', SEI: 'Layer 1', HBAR: 'Layer 1', ALGO: 'Layer 1', FTM: 'Layer 1',
  TON: 'Layer 1', TRX: 'Layer 1', ATOM: 'Layer 1', ICP: 'Layer 1', ETC: 'Layer 1',
  BCH: 'Layer 1', LTC: 'Layer 1', XTZ: 'Layer 1', ZEC: 'Layer 1', XMR: 'Layer 1',
  HYPE: 'Layer 1', TIA: 'Layer 1', INJ: 'Layer 1', MON: 'Layer 1', KAVA: 'Layer 1',

  // DeFi
  UNI: 'DeFi', AAVE: 'DeFi', RAY: 'DeFi', KMNO: 'DeFi', FF: 'DeFi', PENDLE: 'DeFi',
  ENA: 'DeFi', JUP: 'DeFi', MKR: 'DeFi', CRV: 'DeFi', LDO: 'DeFi', SNX: 'DeFi',
  COMP: 'DeFi', GMX: 'DeFi', DYDX: 'DeFi', RUNE: 'DeFi', CAKE: 'DeFi', CVX: 'DeFi',
  BAL: 'DeFi', SUSHI: 'DeFi', '1INCH': 'DeFi', JTO: 'DeFi', MORPHO: 'DeFi',

  // Meme
  DOGE: 'Meme', SHIB: 'Meme', PEPE: 'Meme', WIF: 'Meme', BONK: 'Meme', FLOKI: 'Meme',
  BRETT: 'Meme', POPCAT: 'Meme', MEW: 'Meme', BOME: 'Meme', MOG: 'Meme', NEIRO: 'Meme',
  TURBO: 'Meme', BABYDOGE: 'Meme', PENGU: 'Meme', TRUMP: 'Meme', SPX: 'Meme',
  FARTCOIN: 'Meme', GOAT: 'Meme', MOODENG: 'Meme', ACT: 'Meme', PNUT: 'Meme',

  // AI & Data
  RENDER: 'AI & Data', FET: 'AI & Data', TAO: 'AI & Data', GRT: 'AI & Data',
  ATH: 'AI & Data', TRAC: 'AI & Data', AKT: 'AI & Data', WLD: 'AI & Data',
  ARKM: 'AI & Data', GLM: 'AI & Data', THETA: 'AI & Data', NOS: 'AI & Data',
  IO: 'AI & Data', VIRTUAL: 'AI & Data', AI16Z: 'AI & Data',

  // Layer 2
  ARB: 'Layer 2', OP: 'Layer 2', POL: 'Layer 2', MATIC: 'Layer 2', STX: 'Layer 2',
  STRK: 'Layer 2', BLAST: 'Layer 2', MANTA: 'Layer 2', METIS: 'Layer 2', ZK: 'Layer 2',
  IMX: 'Layer 2', MNT: 'Layer 2', SCROLL: 'Layer 2', LINEA: 'Layer 2',

  // Stablecoins
  USDT: 'Stablecoins', USDC: 'Stablecoins', DAI: 'Stablecoins', FDUSD: 'Stablecoins',
  USDE: 'Stablecoins', PYUSD: 'Stablecoins', TUSD: 'Stablecoins', USDS: 'Stablecoins',
  USDG: 'Stablecoins', BUSD: 'Stablecoins', GHO: 'Stablecoins', USDD: 'Stablecoins',

  // Payments
  XRP: 'Payments', XLM: 'Payments', XCN: 'Payments', TEL: 'Payments',

  // DePIN & Storage
  FIL: 'DePIN & Storage', AR: 'DePIN & Storage', HNT: 'DePIN & Storage',
  IOTX: 'DePIN & Storage', MOBILE: 'DePIN & Storage', STORJ: 'DePIN & Storage',

  // Gaming
  GALA: 'Gaming', AXS: 'Gaming', SAND: 'Gaming', MANA: 'Gaming', BEAM: 'Gaming',
  RON: 'Gaming', PRIME: 'Gaming', PIXEL: 'Gaming', ILV: 'Gaming', ENJ: 'Gaming',
  NOT: 'Gaming', DOGS: 'Gaming',

  // Infrastructure & Oracles
  LINK: 'Infrastructure', PYTH: 'Infrastructure', BAND: 'Infrastructure',
  API3: 'Infrastructure', ZRO: 'Infrastructure', W: 'Infrastructure',
};

/**
 * Formats large market caps and volumes in the exact TradingView compact style
 * (e.g. 1.7 T, 328.44 B, 69 B, 20.09 M, 21 M, 100 B).
 */
export function formatTvCompact(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val) || val <= 0) return '—';
  let num: number;
  let unit = '';
  if (val >= 1e12) {
    num = val / 1e12;
    unit = ' T';
  } else if (val >= 1e9) {
    num = val / 1e9;
    unit = ' B';
  } else if (val >= 1e6) {
    num = val / 1e6;
    unit = ' M';
  } else if (val >= 1e3) {
    num = val / 1e3;
    unit = ' K';
  } else {
    return val.toFixed(2);
  }

  const str = num.toFixed(2);
  const trimmed = str.replace(/\.00$/, '').replace(/(\.[0-9]*[1-9])0$/, '$1');
  return trimmed + unit;
}

/**
 * Formats crypto prices accurately across high and low magnitudes without trailing zeroes.
 */
export function formatCryptoScreenerPrice(price: number | null | undefined): string {
  if (price == null || !Number.isFinite(price) || price <= 0) return '—';
  if (price >= 1000) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  if (price >= 1) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 5 });
  }
  if (price >= 0.0001) {
    const formatted = price.toFixed(8);
    return formatted.replace(/0+$/, '').replace(/\.$/, '');
  }
  return price.toFixed(8);
}

/**
 * Formats price change percentage with sign and semantic color classes.
 */
export function formatCryptoPercent(
  val: number | null | undefined,
  withSign = true,
): { text: string; color: string } {
  if (val == null || !Number.isFinite(val)) return { text: '—', color: 'text-text-muted' };
  const sign = val > 0 && withSign ? '+' : '';
  const text = `${sign}${val.toFixed(2)}%`;
  const color =
    val > 0
      ? 'text-emerald-400 font-semibold'
      : val < 0
        ? 'text-rose-400 font-semibold'
        : 'text-text-muted';
  return { text, color };
}
