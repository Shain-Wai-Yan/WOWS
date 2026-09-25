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
    '^GSPC': '^GSPC', // S&P 500 index (official S&P 500 mark)
    'SPX': '^GSPC',   // S&P 500 index alias
    '^NDX': '^NDX',   // Nasdaq-100 index (official Nasdaq mark)
    'NDX': '^NDX',    // Nasdaq-100 index alias
    '^DJI': 'DIA',    // Dow Jones index (SPDR)
    'DJI': 'DIA',     // Dow Jones index alias
    'GC=F': 'GC=F',   // Gold futures (dedicated gold mark)
    'SI=F': 'SLV',    // Silver
    'CL=F': 'USO',    // Crude Oil
    'BZ=F': 'BNO',    // Brent Oil
    'NG=F': 'UNG',    // Natural Gas
    'HG=F': 'CPER',   // Copper
    'ZC=F': 'CORN',   // Corn
    'ZW=F': 'WEAT',   // Wheat
    'ZS=F': 'SOYB',   // Soybeans
    'ES=F': '^GSPC',  // S&P 500
    'NQ=F': '^NDX',   // Nasdaq 100
    'YM=F': 'DIA',    // Dow Jones
    'RTY=F': 'IWM',   // Russell 2000
};

/**
 * Ordered logo URLs to try for a symbol. The consumer walks the list on each
 * image error and gives up to a monogram at the end.
 *
 * This order is shared by app icons and Advanced Charts. Keeping a single
 * chain prevents the same ticker from showing different artwork in the
 * screener, watchlist, and chart legend.
 */
const TRADINGVIEW_GOLD_BARS_DATA_URI =
    'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxOCAxOCIgd2lkdGg9IjE4IiBoZWlnaHQ9IjE4Ij48cGF0aCBkPSJNMCAwaDE4djE4SDBWMHoiIGZpbGw9IiNENjlBMDAiLz48cGF0aCBkPSJNNC4xNTYgOWEuMjYuMjYgMCAwMC0uMjE3LjEwN0wyLjIxNSAxMS42OGMtLjA5Ni4xNDMuMDI0LjMyLjIxNy4zMmg2LjEzNWMuMTkzIDAgLjMxMy0uMTc3LjIxNy0uMzJMNy4wNiA5LjEwN0EuMjYuMjYgMCAwMDYuODQzIDlINC4xNTZ6bTcgMGEuMjYuMjYgMCAwMC0uMjE3LjEwN0w5LjIxNSAxMS42OGMtLjA5Ni4xNDMuMDI0LjMyLjIxNy4zMmg2LjEzNmMuMTkyIDAgLjMxMi0uMTc3LjIxNi0uMzJMMTQuMDYgOS4xMDdBLjI2LjI2IDAgMDAxMy44NDMgOWgtMi42ODd6bS0zLjUtNGEuMjYuMjYgMCAwMC0uMjE3LjEwN0w1LjcxNSA3LjY4Yy0uMDk2LjE0My4wMjQuMzIuMjE3LjMyaDYuMTM2Yy4xOTIgMCAuMzEyLS4xNzcuMjE2LS4zMkwxMC41NiA1LjEwN0EuMjYuMjYgMCAwMDEwLjM0MyA1SDcuNjU2eiIgZmlsbD0iI2ZmZiIvPjwvc3ZnPg==';

