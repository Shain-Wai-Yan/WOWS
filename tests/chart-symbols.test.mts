/**
 * Tests for the symbol list that feeds the dashboard's multi-pane chart grid.
 *
 * Two failures these exist to prevent, both silent. Yahoo's screener appends a
 * numeric collision id when two crypto assets claim one ticker
 * (`HYPE32196-USD`); charting that resolves to nothing and the pane opens
 * empty. And Yahoo writes pairs as `BTC-USD` while the history route only
 * recognises the joined form, so a pair passed through unchanged charts
 * nothing either. Neither throws — the grid just has holes in it.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { MAX_CHART_PANES, toChartSymbol, toChartSymbols } from '../lib/chart-symbols.ts';

describe('toChartSymbol', () => {
  test('passes an equity ticker through', () => {
    assert.equal(toChartSymbol('AAPL'), 'AAPL');
  });

  test('uppercases and trims', () => {
    assert.equal(toChartSymbol('  aapl '), 'AAPL');
  });

  test('joins a Yahoo crypto pair', () => {
    assert.equal(toChartSymbol('BTC-USD'), 'BTCUSD');
    assert.equal(toChartSymbol('ETH-USD'), 'ETHUSD');
  });

  test('keeps already joined crypto pairs chartable', () => {
    assert.equal(toChartSymbol('BTCUSD'), 'BTCUSD');
    assert.equal(toChartSymbol('ETHUSDT'), 'ETHUSDT');
  });

  test('drops a pair carrying a collision id rather than repairing it', () => {
    // Stripping the digits yields `HYPEUSD`, which looks plausible and is a
    // different asset — charting it would be worse than charting nothing.
    assert.equal(toChartSymbol('HYPE32196-USD'), null);
    assert.equal(toChartSymbol('TON11419-USD'), null);
  });

  test('keeps a short trailing digit that is part of the name', () => {
    // `USDT0` is a real token and is not USDT — the collision-id pattern
    // requires four digits precisely so this survives.
    assert.equal(toChartSymbol('USDT0-USD'), 'USDT0USD');
  });

  test('rejects empty input', () => {
    assert.equal(toChartSymbol(''), null);
    assert.equal(toChartSymbol('   '), null);
  });

  test('rejects malformed or oversized symbols before they reach the datafeed', () => {
    assert.equal(toChartSymbol('AAPL?redirect=x'), null);
    assert.equal(toChartSymbol('A'.repeat(16)), null);
  });
});

describe('toChartSymbols', () => {
  test('filters, normalises and preserves order', () => {
    assert.deepEqual(
      toChartSymbols(['AAPL', 'BTC-USD', 'HYPE32196-USD', 'MSFT']),
      ['AAPL', 'BTCUSD', 'MSFT'],
    );
  });

  test('dedupes symbols that normalise to the same thing', () => {
    assert.deepEqual(toChartSymbols(['AAPL', 'aapl', 'AAPL']), ['AAPL']);
  });

  test('caps at the pane ceiling', () => {
    const many = Array.from({ length: 20 }, (_, i) => `SYM${i}`);
    assert.equal(toChartSymbols(many).length, MAX_CHART_PANES);
  });

  test('honours a smaller explicit limit', () => {
    assert.deepEqual(toChartSymbols(['A', 'B', 'C'], 2), ['A', 'B']);
  });

  test('returns empty for an empty list, so callers can fall back', () => {
    assert.deepEqual(toChartSymbols([]), []);
  });

  test('returns empty when nothing in the list is chartable', () => {
    assert.deepEqual(toChartSymbols(['HYPE32196-USD', 'TON11419-USD']), []);
  });
});
