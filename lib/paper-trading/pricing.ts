import { getStockQuote } from '../../lib/actions/finnhub.actions.ts';
import { getAlpacaSnapshots } from '../../lib/actions/alpaca.actions.ts';
import { getLiveQuotes, resolvePrice } from '../../lib/live-price-cache.ts';
import { averageVolume } from '../../lib/alerts/engine.ts';
import type { AssetType, OrderSide } from '../../lib/paper-trading/engine.ts';
import { normalizeQuote } from '../../lib/paper-trading/currency.ts';
import { mapWithConcurrency } from '../../lib/async/concurrency.ts';
import type { CryptoVenue } from '../market-engine/types.ts';
import { getCryptoBase } from '../instruments/crypto-symbol.ts';
import { getCryptoExecutionQuote } from './crypto-pricing.ts';

const PROVIDER_FALLBACK_CONCURRENCY = 8;

/** Normalize a crypto ticker to Yahoo's `<BASE>-USD` form (BTC, BTCUSDT, BTC-USDT, BINANCE:BTCUSDT → BTC-USD). */
export function toYahooCrypto(symbol: string): string {
  const parsedBase = getCryptoBase(symbol);
  if (parsedBase) return `${parsedBase}-USD`;
  let t = symbol.toUpperCase().trim().replace(/^[A-Z0-9_-]+:/g, '');
  t = t.replace(/[-/]/g, '');
  if (t.endsWith('USDT')) t = t.slice(0, -4);
  else if (t.endsWith('USD')) t = t.slice(0, -3);
  return `${t}-USD`;
}

/**
 * Current live price for a single symbol, or null if unavailable.
 *
 * For crypto:
 * - Queries authoritative exchange REST BBO via getCryptoExecutionQuote.
 * - When fresh === true (market order execution), Yahoo is NEVER used as a fallback
 *   (invariant #2: market fills require a real Bid/Ask).
 * - When fresh === false (valuation / alerts), Yahoo is permitted as a secondary fallback.
 *
 * For stocks:
 * - Checks live-tick cache first before falling back to Yahoo quote helper.
 */
export async function getExecutionPrice(
  symbol: string,
  assetType: AssetType,
  side?: OrderSide,
  venue?: CryptoVenue | 'auto',
  fresh: boolean = false,
): Promise<number | null> {
  if (assetType === 'crypto') {
    const cryptoQuote = await getCryptoExecutionQuote({
      symbol,
      venue,
      side,
      fresh,
    });
    if (cryptoQuote && cryptoQuote.executionPrice > 0) {
      return cryptoQuote.executionPrice;
    }
    // Invariant #2: Never use Yahoo for market-order execution fills!
    if (fresh) {
      return null;
    }
  }

  const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
  // The stream cache contains a raw exchange quote but not its currency/unit
  // metadata. Never use it for an international stock: AZN.L can arrive as
  // 11970 GBp, which must become 119.70 GBP before valuation or FX conversion.
  const live = assetType === 'stock' && symbol.includes('.') ? {} : await getLiveQuotes([ticker]);

  return resolvePrice(ticker, live, async () => {
    try {
      const quote = await getStockQuote(ticker);
      if (!(quote?.price > 0)) return null;
      return assetType === 'stock' ? normalizeQuote(quote.price, quote.currency).priceNative : quote.price;
    } catch {
      return null;
    }
  });
}

export interface SymbolQuote {
  price: number;
  changePercent: number;
  /** Absolute move from the previous regular-session close, when supplied. */
  change?: number;
  /** Current session volume, when the quote provider supplies it. */
  volume?: number;
  dayLow?: number;
  dayHigh?: number;
  currency?: string;
  exchange?: string;
  name?: string;
  /** Timestamp in ms of the last regular market trade or tick */
  timestamp?: number;
}

const quoteTimestampRegistry = new Map<string, number>();

export function recordQuoteTimestamp(symbol: string, timeMs: number): void {
  if (timeMs > 0) quoteTimestampRegistry.set(symbol, timeMs);
}

export function getQuoteTimestamp(symbol: string): number | undefined {
  return quoteTimestampRegistry.get(symbol);
}

/**
 * Batch live price + today's % change for many positions; map keyed by stored
 * symbol.
 *
 * Deliberately does not take the live-tick fast path `getExecutionPrice` and
 * `getPricesForSymbols` do. Those only need a price; this also needs the
 * previous close. US stocks use Alpaca's bulk snapshots, while Yahoo handles
 * unsupported, international and crypto symbols with bounded concurrency.
 */
