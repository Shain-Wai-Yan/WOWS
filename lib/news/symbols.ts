import { displaySymbol } from "@/lib/symbol-logo";
import { parseCryptoSymbol } from "@/lib/instruments/crypto-symbol";
import { formatForTVWidgets } from "@/lib/seo/symbol-format";

/** Converts app symbols into TradingView's exchange:name format. */
export function toTradingViewNewsSymbol(raw: string): string | null {
  const symbol = raw.trim().toUpperCase();
  if (!symbol) return null;

  const crypto = parseCryptoSymbol(symbol);
  if (crypto) {
    // The chart datafeed uses Coinbase for USD crypto pairs and Binance for
    // USDT pairs. Keeping the fallback on the same venue avoids asking
    // TradingView for a pair that does not exist on Binance (for example
    // BINANCE:BTCUSD).
    const exchange = crypto.quote === "USD" ? "COINBASE" : "BINANCE";
    return `${exchange}:${crypto.base}${crypto.quote}`;
  }

  const tvFormat = formatForTVWidgets(symbol);
  if (!tvFormat.includes(':')) {
    if (symbol.includes('.')) return null;
    return /^[A-Z][A-Z0-9.\-=]{0,14}$/.test(symbol) ? `NASDAQ:${tvFormat}` : null;
  }
  return tvFormat;
}

export function newsSymbolLabel(symbol: string): string {
  return displaySymbol(symbol);
}
