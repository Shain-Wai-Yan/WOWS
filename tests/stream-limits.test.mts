/**
 * The SSE connection caps.
 *
 * `/stream` is public and unauthenticated, which is right for a read-only feed
 * of public market data but means nothing stopped one caller opening
 * connections until it held every symbol slot the pool has. The per-connection
 * symbol cap bounds a single stream; these bound how many streams exist.
 *
 * The subtle requirement is in `clientKey`: getting the caller's identity wrong
 * is an outage, not a missed optimisation, so it declines to guess rather than
 * falling back to a socket address that may belong to a proxy shared by
 * everyone.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { ConnectionLimiter, clientKey } from '../services/stream-worker/src/limits.ts';

describe('ConnectionLimiter', () => {
  test('accepts up to the total cap and refuses past it', () => {
    const limiter = new ConnectionLimiter(3, 99);
    assert.equal(limiter.tryAcquire('a'), true);
    assert.equal(limiter.tryAcquire('b'), true);
    assert.equal(limiter.tryAcquire('c'), true);
    assert.equal(limiter.tryAcquire('d'), false, 'the total cap must bind');
    assert.equal(limiter.totalCount, 3);
  });

  test('refuses one caller past its own cap while others still get in', () => {
    const limiter = new ConnectionLimiter(99, 2);
    assert.equal(limiter.tryAcquire('greedy'), true);
    assert.equal(limiter.tryAcquire('greedy'), true);
    assert.equal(limiter.tryAcquire('greedy'), false, 'per-caller cap must bind');

    assert.equal(limiter.tryAcquire('someone-else'), true,
      'one caller hitting its cap must not affect anyone else');
  });

  test('a refused acquire consumes nothing', () => {
    const limiter = new ConnectionLimiter(99, 1);
    limiter.tryAcquire('a');
    assert.equal(limiter.tryAcquire('a'), false);

    limiter.release('a');
    assert.equal(limiter.totalCount, 0, 'the refused attempt must not have been counted');
    assert.equal(limiter.tryAcquire('a'), true, 'and must not have consumed the slot');
  });

  test('release frees both the total and the caller bucket', () => {
    const limiter = new ConnectionLimiter(2, 1);
    limiter.tryAcquire('a');
    limiter.tryAcquire('b');
    assert.equal(limiter.tryAcquire('c'), false);

    limiter.release('a');
    assert.equal(limiter.tryAcquire('c'), true);
    assert.equal(limiter.tryAcquire('a'), false, 'b and c now hold the total');
  });

  test('a fully released caller stops being tracked at all', () => {
    const limiter = new ConnectionLimiter(99, 5);
    limiter.tryAcquire('a');
    assert.equal(limiter.clientCount, 1);
    limiter.release('a');
    assert.equal(limiter.clientCount, 0, 'buckets must not accumulate for departed callers');
  });

  test('releasing more than was acquired cannot drive counts negative', () => {
    // teardown is reachable more than once — via 'close', 'error', or both.
    const limiter = new ConnectionLimiter(2, 2);
    limiter.tryAcquire('a');
    limiter.release('a');
    limiter.release('a');
    limiter.release('a');

    assert.equal(limiter.totalCount, 0);
    assert.equal(limiter.tryAcquire('a'), true, 'capacity must not be inflated by over-release');
    assert.equal(limiter.tryAcquire('a'), true);
    assert.equal(limiter.tryAcquire('a'), false, 'still exactly 2');
  });

  test('unidentifiable callers count toward the total but share no bucket', () => {
    const limiter = new ConnectionLimiter(3, 1);
    assert.equal(limiter.tryAcquire(null), true);
    assert.equal(limiter.tryAcquire(null), true,
      'a null key must not be bucketed together, or one proxy would lock out the rest');
    assert.equal(limiter.tryAcquire(null), true);
    assert.equal(limiter.tryAcquire(null), false, 'but the total still bounds them');
  });
});

describe('clientKey', () => {
  test('takes the originating client, not the proxies behind it', () => {
    assert.equal(clientKey('203.0.113.7, 70.41.3.18, 150.172.238.178'), '203.0.113.7');
  });

  test('trims whitespace and handles a single entry', () => {
    assert.equal(clientKey('  203.0.113.7  '), '203.0.113.7');
  });

  test('uses the first header when the parser hands back a list', () => {
    assert.equal(clientKey(['203.0.113.7', '198.51.100.2']), '203.0.113.7');
  });

  test('returns null without the header rather than guessing', () => {
    // The failure being avoided: behind a proxy that does not set the header,
    // every connection carries the proxy's address. Keying on that would read
    // the entire internet as one caller and refuse everyone after a handful of
    // viewers — an outage, in exchange for a cap this app can live without.
    assert.equal(clientKey(undefined), null);
    assert.equal(clientKey(''), null);
    assert.equal(clientKey('   '), null);
  });
});
