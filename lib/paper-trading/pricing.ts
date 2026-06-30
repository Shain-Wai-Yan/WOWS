/**
 * Live execution prices for the paper-trading engine. Stocks reuse the existing
 * Yahoo v8 quote helper; crypto maps the ticker to Yahoo's `-USD` pair.
 */
import { getStockQuote } from '@/lib/actions/finnhub.actions';
import type { AssetType } from '@/lib/paper-trading/engine';

/** Normalize a crypto ticker to Yahoo's `<BASE>-USD` form (BTC, BTCUSDT, BINANCE:BTCUSDT → BTC-USD). */
function toYahooCrypto(symbol: string): string {
  let t = symbol.toUpperCase().trim().replace(/^(BINANCE|BITSTAMP|COINBASE):/g, '');
  if (t.endsWith('USDT')) t = t.slice(0, -4);
  if (!t.includes('-')) t = `${t}-USD`;
  return t;
}

/** Current live price for a single symbol, or null if unavailable. */
export async function getExecutionPrice(symbol: string, assetType: AssetType): Promise<number | null> {
  const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
  try {
    const quote = await getStockQuote(ticker);
    const price = quote?.price;
    return typeof price === 'number' && price > 0 ? price : null;
  } catch {
    return null;
  }
}

export interface SymbolQuote {
  price: number;
  changePercent: number;
}

/** Batch live price + today's % change for many positions; map keyed by stored symbol. */
export async function getQuotesForSymbols(
  items: { symbol: string; assetType: AssetType }[],
): Promise<Record<string, SymbolQuote>> {
  const unique = new Map<string, AssetType>();
  for (const it of items) if (!unique.has(it.symbol)) unique.set(it.symbol, it.assetType);

  const entries = await Promise.all(
    Array.from(unique.entries()).map(async ([symbol, assetType]) => {
      const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
      try {
        const quote = await getStockQuote(ticker);
        const price = quote?.price;
        if (typeof price === 'number' && price > 0) {
          return [symbol, { price, changePercent: Number(quote?.changePercent) || 0 }] as const;
        }
      } catch {
        /* skip */
      }
      return [symbol, null] as const;
    }),
  );

  const map: Record<string, SymbolQuote> = {};
  for (const [symbol, q] of entries) if (q) map[symbol] = q;
  return map;
}

/**
 * Batch live prices for many positions/orders. Dedupes by symbol and returns a
 * map keyed by the *original* stored symbol so it lines up with positions.
 */
export async function getPricesForSymbols(
  items: { symbol: string; assetType: AssetType }[],
): Promise<Record<string, number>> {
  const unique = new Map<string, AssetType>();
  for (const it of items) if (!unique.has(it.symbol)) unique.set(it.symbol, it.assetType);

  const entries = await Promise.all(
    Array.from(unique.entries()).map(async ([symbol, assetType]) => {
      const price = await getExecutionPrice(symbol, assetType);
      return [symbol, price] as const;
    }),
  );

  const map: Record<string, number> = {};
  for (const [symbol, price] of entries) if (price != null) map[symbol] = price;
  return map;
}
