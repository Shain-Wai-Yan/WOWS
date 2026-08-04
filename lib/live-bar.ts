/**
 * Folds a live trade tick into the bar the chart is currently drawing.
 *
 * Pure, and kept out of the datafeed for the same reason lib/poll-schedule.ts
 * is kept out of its hook: this is the part that has to be right, and it is far
 * easier to prove against a table of cases than through a running chart.
 *
 * Two rules here are not stylistic — they are the difference between a live
 * chart and a wrong one:
 *
 *  1. **Volume is never written.** The free feed carries a single venue: measured
 *     against the consolidated tape it is 2-6% of real volume (AAPL 6.27%,
 *     NVDA 2.33%, TSLA 4.25%). Prices agree to within 0.03%, so the price is
 *     worth streaming and the volume is worth nothing. Volume stays whatever the
 *     60s poll last reported.
 *  2. **New bars are only opened on resolutions that align to the UTC grid.**
 *     See `opensNewBars`.
 */

export interface LiveBar {
  /** Bar open time, epoch ms — the identity the charting library keys on. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Tick {
  price: number;
  /** Trade time, epoch ms. */
  timeMs: number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 3600_000;

/**
 * Whether this resolution's bar boundaries fall on UTC multiples, and so can be
 * computed without knowing the exchange session or its timezone.
 *
 * The US session opens at 9:30 ET, so a boundary only lands on the open when the
 * bar length divides 30 minutes. 1/5/15/30m qualify; 60m does not — hourly bars
 * run 9:30, 10:30, ... which is not a UTC hour boundary, and flooring to one
 * would invent bars half an hour out of step with every bar the poll delivers.
 *
 * For everything else — 60m and up, and D/W/M, where the boundary additionally
 * depends on the exchange calendar — ticks still update the bar the poll has
 * already opened. They just never open one. That keeps the live price correct on
 * a daily chart, which is what a viewer actually wants, without this module
 * needing a session calendar it has no way to be sure of.
 */
export function opensNewBars(resolution: string): boolean {
  // Digits only, deliberately. `parseInt` reads '1D' as 1, which would file a
  // daily chart under the one-minute grid and open a fresh "daily" candle every
  // sixty seconds. UDF spells intraday resolutions as bare minute counts, so
  // anything carrying a suffix is by definition not one.
  if (!/^\d+$/.test(resolution)) return false;
  const minutes = parseInt(resolution, 10);
  return minutes > 0 && minutes <= 30 && 30 % minutes === 0;
}

/**
 * Start of the bar containing `timeMs`, or null when this resolution's
 * boundaries cannot be derived from the clock alone (see `opensNewBars`).
 */
export function barStartMs(resolution: string, timeMs: number): number | null {
  if (!opensNewBars(resolution)) return null;
  const periodMs = parseInt(resolution, 10) * MINUTE_MS;
  return Math.floor(timeMs / periodMs) * periodMs;
}

/**
 * How far past a bar's open a tick may still belong to it.
 *
 * Only used on the resolutions that cannot compute their own boundaries: it
 * stops a tick from a later session being folded into a stale bar — the case
 * being guarded is a daily chart left open across a session boundary, where the
 * poll has not yet opened tomorrow's bar and every incoming tick would otherwise
 * keep extending yesterday's.
 */
function maxTickAgeMs(resolution: string): number {
  const upper = resolution.toUpperCase();
  if (upper === 'M' || upper === '1M') return 31 * DAY_MS;
  if (upper === 'W' || upper === '1W') return 7 * DAY_MS;
  if (upper === 'D' || upper === '1D') return DAY_MS;

  const minutes = parseInt(resolution, 10);
  if (Number.isFinite(minutes) && minutes > 0) return minutes * MINUTE_MS;
  return DAY_MS;
}

/** The most common gap between consecutive bars — the grid they sit on. */
function modalStep(bars: LiveBar[]): number | null {
  const counts = new Map<number, number>();
  for (let i = 1; i < bars.length; i++) {
    const gap = bars[i].time - bars[i - 1].time;
    if (gap > 0) counts.set(gap, (counts.get(gap) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [gap, count] of counts) {
    if (count > bestCount) { best = gap; bestCount = count; }
  }
  return best;
}

/**
 * Puts a provider's trailing bar back on the grid the rest of the bars sit on.
 *
 * A bar's `time` must be the **open** of its period. The realtime
 * reconciliation in the datafeed identifies bars by that time and reads a hole
 * in the grid as missing history, so a bar stamped anywhere else is not a
 * cosmetic problem — it is indistinguishable from a gap.
 *
 * Yahoo breaks this for the bar still forming: it stamps it with the current
 * wall clock (11:07) rather than the period open (11:00), and that stamp moves
 * on every poll. Each poll then looked like a brand-new bar with the previous
 * one missing, which tripped the chart's cache reset, dropped the bar live
 * ticks fold into, and froze the chart until a reload. It only showed up where
 * Yahoo was actually reached — from a US datacenter, where Binance (which
 * returns a correctly aligned grid) is geo-blocked.
 *
 * The grid is inferred from the bars themselves rather than from the resolution
 * string, deliberately: intraday equity bars sit on the session grid (09:30,
 * 10:30, …), not the UTC clock, so flooring by resolution would corrupt exactly
 * the bars that are already right. A provider that aligns its bars correctly
 * passes through untouched.
 */
export function alignTrailingBar(bars: LiveBar[]): LiveBar[] {
  // Two bars give one gap, which is not enough to tell a grid from an anomaly.
  if (bars.length < 3) return bars;

  // Inferred from the settled bars only — the suspect one must not vote on
  // where the grid is.
  const step = modalStep(bars.slice(0, -1));
  if (step === null) return bars;

  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];
  const delta = last.time - prev.time;
  if (delta <= 0 || delta % step === 0) return bars; // already on the grid

  const snapped = prev.time + Math.floor(delta / step) * step;

  if (snapped <= prev.time) {
    // It falls inside the previous bar's own period: it *is* that bar, still
    // forming, sent alongside it. Fold the two rather than emitting a duplicate
    // timestamp the charting library would reject.
    const merged: LiveBar = {
      time: prev.time,
      open: prev.open,
      high: Math.max(prev.high, last.high),
      low: Math.min(prev.low, last.low),
      close: last.close,
      // Never take the smaller figure: a partial "current price" bar often
      // carries no volume at all, and overwriting a real total with zero would
      // be worse than keeping the settled one.
      volume: Math.max(prev.volume, last.volume),
    };
    return [...bars.slice(0, -2), merged];
  }

  return [...bars.slice(0, -1), { ...last, time: snapped }];
}

/**
 * Whether this tick belongs past `lastBar`, on a resolution that cannot work
 * out its own bar boundaries.
 *
 * `foldTick` drops these, and rightly so: opening the next bar here would need
 * the exchange calendar this module deliberately refuses to guess at. But
 * "dropped" is not the same as "unimportant" — it means the bar has rolled over
 * and only a poll can open the next one, so the caller should ask for one now
 * rather than leaving the chart still until its next scheduled cycle. On a 1h
 * chart that is up to a minute of visible stillness, every hour.
 */
export function rolledPastBar(lastBar: LiveBar | null, tick: Tick, resolution: string): boolean {
  if (!lastBar) return false;
  if (!Number.isFinite(tick.timeMs)) return false;
  // Resolutions that can compute their own boundaries open the new bar from the
  // tick itself and never need rescuing.
  if (barStartMs(resolution, tick.timeMs) !== null) return false;
  return tick.timeMs - lastBar.time > maxTickAgeMs(resolution);
}

/** Applies a price to a bar without touching its volume. */
function withPrice(bar: LiveBar, price: number): LiveBar {
  return {
    time: bar.time,
    open: bar.open,
    high: Math.max(bar.high, price),
    low: Math.min(bar.low, price),
    close: price,
    // Never from the stream — see the module comment.
    volume: bar.volume,
  };
}

/**
 * The bar to emit for `tick`, or null when the tick should be dropped.
 *
 * Null is returned — rather than the unchanged bar — whenever there is nothing
 * to draw, so the caller can skip the emit entirely instead of pushing a
 * duplicate through the charting library on every trade.
 *
 * @param lastBar The most recent bar handed to the chart, or null if the poll
 *   has not seeded one yet. Ticks before the first poll are dropped: without a
 *   bar to fold into there is no `open` and no volume, and inventing them would
 *   put a fabricated candle on the chart.
 */
export function foldTick(lastBar: LiveBar | null, tick: Tick, resolution: string): LiveBar | null {
  if (!lastBar) return null;
  if (!Number.isFinite(tick.price) || tick.price <= 0) return null;
  if (!Number.isFinite(tick.timeMs)) return null;

  const start = barStartMs(resolution, tick.timeMs);

  if (start === null) {
    // Update-only resolution: fold into the open bar, never past its plausible span.
    if (tick.timeMs < lastBar.time) return null;
    if (tick.timeMs - lastBar.time > maxTickAgeMs(resolution)) return null;
    return withPrice(lastBar, tick.price);
  }

  if (start === lastBar.time) return withPrice(lastBar, tick.price);

  // Stale — a late or out-of-order trade for a bar the chart has moved past.
  if (start < lastBar.time) return null;

  // A new bar opened. Volume starts at zero and the next poll supplies the real
  // figure; a zero is honest here, whereas the stream's own volume would not be.
  return {
    time: start,
    open: tick.price,
    high: tick.price,
    low: tick.price,
    close: tick.price,
    volume: 0,
  };
}
