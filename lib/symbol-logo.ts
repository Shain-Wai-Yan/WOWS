import { parseCryptoSymbol, isCryptoAsset, getCryptoBase } from './instruments/crypto-symbol.ts';
import { toNavigationSymbol } from './symbol-navigation.ts';
import { isCryptoVenue } from './market-engine/types.ts';
import { STATIC_LOGO_PATHS } from './static-logos.generated.ts';
export const FUTURES_ETF_MAP: Record<string, string> = {
    '^GSPC': '^GSPC', // S&P 500 index (official S&P 500 mark)
    'SPX': '^GSPC',   // S&P 500 index alias
    '^NDX': '^NDX',   // Nasdaq-100 index (official Nasdaq mark)
    'NDX': '^NDX',    // Nasdaq-100 index alias
    '^DJI': 'DIA',    // Dow Jones index (SPDR)
    'DJI': 'DIA',     // Dow Jones index alias
    'GC=F': 'GLD',    // Gold futures
    'XAUUSD': 'GLD',  // Spot gold
    'SI=F': 'SLV',    // Silver
    'XAGUSD': 'SLV',  // Spot silver
    'CL=F': 'USO',    // Crude Oil
    'USOIL': 'USO',   // WTI crude oil
    'BZ=F': 'BNO',    // Brent Oil
    'UKOIL': 'BNO',   // Brent crude oil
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

// Scope aliases to specific listings so a ticker on another exchange keeps its identity.
const STOCK_LOGO_ALIASES: Readonly<Record<string, string>> = {
    'AAPL.MX': 'AAPL', 'AMZN.MX': 'AMZN', 'GOOGL.MX': 'GOOGL', 'META.MX': 'META',
    'MSFT.MX': 'MSFT', 'NVDA.MX': 'NVDA', 'TSLA.MX': 'TSLA', 'GOOG': 'GOOGL',
    '7203.T': 'TM', '6758.T': 'SONY', '7267.T': 'HMC', '7201.T': 'NSANY', '7974.T': 'NTDOY',
    '2330.TW': 'TSM', '3711.TW': 'ASX', '0700.HK': 'TCEHY', '700.HK': 'TCEHY', '9988.HK': 'BABA',
    '1810.HK': 'XIACY', '1211.HK': 'BYDDY', '002594.SZ': 'BYDDY', '0992.HK': 'LNVGY',
    '992.HK': 'LNVGY', 'ASML.AS': 'ASML', 'SAP.DE': 'SAP', 'BMW.DE': 'BMWYY',
    'VOW3.DE': 'VWAGY', 'VOW.DE': 'VWAGY', 'RACE.MI': 'RACE', 'SHEL.L': 'SHEL',
    'HSBA.L': 'HSBC', 'ULVR.L': 'UL', 'RMS.PA': 'HESAY', 'INFY.NS': 'INFY',
    'HDFCBANK.NS': 'HDB', 'WIPRO.NS': 'WIT', 'ERIC-B.ST': 'ERIC', 'NOKIA.HE': 'NOK',
    '005930.KS': 'SSNLF',
};
const AMBIGUOUS_STOCK_TICKERS = new Set(['ACT', 'AI', 'AMP', 'DASH', 'SEI', 'TEL', 'W']);
const OTHER_CRYPTO_EXCHANGES = new Set(['COINBASE', 'BITSTAMP', 'BINANCEUS', 'BYBITSPOT']);

function decodeSymbol(symbol: string): string {
    try { return decodeURIComponent(symbol).trim().toUpperCase(); }
    catch { return symbol.trim().toUpperCase(); }
}

function stockSources(symbol: string): string[] {
    const alternate = /^[A-Z]{1,5}[.-][AB]$/.test(symbol)
        ? (symbol.includes('.') ? symbol.replace('.', '-') : symbol.replace('-', '.'))
        : symbol;
    const dashed = /^[A-Z]{1,5}\.[AB]$/.test(symbol) ? symbol.replace('.', '-') : symbol;
    const listing = encodeURIComponent(symbol === 'ASX' || symbol === 'AIR' ? `NYSE:${symbol}` : symbol);
    return [...new Set([
        `https://financialmodelingprep.com/image-stock/${encodeURIComponent(dashed)}.png`,
        `https://api.dharun.dev/v1/stock-logos/${listing}?format=png&size=96&fallback=none`,
        `https://logoapi.sh/ticker/${listing}.svg`,
        `https://assets.parqet.com/logos/symbol/${encodeURIComponent(symbol)}?format=png`,
        ...(alternate !== symbol ? [`https://assets.parqet.com/logos/symbol/${encodeURIComponent(alternate)}?format=png`] : []),
        ...(dashed !== symbol ? [`https://assets.parqet.com/logos/symbol/${encodeURIComponent(dashed)}?format=png`] : []),
    ])];
}

export function identifyLogo(symbol: string, type?: string) {
    const [first, raw] = decodeSymbol(symbol).split(':', 2);
    const exchange = raw ? first : '';
    const s = raw || first;
    const explicitCrypto = type?.toLowerCase() === 'crypto' || isCryptoVenue(exchange.toLowerCase()) || OTHER_CRYPTO_EXCHANGES.has(exchange);
    const mapped = FUTURES_ETF_MAP[s];
    if ((!explicitCrypto || s.endsWith('=F')) && mapped) return { symbol: mapped, type: 'stock' } as const;

    const inferredCrypto = !type && !exchange && !AMBIGUOUS_STOCK_TICKERS.has(s) && (s === 'XBT' || s === 'XDG' || isCryptoAsset(s));
    if (!s.endsWith('=F') && (explicitCrypto || inferredCrypto)) return { symbol: cryptoLogoTicker(s), type: 'crypto' } as const;
    const listing = exchange && !s.includes('.') && !s.endsWith('=F')
        ? toNavigationSymbol({ symbol: s, exchange })
        : s;
    return { symbol: listing, type: 'stock' } as const;
}

export function logoCdnBaseUrl(): string | null {
    const raw = process.env.NEXT_PUBLIC_LOGO_CDN_URL?.trim();
    if (!raw) return null;
    try {
        const parsed = new URL(raw);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    } catch {
        return null;
    }
}

export function staticLogoUrl(symbol: string, type?: string): string | null {
    const cdnBase = logoCdnBaseUrl();
    if (!cdnBase) return null;
    const target = identifyLogo(symbol, type);
    if (!target.symbol) return null;
    const relPath = STATIC_LOGO_PATHS[`${target.type}:${target.symbol}`];
    return relPath ? `${cdnBase}${relPath}` : null;
}

/** Build the dynamic runtime `/api/logo` URL for symbols without a prebuilt static file. */
export function runtimeLogoUrl(symbol: string, type?: string, metadataUrl?: string): string {
    const target = identifyLogo(symbol, type);
    const query = new URLSearchParams({ ...target, v: '7' });
    if (metadataUrl) {
        let source = metadataUrl;
        try {
            // The image proxy fetches and rasterizes the entire file.
            // A fragment cannot affect the bytes returned by the provider.
            const url = new URL(metadataUrl);
            url.hash = '';
            if (url.protocol === 'https:' && metadataUrl.length <= 1024 && url.href.length <= 1024) {
                source = url.href;
            }
        } catch { /* The image proxy handles invalid sources. */ }
        query.set('u', source);
    }
    return `/api/logo?${query}`;
}

/** Share prebuilt static or runtime logo requests across views and normalize crypto pairs to the same asset. */
export function instrumentLogoUrl(symbol: string, type?: string, metadataUrl?: string): string {
    return staticLogoUrl(symbol, type) ?? runtimeLogoUrl(symbol, type, metadataUrl);
}

/** Keep TradingView symbol icons on the same-origin `/api/logo` path with `&placeholder=1` until CDN CORS and fallback are verified. */
export function chartInstrumentLogoUrl(symbol: string, type?: string, metadataUrl?: string): string {
    return `${runtimeLogoUrl(symbol, type, metadataUrl)}&placeholder=1`;
}

export function logoSources(symbol: string, type?: string): string[] {
    const target = identifyLogo(symbol, type);
    if (!target.symbol) return [];
    if (target.type === 'crypto') return getCryptoLogoSources(target.symbol);
    if (target.symbol === '^GSPC') return [
        'https://assets.parqet.com/logos/symbol/%5EGSPC?format=png',
        ...stockSources('SPGI'),
    ];
    if (target.symbol === '^NDX') return [
        ...stockSources('NDAQ'),
        'https://assets.parqet.com/logos/symbol/%5ENDX?format=png',
    ];
    const alias = STOCK_LOGO_ALIASES[target.symbol];
    return alias ? [...stockSources(alias), ...stockSources(target.symbol)] : stockSources(target.symbol);
}

/**
 * Multi-venue high-resolution CDN chain for crypto assets.
 * Walks OKX static assets, SpotHQ 128px icons, Binance asset CDN, and CoinCap.
 */
function cryptoLogoTicker(symbol: string): string {
    const unqualified = decodeSymbol(symbol).split(':').at(-1) ?? '';
    const ticker = getCryptoBase(unqualified) || unqualified.replace(/[-/_]/g, '');
    return ticker === 'XBT' ? 'BTC' : ticker === 'XDG' ? 'DOGE' : ticker;
}

export function getCryptoLogoSources(symbol: string): string[] {
    const base = cryptoLogoTicker(symbol);
    if (!base) return [];
    const lower = encodeURIComponent(base.toLowerCase());
    const upper = encodeURIComponent(base);

    return [
        `https://static.okx.com/cdn/oksupport/asset/currency/icon/${lower}.png`,
        `https://bin.bnbstatic.com/static/images/common/coins/${upper}.png`,
        `https://logoapi.sh/crypto/${upper}.svg`,
        `https://assets.coincap.io/assets/icons/${lower}@2x.png`,
        `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@1a63530be6e374711a8554f31b17e4cb92c25fa5/128/color/${lower}.png`,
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
    let decoded = symbol;
    try {
        decoded = decodeURIComponent(symbol);
    } catch {}
    const crypto = parseCryptoSymbol(decoded);
    return crypto ? `${crypto.base}-${crypto.quote}` : decoded;
}
