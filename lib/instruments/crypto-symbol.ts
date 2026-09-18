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
