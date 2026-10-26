import { detectCryptoVenueAndSymbol } from '../stream/symbols.ts';
import { resolveMarket } from '../market-engine/market-resolver.ts';
import { CRYPTO_VENUES, type CryptoVenue } from '../market-engine/types.ts';

/** Use one explicit identity for history, prefetch and realtime subscriptions. */
export function chartVenueSymbol(symbol: string, selectedVenue?: CryptoVenue): string {
  const info = detectCryptoVenueAndSymbol(symbol);
  if (!info.isCrypto || !info.supportsDirectMarketData) return symbol;
  const venue = selectedVenue ?? info.venue;
  const market = resolveMarket(null, venue, symbol);
  // A venue change can also change quote currency (e.g. Bitvavo EUR → OKX
  // USDT). Do not carry an unsupported quote into the replacement stream.
  const quote = selectedVenue && !CRYPTO_VENUES[venue].preferredQuotes.includes(market.quote)
    ? CRYPTO_VENUES[venue].defaultQuote : market.quote;
  const pair = `${market.base}${quote}`;
  return `${venue.toUpperCase()}:${pair}`;
}
