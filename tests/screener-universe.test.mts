import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SCREENER_CURATED_SYMBOLS } from '../lib/markets/screener-universe.ts';

test('curated screener universe is unique and spans major asset groups', () => {
  assert.equal(new Set(SCREENER_CURATED_SYMBOLS).size, SCREENER_CURATED_SYMBOLS.length);
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('AAPL'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('JPM'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('XOM'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('SPY'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('BTCUSDT'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('CL=F'));
});