export function logoSources(symbol: string, type?: string): string[] {
    // Charting Library can qualify symbols as `NASDAQ:AAPL`. Logo providers
    // index the ticker itself, so discard only the exchange prefix while
    // retaining meaningful suffixes such as `.PA`, `.T`, and `=F`.
    const unqualified = symbol.trim().split(":").at(-1) || symbol.trim();
    const s = unqualified.toUpperCase();
    
    if (FUTURES_ETF_MAP[s]) {
        const proxy = FUTURES_ETF_MAP[s];
        const encodedProxy = encodeURIComponent(proxy);
        if (proxy === '^GSPC') {
            return [
                `https://assets.parqet.com/logos/symbol/${encodedProxy}?format=png`,
                `https://assets.parqet.com/logos/symbol/SPGI?format=png`,
                `https://financialmodelingprep.com/image-stock/SPGI.png`,
            ];
        }
        if (proxy === '^NDX') {
            return [
                `https://financialmodelingprep.com/image-stock/NDAQ.png`,
                `https://assets.parqet.com/logos/symbol/${encodedProxy}?format=png`,
                `https://assets.parqet.com/logos/symbol/NDAQ?format=png`,
            ];
        }
        if (proxy === 'GC=F') {
            return [
                TRADINGVIEW_GOLD_BARS_DATA_URI,
                'https://assets.parqet.com/logos/symbol/GLD?format=png',
                'https://financialmodelingprep.com/image-stock/GLD.png',
            ];
        }
        return [
            `https://assets.parqet.com/logos/symbol/${encodedProxy}?format=png`,
            `https://financialmodelingprep.com/image-stock/${encodedProxy}.png`,
        ];
    }

    const crypto = parseCryptoSymbol(unqualified);

    // A stale upstream asset type must not turn an unrecognised futures symbol
    // into a crypto ticker. Unknown futures can still use the equity providers
    // and then fall back to the shared monogram.
    if (crypto || (type === 'crypto' && !s.endsWith('=F')) || s.endsWith('USDT') || s.endsWith('USDC') || s === 'USDC' || s === 'USDT') {
        let base = crypto?.base;
        if (!base) {
            if (s === 'USDC' || s === 'USDT' || s === 'DAI' || s === 'FDUSD') {
                base = s;
            } else if (s.length > 4 && s.endsWith('USDT')) {
                base = s.slice(0, -4);
            } else if (s.length > 4 && s.endsWith('USDC')) {
                base = s.slice(0, -4);
            } else if (s.length > 3 && s.endsWith('USD')) {
                base = s.slice(0, -3);
            } else {
                base = s;
            }
        }
        const lower = base.toLowerCase();
        return [
            `https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@1a63530be6e374711a8554f31b17e4cb92c25fa5/32/color/${lower}.png`,
            `https://assets.coincap.io/assets/icons/${lower}@2x.png`,
        ];
    }

    const encoded = encodeURIComponent(s);
    return [
        `https://assets.parqet.com/logos/symbol/${encoded}?format=png`,
        `https://financialmodelingprep.com/image-stock/${encoded}.png`,
    ];
}

/**
 * Multi-venue high-resolution CDN chain for crypto assets.
 * Walks OKX static assets, SpotHQ 128px icons, Binance asset CDN, and CoinCap.
 */
export function getCryptoLogoSources(symbol: string): string[] {
    const unqualified = symbol.trim().split(":").at(-1) || symbol.trim();
    const crypto = parseCryptoSymbol(unqualified);
    const s = unqualified.toUpperCase().replace(/[-/_]/g, '');
    let base = crypto?.base;
    if (!base) {
        if (s === 'USDC' || s === 'USDT' || s === 'DAI' || s === 'FDUSD') {
            base = s;
        } else if (s.length > 4 && s.endsWith('USDT')) {
            base = s.slice(0, -4);
        } else if (s.length > 4 && s.endsWith('USDC')) {
            base = s.slice(0, -4);
        } else if (s.length > 3 && s.endsWith('USD')) {
            base = s.slice(0, -3);
        } else {
            base = s;
        }
    }
    const lower = base.toLowerCase();
    const upper = base.toUpperCase();

    return [
        `https://static.okx.com/cdn/oksupport/asset/currency/icon/${lower}.png`,
        `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${lower}.png`,
        `https://bin.bnbstatic.com/static/images/common/coins/${upper}.png`,
        `https://assets.coincap.io/assets/icons/${lower}@2x.png`,
        `https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@1a63530be6e374711a8554f31b17e4cb92c25fa5/32/color/${lower}.png`,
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
    let base = crypto ? crypto.base : '';
    if (!base) {
        const clean = symbol.trim().replace(/^.*:/, '').replace(/[-/_]/g, '');
        if (clean === 'USDC' || clean === 'USDT') {
            base = clean;
        } else {
            base = symbol.split(/[-.]/)[0]?.replace(/^[^\w]+/, '') || symbol;
        }
    }
    return (base || symbol).slice(0, 2).toUpperCase();
}
