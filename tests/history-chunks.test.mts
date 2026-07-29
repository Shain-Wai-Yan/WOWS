/**
 * Boundary arithmetic for splitting a 1m history window into provider-sized
 * requests. An off-by-one here is invisible in a passing build and shows up as a
 * one-bar gap in the middle of a chart, so the seams are what these check.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chunkSpans, isOneMinute, YAHOO_1M_MAX_SPAN, MAX_PARALLEL_CHUNKS } from '../lib/history-chunks.ts';

const DAY = 86_400;

describe('isOneMinute', () => {
  test("matches '1' only", () => {
    assert.equal(isOneMinute('1'), true);
  });

  test("does not match '1M', which is monthly", () => {
    // Getting this wrong would chunk monthly bars into 7-day windows and return
    // nothing at all.
    assert.equal(isOneMinute('1M'), false);
    assert.equal(isOneMinute('M'), false);
  });

  test('does not match other intraday resolutions', () => {
    // 5m/15m/30m are capped at 60 days, well past anything the chart requests,
    // so chunking them would only add round trips.
    for (const r of ['5', '15', '30', '60', 'D', 'W']) {
      assert.equal(isOneMinute(r), false, `${r} must not be chunked`);
    }
  });
});

describe('chunkSpans', () => {
  test('leaves a window inside the cap as a single span', () => {
    const spans = chunkSpans(0, 3 * DAY);
    assert.equal(spans.length, 1);
    assert.deepEqual(spans[0], [0, 3 * DAY]);
  });

  test('splits a 30-day window into whole chunks', () => {
    const spans = chunkSpans(0, 30 * DAY);
    assert.equal(spans.length, Math.ceil(30 / 7));
    for (const [f, t] of spans) {
      assert.ok(t - f <= YAHOO_1M_MAX_SPAN, `span ${t - f}s exceeds the provider cap`);
    }
  });

  test('runs newest-first so an empty batch can stop the walk early', () => {
    const spans = chunkSpans(0, 30 * DAY);
    for (let i = 1; i < spans.length; i++) {
      assert.ok(spans[i][1] < spans[i - 1][1], 'each span must be older than the last');
    }
    assert.equal(spans[0][1], 30 * DAY, 'the first span must end at `to`');
  });

  test('covers the whole window with no gap between spans', () => {
    // A gap here is a missing bar that nothing downstream can recover.
    const spans = chunkSpans(0, 30 * DAY);
    for (let i = 1; i < spans.length; i++) {
      assert.equal(spans[i][1], spans[i - 1][0], `gap between chunk ${i - 1} and ${i}`);
    }
    assert.equal(spans[spans.length - 1][0], 0, 'the last span must reach `from`');
  });

  test('clamps the oldest span to `from` rather than overshooting', () => {
    const spans = chunkSpans(100, 100 + 10 * DAY);
    assert.equal(spans[spans.length - 1][0], 100);
  });

  test('returns nothing for an empty or inverted range', () => {
    // The caller loops over the result, so a bad range must not produce work.
    assert.deepEqual(chunkSpans(500, 500), []);
    assert.deepEqual(chunkSpans(900, 100), []);
  });

  test('returns nothing rather than looping forever on a zero span', () => {
    assert.deepEqual(chunkSpans(0, 30 * DAY, 0), []);
    assert.deepEqual(chunkSpans(0, 30 * DAY, -1), []);
  });

  test('a 30-day window needs more than one batch at the concurrency cap', () => {
    // Documents why the fetch loop batches instead of firing everything at once:
    // past four in flight Yahoo's queuing cancels out the parallelism.
    const spans = chunkSpans(0, 30 * DAY);
    assert.ok(spans.length > MAX_PARALLEL_CHUNKS);
  });
});
