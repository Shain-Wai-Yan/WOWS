export interface InstrumentClassification {
  name: string;
  sector: string;
  kind: 'ETF';
}

/** Fund classifications used when company-profile providers correctly return no industry. */
const ETF_CLASSIFICATIONS: Record<string, InstrumentClassification> = {
  SPY: { name: 'SPDR S&P 500 ETF Trust', sector: 'Large-cap equity ETF', kind: 'ETF' },
  QQQ: { name: 'Invesco QQQ Trust', sector: 'Large-cap growth ETF', kind: 'ETF' },
  IWM: { name: 'iShares Russell 2000 ETF', sector: 'Small-cap equity ETF', kind: 'ETF' },
  DIA: { name: 'SPDR Dow Jones Industrial Average ETF', sector: 'Large-cap equity ETF', kind: 'ETF' },
  GLD: { name: 'SPDR Gold Shares', sector: 'Precious metals ETF', kind: 'ETF' },
  SLV: { name: 'iShares Silver Trust', sector: 'Precious metals ETF', kind: 'ETF' },
  TLT: { name: 'iShares 20+ Year Treasury Bond ETF', sector: 'Sovereign Treasury ETF', kind: 'ETF' },
  IEF: { name: 'iShares 7-10 Year Treasury Bond ETF', sector: 'Sovereign Treasury ETF', kind: 'ETF' },
  XLE: { name: 'Energy Select Sector SPDR Fund', sector: 'Energy equity ETF', kind: 'ETF' },
  XLF: { name: 'Financial Select Sector SPDR Fund', sector: 'Financial equity ETF', kind: 'ETF' },
  XLK: { name: 'Technology Select Sector SPDR Fund', sector: 'Technology equity ETF', kind: 'ETF' },
  XLY: { name: 'Consumer Discretionary Select Sector SPDR Fund', sector: 'Consumer discretionary ETF', kind: 'ETF' },
  USO: { name: 'United States Oil Fund', sector: 'Energy commodity ETF', kind: 'ETF' },
  BNO: { name: 'United States Brent Oil Fund', sector: 'Energy commodity ETF', kind: 'ETF' },
  UNG: { name: 'United States Natural Gas Fund', sector: 'Energy commodity ETF', kind: 'ETF' },
  CPER: { name: 'United States Copper Index Fund', sector: 'Industrial metals ETF', kind: 'ETF' },
  CORN: { name: 'Teucrium Corn Fund', sector: 'Agricultural commodity ETF', kind: 'ETF' },
  WEAT: { name: 'Teucrium Wheat Fund', sector: 'Agricultural commodity ETF', kind: 'ETF' },
  SOYB: { name: 'Teucrium Soybean Fund', sector: 'Agricultural commodity ETF', kind: 'ETF' },
  AIQ: { name: 'Global X Artificial Intelligence & Technology ETF', sector: 'Technology thematic ETF', kind: 'ETF' },
};

export type InstrumentType = 'stock' | 'crypto' | 'future' | 'unknown';

export const KNOWN_CRYPTO_EXCHANGES = new Set([
  'BINANCE', 'COINBASE', 'BITSTAMP', 'KRAKEN', 'CRYPTO', 'OKX', 'BYBIT', 'KUCOIN', 'GATEIO',
]);

export function instrumentClassification(symbol: string): InstrumentClassification | undefined {
  return ETF_CLASSIFICATIONS[symbol.trim().toUpperCase()];
}

/**
 * Authoritative instrument classification:
 * 1. Explicit assetType / hint first.
 * 2. Futures '=F' convention second.
 * 3. Known ETF directory metadata third.
 * 4. Qualified exchange prefixes (e.g. "NASDAQ:USD" -> stock, "BINANCE:BTCUSDT" -> crypto).
 * 5. Unambiguous pair syntax:
 *    - Delimited pairs: e.g. "BTC-USD", "ETH/USD", "SOL-USDT"
 *    - Compact USDT pairs: e.g. "BTCUSDT", "ETHUSDT" (US equities never end in USDT)
 *
 * Ambiguous compact USD symbols (e.g. "BTCUSD", "USD", "AUSD") or bare tickers ("SOL", "LINK")
 * remain 'unknown' unless upstream metadata resolves them.
 */
export function classifyInstrument(
  symbol: string,
  hint?: InstrumentType | string,
): InstrumentType {
  const s = (symbol || '').trim().toUpperCase();

  // Structural invariant: futures ending in =F can NEVER be crypto or stock, regardless of stale hints
  if (s.endsWith('=F')) {
    return 'future';
  }

  if (hint && hint !== 'unknown') {
    if (hint === 'crypto' || hint === 'future' || hint === 'stock') return hint;
  }

  if (!s) return 'unknown';

  const existing = instrumentClassification(s);
  if (existing?.kind === 'ETF') {
    return 'stock';
  }

  if (s.includes(':')) {
    const [exchange] = s.split(':');
    if (KNOWN_CRYPTO_EXCHANGES.has(exchange)) {
      return 'crypto';
    }
    return 'stock';
  }

  if (/^[A-Z0-9]+[-/](USD|USDT|EUR|GBP|BTC)$/.test(s)) {
    return 'crypto';
  }

  if (/^[A-Z0-9]{2,}USDT$/.test(s)) {
    return 'crypto';
  }

  return 'unknown';
}

export function isCryptoTicker(symbol: string, hint?: InstrumentType | string): boolean {
  return classifyInstrument(symbol, hint) === 'crypto';
}

