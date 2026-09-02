import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { mapWithConcurrency } from '../lib/async/concurrency.ts';
import { fetchBarsCached, normalizeHistoryWindow } from '../lib/analytics/cache.ts';

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('provider concurrency guard', () => {
  test('preserves order and never exceeds the configured worker count', async () => {
    let active = 0;
    let peak = 0;
    const output = await mapWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (value) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      return value * 10;
    });

    assert.deepEqual(output, [10, 20, 30, 40, 50, 60]);
    assert.equal(peak, 2);
  });
});

describe('analytics history cache', () => {
  test('daily windows within five minutes normalize to the same key window', () => {
    const first = normalizeHistoryWindow('1D', 1_000_000, 2_000_000);
    const second = normalizeHistoryWindow('1D', 1_000_030, 2_000_030);
    assert.deepEqual(second, first);
  });

  test('deduplicates concurrent requests and reuses the result', async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return {
        ok: true,
        json: async () => ({ s: 'ok', t: [100], o: [1], h: [2], l: [0.5], c: [1.5], v: [10] }),
      } as Response;
    }) as typeof fetch;

    const args = ['CACHE-TEST', '1D', 1_000_000, 2_000_000] as const;
    const [a, b] = await Promise.all([
      fetchBarsCached(...args),
      fetchBarsCached(...args),
    ]);
    const c = await fetchBarsCached('CACHE-TEST', '1D', 1_000_030, 2_000_030);

    assert.equal(calls, 1);
    assert.deepEqual(a, b);
    assert.deepEqual(b, c);
  });
});
