import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBenchmarkSeries } from '../lib/analytics/benchmark.ts';

test('benchmark comparison starts at the first shared completed day', () => {
  const day = 86_400;
  const result = buildBenchmarkSeries(
    [{ t: day * 1_000, equity: 100 }, { t: day * 2_000, equity: 110 }, { t: day * 3_000, equity: 121 }],
    [{ time: day * 2, open: 50, high: 50, low: 50, close: 50, volume: 1 }, { time: day * 3, open: 55, high: 55, low: 55, close: 55, volume: 1 }],
    'SPY',
  );
  assert.ok(result);
  assert.deepEqual(result.portfolio.map((point) => Math.round(point.value)), [0, 10]);
  assert.deepEqual(result.benchmarkPoints.map((point) => Math.round(point.value)), [0, 10]);
  assert.ok(Math.abs(result.excessReturn) < 1e-9);
});

test('benchmark comparison requires two shared observations', () => {
  assert.equal(buildBenchmarkSeries([{ t: 86_400_000, equity: 100 }], [], 'SPY'), null);
});
