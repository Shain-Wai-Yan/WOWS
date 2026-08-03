/**
 * Live execution prices for the paper-trading engine. Stocks reuse the existing
 * Yahoo v8 quote helper; crypto maps the ticker to Yahoo's `-USD` pair.
 */
import { getStockQuote } from '@/lib/actions/finnhub.actions';
import { averageVolume } from '@/lib/alerts/engine';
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

export interface VolumeStats {
  /** Most recent session's traded volume. */
  volume: number;
  /** Mean of the prior sessions — see `averageVolume` in `lib/alerts/engine`. */
  averageVolume: number;
}

/**
 * Today's volume against its own recent baseline, for volume-spike alerts.
 *
 * A separate fetch from `getQuotesForSymbols` rather than a widened one.
 * `getStockQuote` asks Yahoo for `range=1d`, which carries today's volume and
 * no history at all, so there is nothing to compare against; this asks for
 * three months of daily bars instead. Keeping them apart means the every-minute
 * price sweep is not made three times heavier to serve a condition most alerts
 * do not use — only symbols with a volume-spike alert pay for this.
 *
 * Cached for five minutes, not the usual sixty seconds: a twenty-day average
 * does not meaningfully move within a session, and the alert cron runs every
 * minute against the same symbols.
 *
 * **Today's bar is partial while the session is open.** Cumulative volume at
 * 10am is being compared against twenty *full* days, so the ratio starts near
 * zero and climbs all day — a genuine 3× session will not read as 3× until late
 * in it. That is the conservative direction (no false alarms on a quiet
 * morning) but it does mean these alerts fire late rather than early, and a
 * threshold set from a mid-morning reading will be far too low.
 */
export async function getVolumeStats(
  items: { symbol: string; assetType: AssetType }[],
): Promise<Record<string, VolumeStats>> {
  const unique = new Map<string, AssetType>();
  for (const it of items) if (!unique.has(it.symbol)) unique.set(it.symbol, it.assetType);

  const entries = await Promise.all(
    Array.from(unique.entries()).map(async ([symbol, assetType]) => {
      const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=3mo`;
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          next: { revalidate: 300 },
        });
        if (!res.ok) return [symbol, null] as const;

        const data = await res.json();
        const series: (number | null)[] | undefined =
          data?.chart?.result?.[0]?.indicators?.quote?.[0]?.volume;
        if (!Array.isArray(series) || series.length === 0) return [symbol, null] as const;

        const volume = series[series.length - 1];
        const average = averageVolume(series);
        if (typeof volume !== 'number' || volume <= 0 || average == null) return [symbol, null] as const;

        return [symbol, { volume, averageVolume: average }] as const;
      } catch {
        return [symbol, null] as const;
      }
    }),
  );

  const map: Record<string, VolumeStats> = {};
  for (const [symbol, stats] of entries) if (stats) map[symbol] = stats;
  return map;
}
