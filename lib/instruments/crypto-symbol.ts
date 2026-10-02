const CRYPTO_PAIR = /^([\p{L}\p{N}]+)[-/_](USD|USDT|USDC|FDUSD|BUSD|TUSD|DAI|PYUSD|USDE|EUR|GBP|AUD|CAD|CHF|JPY|KRW|TRY)$|^([\p{L}\p{N}]+)(USDT|USDC|FDUSD|BUSD|TUSD|DAI|PYUSD|USDE|USD|EUR|GBP|AUD|CAD|CHF|JPY|KRW|TRY)$/iu;

/**
 * Yahoo appends a numeric id to a crypto ticker when two assets claim the same
 * one — `HYPE32196-USD`, `TON11419-USD`. Four digits or more, because a short
 * trailing digit is usually part of the name itself: `USDT0` is a real token
 * and is not USDT.
 */
const COLLISION_ID = /\d{4,}$/;

export interface CryptoParts {
    /** The asset ticker with any collision id removed, e.g. `HYPE`. */
    base: string;
    /** The quote currency, e.g. `USD`. */
    quote: string;
}
export function parseCryptoSymbol(symbol: string): CryptoParts | null {
    if (!symbol) return null;
    let decoded = symbol;
    try {
        decoded = decodeURIComponent(symbol);
    } catch {}
    const raw = decoded.includes(':') ? decoded.split(':')[1] : decoded;
    const match = CRYPTO_PAIR.exec(raw.trim().toUpperCase());
    if (!match) return null;

    const base = (match[1] || match[3]).replace(COLLISION_ID, '');
    if (!base) return null;

    return { base, quote: match[2] || match[4] };
}

export const KNOWN_CRYPTO_BASES = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'TRX', 'LINK', 'AVAX',
  'SUI', 'APT', 'NEAR', 'DOT', 'KAS', 'SEI', 'HBAR', 'ALGO', 'FTM', 'TON',
  'ATOM', 'ICP', 'ETC', 'BCH', 'LTC', 'XTZ', 'ZEC', 'XMR', 'HYPE', 'TIA',
  'INJ', 'MON', 'KAVA', 'UNI', 'AAVE', 'RAY', 'KMNO', 'FF', 'PENDLE', 'ENA',
  'JUP', 'MKR', 'CRV', 'LDO', 'SNX', 'COMP', 'GMX', 'DYDX', 'RUNE', 'CAKE',
  'CVX', 'BAL', 'SUSHI', '1INCH', 'JTO', 'MORPHO', 'SHIB', 'PEPE', 'WIF',
  'BONK', 'FLOKI', 'BRETT', 'POPCAT', 'MEW', 'BOME', 'MOG', 'NEIRO', 'TURBO',
  'BABYDOGE', 'PENGU', 'TRUMP', 'SPX', 'FARTCOIN', 'GOAT', 'MOODENG', 'ACT',
  'PNUT', 'RENDER', 'FET', 'TAO', 'GRT', 'ATH', 'TRAC', 'AKT', 'WLD', 'ARKM',
  'GLM', 'THETA', 'NOS', 'IO', 'VIRTUAL', 'AI16Z', 'ARB', 'OP', 'POL',
  'MATIC', 'STX', 'STRK', 'BLAST', 'MANTA', 'METIS', 'ZK', 'IMX', 'MNT',
  'SCROLL', 'LINEA', 'USDT', 'USDC', 'DAI', 'FDUSD', 'USDE', 'PYUSD', 'TUSD',
  'USDS', 'USDG', 'BUSD', 'GHO', 'USDD', 'XLM', 'XCN', 'TEL', 'FIL', 'AR',
  'HNT', 'IOTX', 'MOBILE', 'STORJ', 'GALA', 'AXS', 'SAND', 'MANA', 'BEAM',
  'RON', 'PRIME', 'PIXEL', 'ILV', 'ENJ', 'NOT', 'DOGS', 'PYTH', 'BAND',
  'API3', 'ZRO', 'W', 'WETH', 'WBTC', 'STETH', 'CBETH', 'AETHUSDT', 'CBBTC',
]);

/**
 * Returns true if the symbol is a known crypto ticker, trading pair, or stablecoin.
 */
export function isCryptoAsset(symbol: string): boolean {
  if (!symbol) return false;
  let decoded = symbol;
  try {
    decoded = decodeURIComponent(symbol);
  } catch {}
  const clean = decoded.trim().toUpperCase();
  const raw = clean.includes(':') ? clean.split(':')[1] : clean;
  if (raw.endsWith('=F')) return false; // Futures are never crypto
  if (parseCryptoSymbol(raw) !== null) return true;
  if (raw.endsWith('USDT') || raw.endsWith('USDC') || raw.endsWith('FDUSD')) return true;
  if (raw === 'USDC' || raw === 'USDT' || raw === 'DAI' || raw === 'FDUSD') return true;
  return KNOWN_CRYPTO_BASES.has(raw);
}

/**
 * Extracts the base asset ticker (e.g. BTC from BTC-USDT, BTC, or BTCUSD).
 */
export function getCryptoBase(symbol: string): string | null {
  if (!symbol) return null;
  let decoded = symbol;
  try {
    decoded = decodeURIComponent(symbol);
  } catch {}
  const clean = decoded.trim().toUpperCase();
  const raw = clean.includes(':') ? clean.split(':')[1] : clean;
  if (raw.endsWith('=F')) return null;

  const stripped = raw.replace(/[-/_]/g, '');
  // A bare known asset can itself end in a quote-looking suffix (TUSD,
  // PYUSD, BUSD). Resolve exact asset identities before parsing joined pairs.
  if (KNOWN_CRYPTO_BASES.has(stripped)) return stripped;

  const crypto = parseCryptoSymbol(raw);
  if (crypto) return crypto.base;

  if (stripped === 'USDC' || stripped === 'USDT' || stripped === 'DAI' || stripped === 'FDUSD') {
    return stripped;
  }
  if (stripped.length > 4 && stripped.endsWith('USDT')) {
    return stripped.slice(0, -4);
  }
  if (stripped.length > 4 && stripped.endsWith('USDC')) {
    return stripped.slice(0, -4);
  }
  if (stripped.length > 3 && stripped.endsWith('USD')) {
    const candidate = stripped.slice(0, -3);
    if (KNOWN_CRYPTO_BASES.has(candidate)) return candidate;
  }
  if (KNOWN_CRYPTO_BASES.has(stripped)) {
    return stripped;
  }
  return null;
}

/**
 * Normalizes a crypto symbol into its canonical dash pair format, e.g. "BTC-USDT".
 */
export function getCryptoPair(symbol: string, defaultQuote = 'USDT'): string | null {
  const base = getCryptoBase(symbol);
  if (!base) return null;
  const crypto = parseCryptoSymbol(symbol);
  const quote = crypto?.quote || defaultQuote;
  return `${base}-${quote}`;
}

/**
 * Compares two ticker strings and returns true if they refer to the same crypto asset
 * (e.g. "BTC" and "BTC-USDT", or "SOL-USDT" and "SOL").
 */
export function areSameCryptoAsset(a: string, b: string): boolean {
  if (!a || !b) return false;
  const aNorm = a.trim().toUpperCase();
  const bNorm = b.trim().toUpperCase();
  if (aNorm === bNorm) return true;
  const aBase = getCryptoBase(a);
  const bBase = getCryptoBase(b);
  if (aBase && bBase && aBase === bBase) return true;
  return false;
}
