import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCorrelationMatrix } from '../lib/analytics/correlation.ts';
import type { OHLCV } from '../lib/analytics/types.ts';

const bars = (closes: number[], offset = 0): OHLCV[] => closes.map((close, index) => ({
  time: 1_700_000_000 + (index + offset) * 86_400,
  open: close, high: close, low: close, close, volume: 1,
}));

test('correlation aligns identical return intervals', () => {
  const a = Array.from({ length: 70 }, (_, index) => 100 + index + Math.sin(index));
  const result = calculateCorrelationMatrix({ A: bars(a), B: bars(a) }, 90, 60);
  const cell = result.cells.find((item) => item.symbolA === 'A' && item.symbolB === 'B');
  assert.ok(cell);
  assert.equal(cell.observations, 69);
  assert.ok(cell.value != null && Math.abs(cell.value - 1) < 1e-12);
});

test('correlation aligns daily bars emitted at different provider hours', () => {
  const closes = Array.from({ length: 70 }, (_, index) => 100 + index + Math.sin(index));
  const shifted = bars(closes).map((bar) => ({ ...bar, time: bar.time - 5 * 3600 }));
  const result = calculateCorrelationMatrix({ A: bars(closes), B: shifted }, 90, 60);
  const cell = result.cells.find((item) => item.symbolA === 'A' && item.symbolB === 'B');
  assert.ok(cell);
  assert.equal(cell.observations, 69);
  assert.ok(cell.value != null && Math.abs(cell.value - 1) < 1e-12);
});

test('zero variance and short samples are unavailable', () => {
  const result = calculateCorrelationMatrix({ A: bars(Array(70).fill(100)), B: bars(Array(70).fill(200)) }, 90, 60);
  assert.equal(result.cells.find((item) => item.symbolA === 'A' && item.symbolB === 'B')?.value, null);
  const short = calculateCorrelationMatrix({ A: bars([1, 2, 3]), B: bars([1, 3, 5]) }, 90, 60);
  assert.equal(short.cells.find((item) => item.symbolA === 'A' && item.symbolB === 'B')?.value, null);
});
