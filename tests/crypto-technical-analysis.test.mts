import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCloseSeries } from '../lib/market-engine/technical-analysis.ts';

test('technical analysis requires enough authentic observations', () => {
  assert.equal(analyzeCloseSeries([1, 2, 3]), null);
  assert.equal(analyzeCloseSeries(Array(40).fill(Number.NaN)), null);
});

test('technical analysis identifies a persistent upward series', () => {
  const result = analyzeCloseSeries(Array.from({ length: 48 }, (_, index) => 100 + index));
  assert.ok(result);
  assert.equal(result.signal, 'buy');
  assert.ok(result.buy > result.sell);
  assert.equal(result.indicators.length, 7);
});

test('technical analysis identifies a persistent downward series', () => {
  const result = analyzeCloseSeries(Array.from({ length: 48 }, (_, index) => 200 - index));
  assert.ok(result);
  assert.equal(result.signal, 'sell');
  assert.ok(result.sell > result.buy);
});
