import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SCREENER_CURATED_SYMBOLS, CURATED_BASELINE_MARKET_CAPS } from '../lib/markets/screener-universe.ts';

test('curated screener universe is pure stocks, has 200+ symbols, zero crypto, and zero futures', () => {
  assert.equal(new Set(SCREENER_CURATED_SYMBOLS).size, SCREENER_CURATED_SYMBOLS.length);
  assert.ok(SCREENER_CURATED_SYMBOLS.length >= 200, `Has 200+ stocks (actual: ${SCREENER_CURATED_SYMBOLS.length})`);
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('AAPL'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('NVDA'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('JPM'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('XOM'));
  assert.ok(SCREENER_CURATED_SYMBOLS.includes('UNH'));
  // Zero crypto and zero futures
  assert.equal(SCREENER_CURATED_SYMBOLS.some((s) => s.endsWith('USDT') || s.endsWith('=F')), false);
});

test('curated baseline market caps cover all curated symbols with positive institutional valuations', () => {
  for (const symbol of SCREENER_CURATED_SYMBOLS) {
    const cap = CURATED_BASELINE_MARKET_CAPS[symbol];
    assert.ok(typeof cap === 'number' && cap > 1e9, `Symbol ${symbol} has positive baseline market cap: ${cap}`);
  }
});
