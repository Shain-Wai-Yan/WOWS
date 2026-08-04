/**
 * The most recent tick seen for every symbol currently being streamed.
 *
 * Kept independently of `pending` (the per-flush SSE buffer in index.ts) because
 * it serves a different reader on a different clock: the app server's `/quote`
 * fast-path (see lib/paper-trading/pricing.ts) can ask "what's the last price we
 * saw for AAPL" at any moment, without racing — or being cleared by — the
 * browser-facing flush cycle.
 *
 * Bounded by entry count rather than left to grow. The bound matters for two
 * reasons the original "capped by pool capacity" reasoning missed: crypto is
 * not capped by `keys * SYMBOLS_PER_SHARD` at all (it goes to Binance, which
 * spends no Finnhub slot), and entries are recorded unconditionally — including
 * for a symbol whose last watcher has already left — so the live set is a
 * high-water mark over the process's whole uptime, not a snapshot of what is
 * currently subscribed.
 *
 * Eviction is least-recently-ticked: `record` reinserts, which moves a symbol
 * to the end of the Map's insertion order, so the oldest entry is always the
 * one at the front. Staleness on read is still the caller's `maxAgeMs` in
 * `get` — this only stops the map itself from growing without limit.
 */
import type { Tick } from './upstream.ts';

/**
 * Comfortably above any realistic live symbol set — three Finnhub keys is 150
 * equity slots, and crypto adds a handful — so eviction is a backstop against
 * unbounded growth over a long uptime, not something hit in normal operation.
 */
const MAX_ENTRIES = 2_000;

export class QuoteCache {
  private readonly ticks = new Map<string, Tick>();

  record(tick: Tick): void {
    // Delete first so the re-insert lands at the end: a plain `set` on an
    // existing key keeps its original position, which would make eviction
    // order first-seen rather than least-recently-ticked.
    this.ticks.delete(tick.symbol);
    this.ticks.set(tick.symbol, tick);

    while (this.ticks.size > MAX_ENTRIES) {
      const oldest = this.ticks.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.ticks.delete(oldest);
    }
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
