/**
 * How a raw ticker becomes a logo and a label.
 *
 * Pure and import-free so the test runner can load it directly.
 *
 * The problem this solves: logos were requested as
 * `financialmodelingprep.com/image-stock/{symbol}.png` with the symbol passed
 * straight through. That is correct for equities and wrong for almost every
 * crypto asset, because Yahoo — where our screener data comes from — writes
 * crypto pairs as `BTC-USD` while FMP files them as `BTCUSD`. Only a handful of
 * coins happened to exist under both spellings, so the crypto tab was a column
 * of monogram plates.
 *
 * Measured over the top 50 crypto assets from Yahoo's screener: 2 of 50
 * resolved before, 39 with the pair rewrite, 45 once CoinCap is chained on
 * behind it. The remaining few are wrapped and staked derivatives (aethUSDT,
 * cbBTC) that no free icon set carries, and they fall through to the monogram.
 */

/** Yahoo's convention for a crypto pair: BASE-QUOTE, e.g. `BTC-USD`. Or Binance style: `ETHUSDT` */
const CRYPTO_PAIR = /^([A-Z0-9]+)-(USD|USDT|EUR|GBP)$|^([A-Z0-9]+)(USDT|USD)$/i;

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
    const match = CRYPTO_PAIR.exec(symbol.toUpperCase());
    if (!match) return null;

    const base = (match[1] || match[3]).replace(COLLISION_ID, '');
    if (!base) return null;

    return { base, quote: match[2] || match[4] };
}

export const FUTURES_ETF_MAP: Record<string, string> = {
    'GC=F': 'GLD',  // Gold
    'SI=F': 'SLV',  // Silver
    'CL=F': 'USO',  // Crude Oil
    'BZ=F': 'BNO',  // Brent Oil
    'NG=F': 'UNG',  // Natural Gas
    'HG=F': 'CPER', // Copper
    'ZC=F': 'CORN', // Corn
    'ZW=F': 'WEAT', // Wheat
    'ZS=F': 'SOYB', // Soybeans
    'ES=F': 'SPY',  // S&P 500
    'NQ=F': 'QQQ',  // Nasdaq 100
    'YM=F': 'DIA',  // Dow Jones
    'RTY=F': 'IWM', // Russell 2000
};

/**
 * Ordered logo URLs to try for a symbol. The consumer walks the list on each
 * image error and gives up to a monogram at the end.
 *
 * Equities get one source; there is no second free equity logo CDN worth the
 * extra failed request. Crypto gets two, because the sets they cover barely
 * overlap — CoinCap carries newer tokens FMP has never filed, and FMP carries
 * stablecoins CoinCap skips.
 */
export function logoSources(symbol: string): string[] {
    const s = symbol.toUpperCase();
    
    if (FUTURES_ETF_MAP[s]) {
        return [`https://financialmodelingprep.com/image-stock/${FUTURES_ETF_MAP[s]}.png`];
    }

    const crypto = parseCryptoSymbol(symbol);

    if (crypto) {
        return [
            `https://financialmodelingprep.com/image-stock/${crypto.base}${crypto.quote}.png`,
            `https://assets.coincap.io/assets/icons/${crypto.base.toLowerCase()}@2x.png`,
        ];
    }

    return [`https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol.toUpperCase())}.png`];
}

/**
 * The ticker as a human should read it.
 *
 * Only crypto changes: Yahoo's collision id is machinery, not part of the name,
 * and a movers table reading `HYPE32196-USD` looks broken. The full symbol is
 * still what gets linked and requested — this is presentation only.
 */
export function displaySymbol(symbol: string): string {
    const crypto = parseCryptoSymbol(symbol);
    return crypto ? `${crypto.base}-${crypto.quote}` : symbol;
}

/**
 * Two-letter plate for when every source 404s.
 *
 * Drops the pair suffix and the collision id first, so `HYPE32196-USD` reads
 * "HY" rather than a slice of machinery.
 */
export function monogram(symbol: string): string {
    const crypto = parseCryptoSymbol(symbol);
    const base = crypto ? crypto.base : symbol.split(/[-.]/)[0] || symbol;
    return base.slice(0, 2).toUpperCase();
}
