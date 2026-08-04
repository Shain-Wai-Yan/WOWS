/**
 * The most recent tick seen for every symbol currently being streamed.
 *
 * Kept independently of `pending` (the per-flush SSE buffer in index.ts) because
 * it serves a different reader on a different clock: the app server's `/quote`
 * fast-path (see lib/paper-trading/pricing.ts) can ask "what's the last price we
 * saw for AAPL" at any moment, without racing — or being cleared by — the
 * browser-facing flush cycle.
 *
 * No eviction: a symbol only ever enters this map because some client
 * subscribed to it through the pool, which caps total concurrent symbols at
 * `keys * SYMBOLS_PER_SHARD` (lib/stream/sharding.ts) — already small and
 * bounded by the worker's own capacity, so there is nothing to bound further.
 * Staleness is handled by the caller-supplied `maxAgeMs` in `get`/`getMany`,
 * not by removing entries.
 */
import type { Tick } from './upstream.ts';

export class QuoteCache {
  private readonly ticks = new Map<string, Tick>();

  record(tick: Tick): void {
    this.ticks.set(tick.symbol, tick);
  }

  /**
   * The freshest known tick for `symbol`, or null if there is none or it is
   * older than `maxAgeMs`.
   *
   * `now` is a parameter rather than read internally so the caller — and every
   * test here — controls the clock; a wall-clock read buried in this method
   * would make "just at the boundary" cases unwritable.
   */
  get(symbol: string, now: number, maxAgeMs: number): Tick | null {
    const tick = this.ticks.get(symbol);
    if (!tick) return null;
    return now - tick.timeMs <= maxAgeMs ? tick : null;
  }

  get size(): number {
    return this.ticks.size;
  }
}
