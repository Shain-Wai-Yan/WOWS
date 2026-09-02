/**
 * Fast-path execution prices for the trading engine, served from the stream
 * worker's in-memory cache of live ticks — see
 * services/stream-worker/src/quote-cache.ts.
 *
 * Strictly optional and fail-open: a speed optimization for whatever subset of
 * traffic the worker happens to already be streaming (typically: symbols
 * someone has open in a chart or on their watchlist right now), never a
 * dependency. `STREAM_WORKER_URL` unset (the default), a timeout, a network
 * error, or the worker being down entirely all resolve the same way — an empty
 * result — and every caller in lib/paper-trading/pricing.ts falls straight
 * through to the Yahoo path it always used, unchanged.
 *
 * Deliberately does not carry `changePercent` — the worker only ever sees a
 * trade price, never a session's reference/previous-close, so it has no way to
 * compute one. That is why this is wired into `getExecutionPrice` and
 * `getPricesForSymbols` (pure price) and *not* `getQuotesForSymbols`, whose
 * callers (the alert engine) need `changePercent` alongside the price and
 * would get it wrong, not just miss an optimization, if this tried to answer
 * for it.
 */

/**
 * Short and non-negotiable: this runs inside a once-a-minute cron sweep across
 * every symbol with an open position or order, and a slow or hanging worker
 * must never be the reason that sweep is late.
 */
const LIVE_QUOTE_TIMEOUT_MS = 400;

export interface LiveQuote {
  price: number;
  timeMs: number;
}

function workerUrl(): string {
  // The private server-only name wins in production. Local development already
  // configures the public stream URL for charts, so reuse it when the private
  // alias is absent instead of silently disabling this fast path.
  return (process.env.STREAM_WORKER_URL ?? process.env.NEXT_PUBLIC_STREAM_URL ?? '').replace(/\/$/, '');
}

/**
 * One batched request covering every symbol in `symbols` — never one request
 * per symbol. Every caller here already collects a full cron sweep's worth of
 * distinct symbols before asking, and the whole point is that this costs one
 * round trip regardless of how many of them there are.
 *
 * A symbol absent from the result is exactly a cache miss — the worker either
 * is not currently streaming it or has not seen a fresh enough tick for it —
 * and the caller should fall through to Yahoo for it precisely as it always
 * has. This function never distinguishes "unreachable," "timed out," and
 * "no fresh tick": all three are the same fallback decision from the caller's
 * side, so there is nothing to gain from telling them apart here.
 */
export async function getLiveQuotes(symbols: string[]): Promise<Record<string, LiveQuote>> {
  const base = workerUrl();
  if (!base || symbols.length === 0) return {};

  try {
    const url = `${base}/quote?symbols=${encodeURIComponent(symbols.join(','))}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(LIVE_QUOTE_TIMEOUT_MS) });
    if (!res.ok) return {};

    const data = await res.json();
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

/**
 * The one decision every caller in pricing.ts makes: a live price if the
 * cache has a valid one, otherwise whatever `fallback` (Yahoo) returns.
 *
 * Pulled out as a pure function, with `fallback` passed in rather than called
 * directly, specifically so it is testable on its own. `pricing.ts` transitively
 * imports `lib/actions/finnhub.actions.ts`, which depends on `react` and other
 * `../`-aliased modules the Node test runner used by `npm test` cannot resolve
 * without a bundler — this codebase's existing pattern (see lib/udf-datafeed.ts,
 * lib/live-ticks.ts) is to keep the part worth testing free of that dependency
 * rather than to force the whole call chain through it.
 */
export async function resolvePrice(
  ticker: string,
  liveQuotes: Record<string, LiveQuote>,
  fallback: () => Promise<number | null>,
): Promise<number | null> {
  const live = liveQuotes[ticker]?.price;
  if (typeof live === 'number' && live > 0) return live;
  return fallback();
}
