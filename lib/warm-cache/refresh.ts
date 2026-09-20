// Relative, not the `../../` alias, and deliberately so: it keeps this whole
// subtree loadable by plain Node, which is what lets `scripts/warm-bars.mjs`
// fill the store through the same code path the nightly job uses rather than
// through a second copy of it that could drift. Same reasoning as the note in
// lib/live-price-cache.ts about keeping the useful part bundler-free.
import { fetchFromYahoo, mapResolution } from '../providers/yahoo-history.ts';

import { writeSeries } from './store.ts';
import type { WarmPayload } from './window.ts';

/**
 * Refilling the warm store: what the nightly job actually does per symbol.
 *
 * Separate from `lib/inngest/functions.ts` so the job there stays a thin
 * schedule-and-chunk wrapper, and so this can be driven by hand against a few
 * symbols when setting Turso up for the first time.
 */

/** The resolution this cache covers. Everything else stays on the live path. */
export const WARM_RESOLUTION = 'D';

/**
 * How much history each symbol gets.
 *
 * Matched to `initialWindowSeconds('D')` in `lib/udf-datafeed.ts`, which opens a
 * daily chart on two years. Storing exactly the opening view is the point: it
 * makes first paint free, and scrolling past it still pages from the provider
 * as it does today.
 */
const WARM_WINDOW_DAYS = 730;

/** Yahoo calls in flight at once, within one batch. */
const FETCH_CONCURRENCY = 5;

export interface RefreshOutcome {
  symbol: string;
  bars: number;
  ok: boolean;
  error?: string;
}

/**
 * Pulls one symbol's daily window and replaces its stored series.
 *
 * The whole window every time, never an append. Daily bars are not immutable —
 * a split or dividend makes the provider restate every close before it — so a
 * store that only ever adds today's bar drifts wrong on any symbol that splits,
 * silently, with nothing about the chart looking broken. Rewriting the series
 * wholesale means a restatement is picked up on the next run and there is no
 * reconciliation logic to get wrong.
 */
export async function refreshSymbol(symbol: string): Promise<RefreshOutcome> {
  try {
    const to = Math.floor(Date.now() / 1000);
    const from = to - WARM_WINDOW_DAYS * 24 * 3600;

    const bars = await fetchFromYahoo(symbol, mapResolution(WARM_RESOLUTION), from, to, {
      skipCircuitBreaker: true,
    });
    if (bars.length === 0) {
      // Not an error: a delisted or renamed ticker legitimately has nothing.
      // Leaving the existing row untouched is deliberate — stale bars a reader
      // can still reject beat no bars at all.
      return { symbol, bars: 0, ok: false, error: 'no bars returned' };
    }

    const payload: WarmPayload = {
      t: bars.map((b) => b.time),
      o: bars.map((b) => b.open),
      h: bars.map((b) => b.high),
      l: bars.map((b) => b.low),
      c: bars.map((b) => b.close),
      v: bars.map((b) => b.volume),
    };

    await writeSeries(symbol, WARM_RESOLUTION, payload);
    return { symbol, bars: bars.length, ok: true };
  } catch (e) {
    return { symbol, bars: 0, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Refreshes a batch, a few symbols at a time.
 *
 * Bounded concurrency rather than `Promise.all` over the whole batch: this runs
 * against one upstream that everything else in the app also depends on, and
 * twenty-five simultaneous requests from a background job is exactly the shape
 * of traffic that gets an IP throttled. Five keeps a batch quick without the
 * job ever being the heaviest thing hitting Yahoo.
 *
 * Never rejects. One bad ticker in a batch of twenty-five must not lose the
 * other twenty-four, so failures come back as data and the caller reports them.
 */
export async function refreshBatch(symbols: string[]): Promise<RefreshOutcome[]> {
  const results: RefreshOutcome[] = [];

  for (let i = 0; i < symbols.length; i += FETCH_CONCURRENCY) {
    const slice = symbols.slice(i, i + FETCH_CONCURRENCY);
    results.push(...await Promise.all(slice.map(refreshSymbol)));
  }

  return results;
}
