import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunkScreenerSymbols, parseScreenerSymbols } from '../lib/markets/screener-symbols.ts';

test('screener batches accept futures, indices, crypto and international symbols', () => {
  assert.deepEqual(
    parseScreenerSymbols('aapl, CL=F,GC=F,^VIX,BINANCE:BTCUSDT,7974.T'),
    ['AAPL', 'CL=F', 'GC=F', '^VIX', 'BINANCE:BTCUSDT', '7974.T'],
  );
});

test('screener batches reject malformed input without rejecting valid punctuation', () => {
  assert.equal(parseScreenerSymbols('AAPL,AA?PL'), null);
  assert.equal(parseScreenerSymbols(''), null);
});

test('large screener universes are deduplicated and split at the API limit', () => {
  const symbols = Array.from({ length: 140 }, (_, index) => `S${index}`);
  const batches = chunkScreenerSymbols([...symbols, 's0']);
  assert.deepEqual(batches.map((batch) => batch.length), [100, 40]);
  assert.equal(batches.flat().filter((symbol) => symbol === 'S0').length, 1);
});
