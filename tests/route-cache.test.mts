/**
 * Tests for the route-handler cache.
 *
 * Route modules live as long as the server instance, so an unbounded Map used as
 * a cache grows for the life of the process — which is what these routes were
 * doing with user-supplied keys (every symbol, every search term ever typed).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { TtlCache } from '../lib/route-cache.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('TtlCache', () => {
  test('stores and returns a value', () => {
    const c = new TtlCache<string>(10, 1000);
    c.set('a', 'alpha');
    assert.equal(c.get('a'), 'alpha');
  });

  test('returns undefined for a missing key', () => {
    const c = new TtlCache<string>(10, 1000);
    assert.equal(c.get('nope'), undefined);
  });

  test('expires an entry once its TTL has passed', async () => {
    const c = new TtlCache<string>(10, 30);
    c.set('a', 'alpha');
    assert.equal(c.get('a'), 'alpha');
    await sleep(50);
    assert.equal(c.get('a'), undefined, 'stale entry must not be served');
  });

  test('drops the expired entry rather than leaving it resident', async () => {
    const c = new TtlCache<string>(10, 20);
    c.set('a', 'alpha');
    await sleep(40);
    c.get('a');
    assert.equal(c.size, 0, 'a stale read should free the slot');
  });

  test('never exceeds maxEntries', () => {
    const c = new TtlCache<number>(3, 10_000);
    for (let i = 0; i < 50; i++) c.set(`k${i}`, i);
    assert.equal(c.size, 3, 'this is the whole point — the cache must stay bounded');
  });

  test('evicts the least recently used, not the oldest written', () => {
    const c = new TtlCache<number>(3, 10_000);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);

    c.get('a');      // 'a' is now the most recently used, though written first
    c.set('d', 4);   // forces one eviction

    assert.equal(c.get('a'), 1, 'recently read key must survive');
    assert.equal(c.get('b'), undefined, 'least recently used key is the one dropped');
    assert.equal(c.get('c'), 3);
    assert.equal(c.get('d'), 4);
  });

  test('overwriting a key updates it without growing the cache', () => {
    const c = new TtlCache<string>(5, 10_000);
    c.set('a', 'first');
    c.set('a', 'second');
    assert.equal(c.get('a'), 'second');
    assert.equal(c.size, 1);
  });

  test('overwriting refreshes both the TTL and the LRU position', async () => {
    const c = new TtlCache<string>(2, 60);
    c.set('a', 'alpha');
    await sleep(40);
    c.set('a', 'alpha-again');   // resets the clock
    await sleep(40);             // 80ms since the first write, 40ms since the second
    assert.equal(c.get('a'), 'alpha-again', 'a rewrite should extend the entry');
  });

  test('clear() empties the cache', () => {
    const c = new TtlCache<number>(5, 10_000);
    c.set('a', 1);
    c.set('b', 2);
    c.clear();
    assert.equal(c.size, 0);
    assert.equal(c.get('a'), undefined);
  });

  test('holds distinct value types independently', () => {
    const c = new TtlCache<{ n: number }>(5, 10_000);
    c.set('x', { n: 1 });
    c.set('y', { n: 2 });
    assert.deepEqual(c.get('x'), { n: 1 });
    assert.deepEqual(c.get('y'), { n: 2 });
  });

  test('a capacity of one keeps only the newest key', () => {
    const c = new TtlCache<number>(1, 10_000);
    c.set('a', 1);
    c.set('b', 2);
    assert.equal(c.get('a'), undefined);
    assert.equal(c.get('b'), 2);
    assert.equal(c.size, 1);
  });

  test('survives sustained churn with unbounded distinct keys', () => {
    // The failure mode this class exists to prevent: user-supplied cache keys.
    const c = new TtlCache<number>(100, 10_000);
    for (let i = 0; i < 10_000; i++) c.set(`search-term-${i}`, i);
    assert.equal(c.size, 100);
    assert.equal(c.get('search-term-9999'), 9999, 'most recent writes are retained');
    assert.equal(c.get('search-term-0'), undefined, 'the long tail is gone');
  });
});