export async function getQuotesForSymbols(
  items: { symbol: string; assetType: AssetType }[],
): Promise<Record<string, SymbolQuote>> {
  const unique = new Map<string, AssetType>();
  for (const it of items) if (!unique.has(it.symbol)) unique.set(it.symbol, it.assetType);

  const usStocks: string[] = [];
  const otherSymbols: string[] = [];

  for (const [symbol, assetType] of unique.entries()) {
    // US stocks are assetType 'stock' with no Yahoo exchange suffix (like .L, .PA)
    if (
      assetType === 'stock' &&
      !symbol.includes('.') &&
      !symbol.includes('=') &&
      !symbol.startsWith('^')
    ) {
      usStocks.push(symbol);
    } else {
      otherSymbols.push(symbol);
    }
  }

  const map: Record<string, SymbolQuote> = {};

  // 1. Bulk fetch US stocks from Alpaca
  if (usStocks.length > 0) {
    const alpacaResults = await getAlpacaSnapshots(usStocks);
    Object.assign(map, alpacaResults);

    // Route Alpaca misses into the Yahoo fallback
    const missed = usStocks.filter((s) => !alpacaResults[s]);
    otherSymbols.push(...missed);
  }

  // 2. Fetch others (crypto, international) via Yahoo fallback
  if (otherSymbols.length > 0) {
    const entries = await mapWithConcurrency(
      otherSymbols,
      PROVIDER_FALLBACK_CONCURRENCY,
      async (symbol) => {
        const assetType = unique.get(symbol)!;
        const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
        try {
          const quote = await getStockQuote(ticker);
          if (quote?.price > 0) {
            const normalized = normalizeQuote(quote.price, quote.currency);
            const changePercent = Number(quote.changePercent) || 0;
            return [symbol, {
              price: normalized.priceNative,
              change: changePercent > -100
                ? normalized.priceNative - normalized.priceNative / (1 + changePercent / 100)
                : undefined,
              changePercent,
              volume: Number.isFinite(Number(quote.volume)) ? Number(quote.volume) : undefined,
              dayLow: typeof quote.dayLow === 'number' ? quote.dayLow / normalized.minorUnitFactor : undefined,
              dayHigh: typeof quote.dayHigh === 'number' ? quote.dayHigh / normalized.minorUnitFactor : undefined,
              currency: normalized.accountingCurrency,
              timestamp: typeof quote.timestamp === 'number' ? quote.timestamp : undefined,
              exchange: quote.fullExchangeName ? String(quote.fullExchangeName) : undefined,
              name: quote.longName ? String(quote.longName) : undefined,
            }] as const;
          }
        } catch {
          /* skip */
        }
        return [symbol, null] as const;
      },
    );
    for (const [symbol, q] of entries) if (q) map[symbol] = q;
  }

  return map;
}

/**
 * Batch live prices for many positions/orders. Dedupes by symbol and returns a
 * map keyed by the *original* stored symbol so it lines up with positions.
 *
 * This is the paper worker's own call (about every 3 seconds) — the whole reason
 * `getLiveQuotes` batches by design rather than
 * being called once per symbol here: the live-cache check for every distinct
 * symbol in the sweep costs exactly one request to the worker, not one per
 * symbol, however many positions are open across however many accounts.
 */
export async function getPricesForSymbols(
  items: { symbol: string; assetType: AssetType }[],
): Promise<Record<string, number>> {
  const unique = new Map<string, AssetType>();
  for (const it of items) if (!unique.has(it.symbol)) unique.set(it.symbol, it.assetType);

  const tickers = Array.from(unique.entries()).map(
    ([symbol, assetType]) => (assetType === 'crypto' ? toYahooCrypto(symbol) : symbol),
  );
  // Batch check the live-tick cache for everything
  const live = await getLiveQuotes(tickers);

  const map: Record<string, number> = {};
  const missingUsStocks: string[] = [];
  const missingOthers: string[] = [];

  for (const [symbol, assetType] of unique.entries()) {
    const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
    const liveTick = live[ticker];
    const livePrice = liveTick?.price;

    const livePriceIsSafe = assetType === 'crypto' || assetType === 'stock' && !symbol.includes('.');
    if (livePriceIsSafe && typeof livePrice === 'number' && livePrice > 0) {
      map[symbol] = livePrice;
      if (liveTick?.timeMs) recordQuoteTimestamp(symbol, liveTick.timeMs);
    } else {
      // Cache miss -> fallback needed
      if (assetType === 'stock' && !symbol.includes('.')) {
        missingUsStocks.push(symbol);
      } else {
        missingOthers.push(symbol);
      }
    }
  }

  // 1. Bulk fetch missing US stocks from Alpaca
  if (missingUsStocks.length > 0) {
    const alpacaResults = await getAlpacaSnapshots(missingUsStocks);
    for (const [symbol, quote] of Object.entries(alpacaResults)) {
      map[symbol] = quote.price;
      if (quote.timestamp) recordQuoteTimestamp(symbol, quote.timestamp);
    }

    // Route Alpaca misses into the Yahoo fallback
    const stillMissing = missingUsStocks.filter((s) => !alpacaResults[s]);
    missingOthers.push(...stillMissing);
  }

  // 2. Fetch missing others via Yahoo fallback
  if (missingOthers.length > 0) {
    const entries = await mapWithConcurrency(
      missingOthers,
      PROVIDER_FALLBACK_CONCURRENCY,
      async (symbol) => {
        const assetType = unique.get(symbol)!;
        const ticker = assetType === 'crypto' ? toYahooCrypto(symbol) : symbol;
        try {
          const quote = await getStockQuote(ticker);
          if (quote?.price > 0) {
            if (quote.timestamp) recordQuoteTimestamp(symbol, quote.timestamp);
            return [symbol, normalizeQuote(quote.price, quote.currency).priceNative] as const;
          }
          return [symbol, null] as const;
        } catch {
          return [symbol, null] as const;
        }
      },
    );
    for (const [symbol, price] of entries) {
      if (price !== null) map[symbol] = price;
    }
  }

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

  const entries = await mapWithConcurrency(
    Array.from(unique.entries()),
    PROVIDER_FALLBACK_CONCURRENCY,
    async ([symbol, assetType]) => {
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
    },
  );

  const map: Record<string, VolumeStats> = {};
  for (const [symbol, stats] of entries) if (stats) map[symbol] = stats;
  return map;
}
