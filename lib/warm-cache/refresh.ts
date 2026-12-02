// Relative, not the `../../` alias, and deliberately so: it keeps this whole
// subtree loadable by plain Node, which is what lets `scripts/warm-bars.mjs`
// fill the store through the same code path the nightly job uses rather than
// through a second copy of it that could drift. Same reasoning as the note in
// lib/live-price-cache.ts about keeping the useful part bundler-free.
import { fetchFromYahoo, mapResolution } from '../providers/yahoo-history.ts';

import { readRefreshStates, writeRefreshBatch, writeSeries, type WarmRefreshState, type WarmRefreshWrite } from './store.ts';
import { DAY_SECONDS, mergeWarmBars, warmPayload, WARM_OVERLAP_SECONDS, WARM_WINDOW_SECONDS, type WarmBar } from './window.ts';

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
const MAX_DELTAS = 30;
const RECONCILIATION_SLOTS = 21;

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
    const from = to - WARM_WINDOW_SECONDS;

    const bars = await fetchFromYahoo(symbol, mapResolution(WARM_RESOLUTION), from, to, {
      skipCircuitBreaker: true,
    });
    if (bars.length === 0) {
      // Not an error: a delisted or renamed ticker legitimately has nothing.
      // Leaving the existing row untouched is deliberate — stale bars a reader
      // can still reject beat no bars at all.
      return { symbol, bars: 0, ok: false, error: 'no bars returned' };
    }

    await writeSeries(symbol, WARM_RESOLUTION, warmPayload(bars));
    return { symbol, bars: bars.length, ok: true };
  } catch (e) {
    return { symbol, bars: 0, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** A fixed UTC weekday slot keeps retries on the same slice. */
export function warmReconciliationSlice(symbols: string[], timestamp: number): Set<string> {
  const monday = Date.UTC(1970, 0, 5);
  const days = Math.floor((timestamp - monday) / 86_400_000);
  const workday = Math.floor(days / 7) * 5 + Math.min(days % 7, 4);
  const slot = workday % RECONCILIATION_SLOTS;
  return new Set(symbols.filter((_, index) => index % RECONCILIATION_SLOTS === slot));
}

function priceChanged(before: WarmBar, after: WarmBar, tolerance: number): boolean {
  return (['open', 'high', 'low', 'close'] as const).some(field => {
    const a = before[field];
    const b = after[field];
    return Math.abs(a - b) > tolerance * Math.max(Math.abs(a), Math.abs(b));
  });
}

/** @internal Exported for boundary regression tests. */
export function planIncrement(symbol: string, previous: WarmRefreshState, latest: WarmBar[]): WarmRefreshWrite | null {
  // Ignore bars earlier than previous.recent[0] that only appear due to the 1-day DST fetch pad.
  const overlapStart = previous.recent[0]?.time;
  const window = overlapStart !== undefined ? latest.filter(bar => bar.time >= overlapStart) : latest;
  const existing = new Map(previous.recent.map(bar => [bar.time, bar]));
  const incoming = new Set(window.map(bar => bar.time));
  if (!window.length || previous.recent.some(bar => !incoming.has(bar.time))) return null;

  const changes = window.filter(bar => {
    const original = existing.get(bar.time);
    return !original || priceChanged(original, bar, 0) || original.volume !== bar.volume;
  });
  const needsReconciliation = changes.some(bar => {
    const original = existing.get(bar.time);
    return bar.time < previous.lastTime && (!original || priceChanged(original, bar, 1e-4));
  });
  // A fresh full fetch folds corrections into a new base and bounds query work.
  if (needsReconciliation || previous.deltaCount + changes.length >= MAX_DELTAS) return null;
  const recent = mergeWarmBars(previous.recent, changes, window.at(-1)!.time - WARM_OVERLAP_SECONDS);
  return { symbol, previous, kind: 'incremental', changes, recent, deltaCount: previous.deltaCount + changes.length };
}

async function planRefresh(symbol: string, previous: WarmRefreshState | undefined, to: number, forceFull: boolean) {
  const load = (from: number) => fetchFromYahoo(symbol, mapResolution(WARM_RESOLUTION), from, to, { skipCircuitBreaker: true });
  if (previous?.lastTime && to - previous.lastTime <= WARM_OVERLAP_SECONDS && !forceFull) {
    const latest = await load(previous.lastTime - WARM_OVERLAP_SECONDS - DAY_SECONDS);
    const incremental = planIncrement(symbol, previous, latest);
    if (incremental) return incremental;
  }
  const bars = await load(to - WARM_WINDOW_SECONDS);
  if (!bars.length) throw new Error('no bars returned');
  if (previous?.lastTime && bars.at(-1)!.time < previous.lastTime) throw new Error('provider returned older history');
  return { symbol, previous, kind: 'full', bars } satisfies WarmRefreshWrite;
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
 * Individual provider failures are reported alongside successful symbols.
 * Shared store failures reject so the scheduler can retry the chunk.
 */
export async function refreshBatch(
  symbols: string[],
  incremental?: { reconcile: ReadonlySet<string> },
): Promise<RefreshOutcome[]> {
  if (!symbols.length) return [];
  const now = Date.now();
  const states = incremental ? await readRefreshStates(symbols, WARM_RESOLUTION) : null;
  const results: RefreshOutcome[] = [];
  const plans: WarmRefreshWrite[] = [];

  for (let i = 0; i < symbols.length; i += FETCH_CONCURRENCY) {
    const slice = symbols.slice(i, i + FETCH_CONCURRENCY);
    if (!states) {
      results.push(...await Promise.all(slice.map(refreshSymbol)));
      continue;
    }
    await Promise.all(slice.map(async symbol => {
      try {
        plans.push(await planRefresh(symbol, states.get(symbol), Math.floor(now / 1000), incremental!.reconcile.has(symbol)));
      } catch (error) {
        results.push({ symbol, bars: 0, ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    }));
  }

  if (states) {
    const written = await writeRefreshBatch(WARM_RESOLUTION, plans, now);
    for (const plan of plans) {
      const ok = written.has(plan.symbol);
      results.push({ symbol: plan.symbol, bars: ok ? (plan.kind === 'full' ? plan.bars.length : plan.changes.length) : 0, ok,
        ...(ok ? {} : { error: 'series changed during refresh' }) });
    }
  }

  return results;
}
