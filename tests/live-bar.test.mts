/**
 * Fold-logic tests for the live tick path.
 *
 * The two invariants that carry real consequence are asserted directly rather
 * than left implicit: stream volume must never reach a bar, and a resolution
 * whose boundaries depend on the exchange session must never open one.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { foldTick, barStartMs, opensNewBars, rolledPastBar, type LiveBar } from '../lib/live-bar.ts';

const MIN = 60_000;

const bar = (timeMs: number, o: number, h: number, l: number, c: number, v = 1234): LiveBar =>
  ({ time: timeMs, open: o, high: h, low: l, close: c, volume: v });

describe('opensNewBars', () => {
  test('accepts resolutions that divide the 30-minute grid', () => {
    for (const r of ['1', '5', '15', '30']) {
      assert.equal(opensNewBars(r), true, `${r} should open bars`);
    }
  });

  test('rejects 60m — hourly US bars run 9:30, not on the UTC hour', () => {
    assert.equal(opensNewBars('60'), false);
  });

  test('rejects daily, weekly and monthly', () => {
    for (const r of ['D', '1D', 'W', '1W', 'M', '1M']) {
      assert.equal(opensNewBars(r), false, `${r} should not open bars`);
    }
  });
});

describe('barStartMs', () => {
  test('floors to the resolution grid', () => {
    // 10:07:30 UTC on a 5m chart belongs to the 10:05 bar.
    const t = Date.UTC(2026, 0, 5, 10, 7, 30);
    assert.equal(barStartMs('5', t), Date.UTC(2026, 0, 5, 10, 5, 0));
  });

  test('a 30m boundary lands on the 9:30 ET open', () => {
    // 14:30 UTC is 09:30 ET in winter — it must be a boundary, not mid-bar.
    const open = Date.UTC(2026, 0, 5, 14, 30, 0);
    assert.equal(barStartMs('30', open), open);
  });

  test('returns null where the grid cannot be derived from the clock', () => {
    assert.equal(barStartMs('60', Date.now()), null);
    assert.equal(barStartMs('D', Date.now()), null);
  });
});

describe('foldTick — volume', () => {
  test('never writes stream volume into an existing bar', () => {
    const last = bar(0, 100, 105, 99, 102, 999_999);
    const out = foldTick(last, { price: 103, timeMs: 30_000 }, '5');
    assert.equal(out?.volume, 999_999, 'volume must be carried through untouched');
  });

  test('a newly opened bar starts at zero volume, not stream volume', () => {
    const last = bar(0, 100, 105, 99, 102);
    const out = foldTick(last, { price: 103, timeMs: 5 * MIN }, '5');
    assert.equal(out?.time, 5 * MIN);
    assert.equal(out?.volume, 0);
  });
});

describe('foldTick — same bar', () => {
  test('moves the close and extends the high', () => {
    const last = bar(0, 100, 105, 99, 102);
    const out = foldTick(last, { price: 107, timeMs: 60_000 }, '5');
    assert.deepEqual(
      { o: out?.open, h: out?.high, l: out?.low, c: out?.close },
      { o: 100, h: 107, l: 99, c: 107 },
    );
  });

  test('extends the low without disturbing the high', () => {
    const last = bar(0, 100, 105, 99, 102);
    const out = foldTick(last, { price: 95, timeMs: 60_000 }, '5');
    assert.deepEqual(
      { h: out?.high, l: out?.low, c: out?.close },
      { h: 105, l: 95, c: 95 },
    );
  });

  test('leaves the open alone', () => {
    const last = bar(0, 100, 105, 99, 102);
    assert.equal(foldTick(last, { price: 88, timeMs: 10_000 }, '5')?.open, 100);
  });
});

describe('foldTick — new bar', () => {
  test('opens at the tick price on all four fields', () => {
    const last = bar(0, 100, 105, 99, 102);
    const out = foldTick(last, { price: 110, timeMs: 5 * MIN + 1 }, '5');
    assert.deepEqual(out, { time: 5 * MIN, open: 110, high: 110, low: 110, close: 110, volume: 0 });
  });

  test('skips straight to the correct bar after a gap', () => {
    const last = bar(0, 100, 105, 99, 102);
    const out = foldTick(last, { price: 110, timeMs: 47 * MIN }, '5');
    assert.equal(out?.time, 45 * MIN);
  });
});

describe('foldTick — rejections', () => {
  test('drops a tick older than the current bar', () => {
    const last = bar(10 * MIN, 100, 105, 99, 102);
    assert.equal(foldTick(last, { price: 103, timeMs: 5 * MIN }, '5'), null);
  });

  test('drops every tick until the poll has seeded a bar', () => {
    assert.equal(foldTick(null, { price: 103, timeMs: Date.now() }, '5'), null);
  });

  test('drops non-finite and non-positive prices', () => {
    const last = bar(0, 100, 105, 99, 102);
    for (const price of [0, -1, NaN, Infinity]) {
      assert.equal(foldTick(last, { price, timeMs: 60_000 }, '5'), null, `price ${price}`);
    }
  });

  test('drops a non-finite timestamp', () => {
    const last = bar(0, 100, 105, 99, 102);
    assert.equal(foldTick(last, { price: 103, timeMs: NaN }, '5'), null);
  });
});

describe('foldTick — update-only resolutions', () => {
  test('a daily bar takes the live close without opening a new bar', () => {
    const dayStart = Date.UTC(2026, 0, 5);
    const last = bar(dayStart, 100, 105, 99, 102);
    const out = foldTick(last, { price: 108, timeMs: dayStart + 15 * 3600_000 }, 'D');
    assert.equal(out?.time, dayStart, 'must stay on the same bar');
    assert.equal(out?.close, 108);
    assert.equal(out?.high, 108);
  });

  test('60m updates in place rather than inventing a UTC-aligned bar', () => {
    const barOpen = Date.UTC(2026, 0, 5, 14, 30);
    const last = bar(barOpen, 100, 105, 99, 102);
    const out = foldTick(last, { price: 106, timeMs: barOpen + 40 * MIN }, '60');
    assert.equal(out?.time, barOpen);
    assert.equal(out?.close, 106);
  });

  test('drops a tick from beyond the bar\'s plausible span', () => {
    // A daily chart left open across a session boundary: the next day's ticks
    // must not keep extending yesterday's candle.
    const dayStart = Date.UTC(2026, 0, 5);
    const last = bar(dayStart, 100, 105, 99, 102);
    const out = foldTick(last, { price: 108, timeMs: dayStart + 2 * 24 * 3600_000 }, 'D');
    assert.equal(out, null);
  });
});

/**
 * Dropping a rolled-over tick is correct — this module has no exchange calendar
 * and must not invent a bar boundary — but the chart then shows nothing until
 * the next scheduled poll, up to a full minute later. On a 1h chart that is a
 * visible freeze every hour, and it is exactly what "the chart stopped moving"
 * looks like from the outside. This predicate lets the datafeed tell the two
 * apart: a tick that cannot fold *because the bar rolled over* is a reason to
 * poll now, where a merely stale or malformed one is not.
 */
