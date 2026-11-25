/**
 * The math behind live-ticking the watchlist. The one thing worth checking
 * hardest: `derivePreviousClose` + `applyLiveTick` must round-trip exactly —
 * feed a snapshot's own numbers back through and you must get the same
 * numbers out, or every live update would visibly drift from what Yahoo
 * originally reported.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  derivePreviousClose, applyLiveTick, formatPrice, formatChange, flashDirection, quoteRange,
} from '../lib/watchlist/live-price.ts';

describe('derivePreviousClose', () => {
  test('recovers the previous close implied by a snapshot', () => {
    // 102 at +2% implies a previous close of 100.
    const prev = derivePreviousClose({ currentPrice: 102, changePercent: 2 });
    assert.ok(prev !== null);
    assert.ok(Math.abs(prev - 100) < 1e-9);
  });

  test('handles a negative change the same way', () => {
    const prev = derivePreviousClose({ currentPrice: 98, changePercent: -2 });
    assert.ok(prev !== null);
    assert.ok(Math.abs(prev - 100) < 1e-9);
  });

  test('zero change implies the current price is the previous close', () => {
    const prev = derivePreviousClose({ currentPrice: 100, changePercent: 0 });
    assert.equal(prev, 100);
  });

  test('is null when currentPrice is missing, zero, or invalid', () => {
    for (const currentPrice of [undefined, 0, -5, NaN]) {
      assert.equal(derivePreviousClose({ currentPrice, changePercent: 1 }), null, String(currentPrice));
    }
  });

  test('is null when changePercent is missing or invalid', () => {
    for (const changePercent of [undefined, NaN, Infinity]) {
      assert.equal(derivePreviousClose({ currentPrice: 100, changePercent }), null, String(changePercent));
    }
  });

  test('is null for an unrealistic -100% or worse, rather than dividing into nonsense', () => {
    assert.equal(derivePreviousClose({ currentPrice: 100, changePercent: -100 }), null);
    assert.equal(derivePreviousClose({ currentPrice: 100, changePercent: -150 }), null);
  });
});

describe('applyLiveTick', () => {
  test('computes changePercent against the given previousClose', () => {
    const state = applyLiveTick(100, 103);
    assert.equal(state.currentPrice, 103);
    assert.ok(Math.abs(state.changePercent - 3) < 1e-9);
  });

  test('round-trips: deriving then reapplying a snapshot returns the same numbers', () => {
    const snapshot = { currentPrice: 187.42, changePercent: -1.35 };
    const prev = derivePreviousClose(snapshot)!;
    const reapplied = applyLiveTick(prev, snapshot.currentPrice);

    assert.ok(Math.abs(reapplied.currentPrice - snapshot.currentPrice) < 1e-9);
    assert.ok(Math.abs(reapplied.changePercent - snapshot.changePercent) < 1e-6);
  });

  test('a price move below the previous close yields a negative changePercent', () => {
    const state = applyLiveTick(100, 97);
    assert.ok(state.changePercent < 0);
  });
});

describe('formatting — matches the server exactly', () => {
  test('formatPrice mirrors watchlist.actions.ts', () => {
    assert.equal(formatPrice(187.4), '$187.40');
    assert.equal(formatPrice(0), 'N/A');
    assert.equal(formatPrice(-1), 'N/A');
    assert.equal(formatPrice(187.4, 'GBP'), '187.40 GBP');
  });

  test('formatChange mirrors watchlist.actions.ts, including the +/- and N/A-at-zero rules', () => {
    assert.equal(formatChange(2.5), '+2.50%');
    assert.equal(formatChange(-2.5), '-2.50%');
    assert.equal(formatChange(0), 'N/A');
  });
});

test('uses provider range bounds and omits the marker for a price outside the range', () => {
  assert.deepEqual(quoteRange(15, 10, 20), { low: 10, high: 20, position: 50 });
  assert.deepEqual(quoteRange(25, 10, 20), { low: 10, high: 20, position: null });
  assert.deepEqual(quoteRange(15, 15, 15), { low: 15, high: 15, position: 50 });
  assert.equal(quoteRange(15, undefined, 20), null);
  assert.equal(quoteRange(15, 20, 10), null);
});

describe('flashDirection', () => {
  test('up when the price increased', () => {
    assert.equal(flashDirection(100, 101), 'up');
  });

  test('down when the price decreased', () => {
    assert.equal(flashDirection(100, 99), 'down');
  });

  test('null when the price is unchanged — no flash for a non-event', () => {
    assert.equal(flashDirection(100, 100), null);
  });
});
