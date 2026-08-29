import { parseCryptoSymbol, displaySymbol } from "@/lib/symbol-logo";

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

  const exchangeMatch = symbol.match(/^(.+)\.([A-Z]+)$/);
  if (exchangeMatch) {
    const [, name, suffix] = exchangeMatch;
    const exchangeBySuffix: Record<string, string> = {
      PA: "EURONEXT", AS: "EURONEXT", BR: "EURONEXT", LS: "EURONEXT",
      MI: "EURONEXT", OL: "EURONEXT", DE: "XETRA", F: "FWB", L: "LSE",
      VI: "VIE", HK: "HKEX", T: "TSE", TO: "TSX", V: "TSXV", SA: "BOVESPA",
      MX: "BMV", SI: "SGX", SS: "SSE", SZ: "SZSE", JK: "IDX", KS: "KRX",
      TW: "TWSE", TA: "TASE", ST: "STO", NS: "NSE", BO: "BSE", EL: "ATHEN",
      KL: "BURSA", BK: "SET", SW: "SIX", CO: "CPH", HE: "HEL", IC: "ICE",
      AX: "ASX",
    };
    const exchange = exchangeBySuffix[suffix];
    return exchange ? `${exchange}:${name}` : null;
  }

  // A dotted symbol with no known exchange is safer without a fabricated
  // NASDAQ prefix than with one that points to the wrong market.
  if (symbol.includes(".")) return null;
  return /^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol) ? `NASDAQ:${symbol}` : null;
}

export function newsSymbolLabel(symbol: string): string {
  return displaySymbol(symbol);
}
