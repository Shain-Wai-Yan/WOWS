import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateScreenerTechnicals } from '../lib/markets/tracked-screener.ts';

test('calculates completed-bar screener values', () => {
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = Array.from({ length: 253 }, (_, i) => ({ time: start + i * 86400, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1000 }));
  const result = calculateScreenerTechnicals(bars, Date.UTC(2026, 0, 1));
  assert.equal(result.rsi14, 100);
  assert.equal(result.smaRelationship, 'above-50-200');
  assert.ok(result.distanceFrom52WeekHigh! < 0);
});
