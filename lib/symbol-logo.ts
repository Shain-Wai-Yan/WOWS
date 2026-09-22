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
import { parseCryptoSymbol } from './instruments/crypto-symbol.ts';
export const FUTURES_ETF_MAP: Record<string, string> = {
    '^GSPC': 'SPY', // S&P 500 index
    'SPX': 'SPY',   // S&P 500 index alias
    '^NDX': 'QQQ',  // Nasdaq-100 index
    'NDX': 'QQQ',   // Nasdaq-100 index alias
    '^DJI': 'DIA',  // Dow Jones index
    'DJI': 'DIA',   // Dow Jones index alias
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
 * This order is shared by app icons and Advanced Charts. Keeping a single
 * chain prevents the same ticker from showing different artwork in the
 * screener, watchlist, and chart legend.
 */
export function logoSources(symbol: string, type?: string): string[] {
    // Charting Library can qualify symbols as `NASDAQ:AAPL`. Logo providers
    // index the ticker itself, so discard only the exchange prefix while
    // retaining meaningful suffixes such as `.PA`, `.T`, and `=F`.
    const unqualified = symbol.trim().split(":").at(-1) || symbol.trim();
    const s = unqualified.toUpperCase();
    
    if (FUTURES_ETF_MAP[s]) {
        const proxy = FUTURES_ETF_MAP[s];
        return [
            `https://assets.parqet.com/logos/symbol/${proxy}?format=png`,
            `https://financialmodelingprep.com/image-stock/${proxy}.png`,
        ];
    }

    const crypto = parseCryptoSymbol(unqualified);

    if (crypto || type === 'crypto') {
        const base = crypto?.base ?? s.replace(/(?:USDT|USD)$/, '');
        return [
            `https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@1a63530be6e374711a8554f31b17e4cb92c25fa5/32/color/${base.toLowerCase()}.png`,
            `https://assets.coincap.io/assets/icons/${base.toLowerCase()}@2x.png`,
        ];
    }

    const encoded = encodeURIComponent(s);
    return [
        `https://assets.parqet.com/logos/symbol/${encoded}?format=png`,
        `https://financialmodelingprep.com/image-stock/${encoded}.png`,
    ];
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
