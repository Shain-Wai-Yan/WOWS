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

  test('aborts network fetch when AbortSignal triggers', async () => {
    let fetchCalled = 0;
    const captured: { signal?: AbortSignal } = {};

    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      fetchCalled += 1;
      captured.signal = init?.signal ?? undefined;
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as typeof fetch;

    const controller = new AbortController();
    const fetchPromise = fetchBarsCached('ABORT-TEST', '1D', 3_000_000, 4_000_000, controller.signal);

    // Abort in flight
    controller.abort();
    const result = await fetchPromise;

    assert.equal(fetchCalled, 1);
    assert.ok(captured.signal?.aborted);
    assert.deepEqual(result, []);

    // Already aborted signal should not call fetch at all
    const alreadyAborted = await fetchBarsCached('ABORT-TEST-2', '1D', 5_000_000, 6_000_000, controller.signal);
    assert.equal(fetchCalled, 1);
    assert.deepEqual(alreadyAborted, []);
  });

  test('shared in-flight request: consumer A aborting does not cancel active consumer B', async () => {
    let fetchCalls = 0;
    const captured: { signal?: AbortSignal } = {};

    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls += 1;
      captured.signal = init?.signal ?? undefined;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return {
        ok: true,
        json: async () => ({ s: 'ok', t: [100], o: [1], h: [2], l: [0.5], c: [1.5], v: [10] }),
      } as Response;
    }) as typeof fetch;

    const controllerA = new AbortController();
    const controllerB = new AbortController();

    const args = ['SHARED-ABORT-TEST', '1D', 10_000_000, 20_000_000] as const;
    const promiseA = fetchBarsCached(...args, controllerA.signal);
    const promiseB = fetchBarsCached(...args, controllerB.signal);

    // Consumer A aborts while in flight
    controllerA.abort();

    const [resA, resB] = await Promise.all([promiseA, promiseB]);

    // Consumer A receives empty array because it aborted
    assert.deepEqual(resA, []);

    // Consumer B receives the full bars because it remained active
    assert.equal(resB.length, 1);
    assert.equal(resB[0].close, 1.5);

    // The underlying fetch was only called once and was NOT aborted
    assert.equal(fetchCalls, 1);
    assert.equal(captured.signal?.aborted, false);
  });

  test('all consumers abort then immediate retry by C starts a fresh request and receives bars', async () => {
    let fetchCalls = 0;

    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls += 1;
      const callNumber = fetchCalls;
      if (callNumber === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      // Call 2 (for consumer C)
      return {
        ok: true,
        json: async () => ({ s: 'ok', t: [200], o: [2], h: [3], l: [1], c: [2.5], v: [20] }),
      } as Response;
    }) as typeof fetch;

    const controllerA = new AbortController();
    const controllerB = new AbortController();

    const args = ['RETRY-ABORT-TEST', '1D', 15_000_000, 25_000_000] as const;
    const promiseA = fetchBarsCached(...args, controllerA.signal);
    const promiseB = fetchBarsCached(...args, controllerB.signal);

    // Both A and B abort
    controllerA.abort();
    controllerB.abort();

    // Immediately (without waiting for microtask/finally), C requests the same cache key
    const controllerC = new AbortController();
    const promiseC = fetchBarsCached(...args, controllerC.signal);

    const [resA, resB, resC] = await Promise.all([promiseA, promiseB, promiseC]);

    assert.deepEqual(resA, []);
    assert.deepEqual(resB, []);
    assert.equal(resC.length, 1);
    assert.equal(resC[0].close, 2.5);
    assert.equal(fetchCalls, 2);
  });

  test('concurrency race: old request #1 finally does not evict request #2; D joins pending C with fetchCalls = 2', async () => {
    let fetchCalls = 0;
    let finishSecondFetch: () => void = () => {};

    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls += 1;
      const callNumber = fetchCalls;
      if (callNumber === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      if (callNumber === 2) {
        // Request #2 stays pending until explicitly resolved
        return new Promise<Response>((resolve) => {
          finishSecondFetch = () => resolve({
            ok: true,
            json: async () => ({ s: 'ok', t: [200], o: [2], h: [3], l: [1], c: [2.5], v: [20] }),
          } as Response);
        });
      }
      // Call 3 should never be reached if D joins C
      return {
        ok: true,
        json: async () => ({ s: 'ok', t: [300], o: [3], h: [4], l: [2], c: [3.5], v: [30] }),
      } as Response;
    }) as typeof fetch;

    const controllerA = new AbortController();
    const controllerB = new AbortController();

    const args = ['RACE-CD-ABORT-TEST', '1D', 15_000_000, 25_000_000] as const;
    const promiseA = fetchBarsCached(...args, controllerA.signal);
    const promiseB = fetchBarsCached(...args, controllerB.signal);

    // Both A and B abort -> request #1 aborted
    controllerA.abort();
    controllerB.abort();

    // Immediately start request #2 with C, which remains pending
    const controllerC = new AbortController();
    const promiseC = fetchBarsCached(...args, controllerC.signal);

    // Let request #1 microtasks and finally run
    await Promise.all([promiseA, promiseB]);
    await new Promise((resolve) => setTimeout(resolve, 10));

    // Now D requests the same key while C is still pending
    const controllerD = new AbortController();
    const promiseD = fetchBarsCached(...args, controllerD.signal);

    // D must join C; resolve request #2
    finishSecondFetch();

    const [resC, resD] = await Promise.all([promiseC, promiseD]);

    assert.equal(fetchCalls, 2, 'fetchCalls must remain 2 (D must join C, not start fetch #3)');
    assert.equal(resC.length, 1);
    assert.equal(resD.length, 1);
    assert.equal(resC[0].close, 2.5);
    assert.equal(resD[0].close, 2.5);
  });
});