describe('rolledPastBar', () => {
  const dayStart = Date.UTC(2026, 0, 5);

  test('true for a tick past the span of an update-only bar', () => {
    const last = bar(dayStart, 100, 105, 99, 102);
    assert.equal(rolledPastBar(last, { price: 108, timeMs: dayStart + 2 * 24 * 3600_000 }, 'D'), true);
  });

  test('true once an hourly bar has rolled over', () => {
    const hour = Date.UTC(2026, 0, 5, 10, 0, 0);
    const last = bar(hour, 100, 105, 99, 102);
    assert.equal(rolledPastBar(last, { price: 106, timeMs: hour + 61 * MIN }, '60'), true);
  });

  test('false while the tick still belongs to the open bar', () => {
    const hour = Date.UTC(2026, 0, 5, 10, 0, 0);
    const last = bar(hour, 100, 105, 99, 102);
    assert.equal(rolledPastBar(last, { price: 106, timeMs: hour + 40 * MIN }, '60'), false,
      'this one folds normally and needs no poll');
  });

  test('false on resolutions that open their own bars', () => {
    // A 1m chart rolls its own bar from the tick, so there is nothing to rescue
    // and no reason to spend a request.
    const last = bar(0, 100, 105, 99, 102);
    assert.equal(rolledPastBar(last, { price: 106, timeMs: 10 * MIN }, '1'), false);
  });

  test('false with no bar to have rolled past, or a malformed tick', () => {
    const last = bar(dayStart, 100, 105, 99, 102);
    assert.equal(rolledPastBar(null, { price: 106, timeMs: dayStart }, 'D'), false);
    assert.equal(rolledPastBar(last, { price: 106, timeMs: NaN }, 'D'), false);
  });

  test('false for an older tick — that is staleness, not a rollover', () => {
    const last = bar(dayStart, 100, 105, 99, 102);
    assert.equal(rolledPastBar(last, { price: 106, timeMs: dayStart - 3600_000 }, 'D'), false,
      'a late trade must not trigger a poll');
  });
});
