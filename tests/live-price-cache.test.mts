/**
 * lib/live-price-cache.ts in isolation — the fail-open contract every caller
 * in lib/paper-trading/pricing.ts depends on. The one thing worth protecting
 * hardest: every failure mode (unconfigured, unreachable, slow, malformed)
 * must resolve to the *same* empty result, never throw — a caller that has to
 * distinguish "the worker is down" from "no live price" would be a caller
 * that could get this wrong under pressure.
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { getLiveQuotes, resolvePrice, type LiveQuote } from '../lib/live-price-cache.ts';

const realFetch = globalThis.fetch;
let calls: string[] = [];
let respondWith: (() => unknown) | (() => never) | null = null;

beforeEach(() => {
  calls = [];
  respondWith = null;
  globalThis.fetch = (async (url: string) => {
    calls.push(String(url));
    if (!respondWith) throw new Error('no stub configured for this test');
    const body = respondWith();
    return { ok: true, json: async () => body } as Response;
  }) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.STREAM_WORKER_URL;
  delete process.env.NEXT_PUBLIC_STREAM_URL;
});

describe('getLiveQuotes — disabled by default', () => {
  test('returns {} and never calls fetch when STREAM_WORKER_URL is unset', async () => {
    delete process.env.STREAM_WORKER_URL;
    delete process.env.NEXT_PUBLIC_STREAM_URL;
    const result = await getLiveQuotes(['AAPL']);
    assert.deepEqual(result, {});
    assert.equal(calls.length, 0, 'an unconfigured worker must not cost a network call');
  });

  test('uses the public stream URL as a server-side local-development fallback', async () => {
    delete process.env.STREAM_WORKER_URL;
    process.env.NEXT_PUBLIC_STREAM_URL = 'http://public-worker.test';
    respondWith = () => ({});
    await getLiveQuotes(['AAPL']);
    assert.match(calls[0], /^http:\/\/public-worker\.test\/quote\?/);
  });

  test('returns {} and never calls fetch for an empty symbol list', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    const result = await getLiveQuotes([]);
    assert.deepEqual(result, {});
    assert.equal(calls.length, 0);
  });
});

describe('getLiveQuotes — happy path', () => {
  test('returns the parsed quotes on success', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    respondWith = () => ({ AAPL: { price: 200, timeMs: 1000 } });

    const result = await getLiveQuotes(['AAPL']);
    assert.deepEqual(result, { AAPL: { price: 200, timeMs: 1000 } });
  });

  test('one request covers every symbol — never one request per symbol', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    respondWith = () => ({});

    await getLiveQuotes(['AAPL', 'NVDA', 'TSLA']);
    assert.equal(calls.length, 1, 'must be a single batched request');
    assert.match(decodeURIComponent(calls[0]), /symbols=AAPL,NVDA,TSLA/);
  });

  test('strips a trailing slash from the configured URL', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test/';
    respondWith = () => ({});
    await getLiveQuotes(['AAPL']);
    assert.match(calls[0], /^http:\/\/worker\.test\/quote\?/);
  });
});

describe('getLiveQuotes — fails open', () => {
  test('returns {} on a non-ok HTTP response', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    globalThis.fetch = (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;

    assert.deepEqual(await getLiveQuotes(['AAPL']), {});
  });

  test('returns {} on a network error rather than throwing', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    globalThis.fetch = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;

    assert.deepEqual(await getLiveQuotes(['AAPL']), {});
  });

  test('returns {} on a timeout (AbortError) rather than throwing', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    globalThis.fetch = (async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    }) as unknown as typeof fetch;

    assert.deepEqual(await getLiveQuotes(['AAPL']), {});
  });

  test('returns {} on a malformed (non-object) JSON body', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    respondWith = () => 'not an object';
    assert.deepEqual(await getLiveQuotes(['AAPL']), {});
  });

  test('returns {} when the JSON body is null', async () => {
    process.env.STREAM_WORKER_URL = 'http://worker.test';
    respondWith = () => null;
    assert.deepEqual(await getLiveQuotes(['AAPL']), {});
  });
});

/**
 * `resolvePrice` is what actually decides a fill price — the "live if we have
 * it, else Yahoo" branch every caller in lib/paper-trading/pricing.ts runs
 * through. `pricing.ts` itself transitively imports `react` (via
 * lib/actions/finnhub.actions.ts) and cannot run under the bare Node test
 * runner this suite uses, so this is where that decision is actually verified
 * — `fallback` stands in for the real Yahoo call, and its own correctness is
 * unchanged, untouched, pre-existing code.
 */
describe('resolvePrice', () => {
  const quotes = (price: number, timeMs = Date.now()): Record<string, LiveQuote> =>
    ({ AAPL: { price, timeMs } });

  test('returns the live price and never calls fallback', async () => {
    let fallbackCalled = false;
    const price = await resolvePrice('AAPL', quotes(201), async () => { fallbackCalled = true; return 199; });

    assert.equal(price, 201);
    assert.equal(fallbackCalled, false, 'a live hit must skip the fallback entirely');
  });

  test('calls fallback on a cache miss', async () => {
    const price = await resolvePrice('AAPL', {}, async () => 199);
    assert.equal(price, 199);
  });

  test('calls fallback when the ticker requested is not the one cached', async () => {
    const price = await resolvePrice('NVDA', quotes(201), async () => 900);
    assert.equal(price, 900, 'AAPL being cached must not satisfy a request for NVDA');
  });

  test('treats a non-positive live price as a miss', async () => {
    for (const bad of [0, -5]) {
      const price = await resolvePrice('AAPL', quotes(bad), async () => 199);
      assert.equal(price, 199, `price ${bad} must not be trusted`);
    }
  });

  test('returns whatever the fallback returns, including null', async () => {
    const price = await resolvePrice('AAPL', {}, async () => null);
    assert.equal(price, null);
  });

  test('propagates a throwing fallback rather than swallowing it', async () => {
    // pricing.ts's own fallback closures already catch and return null; this
    // just confirms resolvePrice does not add a second, silent catch on top
    // that would make a real Yahoo failure indistinguishable from a null price.
    await assert.rejects(() => resolvePrice('AAPL', {}, async () => { throw new Error('boom'); }));
  });
});
