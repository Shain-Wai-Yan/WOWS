const CRYPTO_PAIR = /^([A-Z0-9]+)[-/](USD|USDT|USDC|EUR|GBP|KRW|TRY|FDUSD)$|^([A-Z0-9]+)(USDT|USDC|FDUSD|USD|EUR|KRW|GBP|TRY)$/i;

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
    const raw = symbol.includes(':') ? symbol.split(':')[1] : symbol;
    const match = CRYPTO_PAIR.exec(raw.trim().toUpperCase());
    if (!match) return null;

    const base = (match[1] || match[3]).replace(COLLISION_ID, '');
    if (!base) return null;

    return { base, quote: match[2] || match[4] };
}
