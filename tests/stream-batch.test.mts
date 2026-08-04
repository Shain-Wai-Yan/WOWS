/**
 * The flush-cycle grouping that turns "one SSE write per symbol" into "one SSE
 * write per client." The failure this protects against: a client watching a
 * 20-symbol watchlist receiving 20 physical frames (and 20 dispatches) every
 * flush instead of one frame carrying all 20 symbols.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { groupTicksByClient } from '../services/stream-worker/src/batch.ts';

const tick = (symbol: string, price: number) => ({ symbol, price, timeMs: 0 });

describe('groupTicksByClient', () => {
  test('a client watching one symbol gets one batch of one', () => {
    const pending = new Map([['AAPL', tick('AAPL', 200)]]);
    const result = groupTicksByClient(pending, () => ['client-1']);
    assert.deepEqual(result.get('client-1'), [tick('AAPL', 200)]);
  });

  test('a client watching many symbols gets everything in one batch, not one per symbol', () => {
    const pending = new Map([
      ['AAPL', tick('AAPL', 200)],
      ['NVDA', tick('NVDA', 900)],
      ['TSLA', tick('TSLA', 250)],
    ]);
    const result = groupTicksByClient(pending, () => ['client-1']);

    assert.equal(result.size, 1, 'exactly one batch — one frame — for this client');
    assert.deepEqual(result.get('client-1'), [tick('AAPL', 200), tick('NVDA', 900), tick('TSLA', 250)]);
  });

  test('two clients watching different symbols get disjoint batches', () => {
    const pending = new Map([
      ['AAPL', tick('AAPL', 200)],
      ['NVDA', tick('NVDA', 900)],
    ]);
    const watchers: Record<string, string[]> = { AAPL: ['client-1'], NVDA: ['client-2'] };
    const result = groupTicksByClient(pending, (s) => watchers[s] ?? []);

    assert.deepEqual(result.get('client-1'), [tick('AAPL', 200)]);
    assert.deepEqual(result.get('client-2'), [tick('NVDA', 900)]);
  });

  test('two clients sharing a symbol both receive it', () => {
    const pending = new Map([['AAPL', tick('AAPL', 200)]]);
    const result = groupTicksByClient(pending, () => ['client-1', 'client-2']);

    assert.deepEqual(result.get('client-1'), [tick('AAPL', 200)]);
    assert.deepEqual(result.get('client-2'), [tick('AAPL', 200)]);
  });

  test('a symbol with no watchers contributes to no batch', () => {
    const pending = new Map([['AAPL', tick('AAPL', 200)]]);
    const result = groupTicksByClient(pending, () => []);
    assert.equal(result.size, 0);
  });

  test('an empty pending map produces no batches', () => {
    const result = groupTicksByClient(new Map(), () => ['client-1']);
    assert.equal(result.size, 0);
  });

  test('preserves pending iteration order within a batch', () => {
    // JS Maps iterate in insertion order; a client's batch should read the
    // same way, since it becomes the array order in the wire frame.
    const pending = new Map([
      ['TSLA', tick('TSLA', 250)],
      ['AAPL', tick('AAPL', 200)],
      ['NVDA', tick('NVDA', 900)],
    ]);
    const result = groupTicksByClient(pending, () => ['client-1']);
    assert.deepEqual(
      result.get('client-1')?.map((t) => t.symbol),
      ['TSLA', 'AAPL', 'NVDA'],
    );
  });
});
