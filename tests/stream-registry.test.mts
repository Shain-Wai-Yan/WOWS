/**
 * Refcounting for the fan-out worker.
 *
 * The case that motivates this file is real and in the app: /stocks/[symbol]
 * renders two AdvancedStockChart instances for the same symbol, so one page
 * load acquires a symbol twice and must not release it upstream until both
 * charts are gone. Getting that wrong drops the feed for a chart still on screen.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { SymbolRegistry } from '../services/stream-worker/src/registry.ts';

let registry: SymbolRegistry;
beforeEach(() => { registry = new SymbolRegistry(); });

describe('SymbolRegistry', () => {
  test('the first watcher triggers an upstream subscribe', () => {
    assert.equal(registry.acquire('AAPL', 'c1'), true);
  });

  test('a second watcher does not', () => {
    registry.acquire('AAPL', 'c1');
    assert.equal(registry.acquire('AAPL', 'c2'), false);
  });

  test('only the last release triggers an upstream unsubscribe', () => {
    registry.acquire('AAPL', 'c1');
    registry.acquire('AAPL', 'c2');
    assert.equal(registry.release('AAPL', 'c1'), false, 'one watcher left');
    assert.equal(registry.release('AAPL', 'c2'), true, 'none left');
  });

  test('re-acquiring the same symbol from one client is idempotent', () => {
    // The two-charts-one-symbol case: the same client asks twice.
    assert.equal(registry.acquire('AAPL', 'c1'), true);
    assert.equal(registry.acquire('AAPL', 'c1'), false);
    assert.equal(registry.symbolCount, 1);
    assert.equal(registry.release('AAPL', 'c1'), true);
  });

  test('fans out to every watcher', () => {
    registry.acquire('AAPL', 'c1');
    registry.acquire('AAPL', 'c2');
    assert.deepEqual(registry.watchersOf('AAPL').sort(), ['c1', 'c2']);
  });

  test('reports no watchers for an unknown symbol rather than throwing', () => {
    assert.deepEqual(registry.watchersOf('NOPE'), []);
    assert.equal(registry.release('NOPE', 'c1'), false);
  });

  test('a disconnect releases every symbol the client held', () => {
    registry.acquire('AAPL', 'c1');
    registry.acquire('NVDA', 'c1');
    registry.acquire('MSFT', 'c1');
    assert.deepEqual(registry.releaseClient('c1').sort(), ['AAPL', 'MSFT', 'NVDA']);
    assert.equal(registry.symbolCount, 0);
    assert.equal(registry.clientCount, 0);
  });

  test('a disconnect only orphans symbols nobody else wants', () => {
    registry.acquire('AAPL', 'c1');
    registry.acquire('AAPL', 'c2');
    registry.acquire('NVDA', 'c1');

    // AAPL survives because c2 still wants it; NVDA does not.
    assert.deepEqual(registry.releaseClient('c1'), ['NVDA']);
    assert.deepEqual(registry.watchersOf('AAPL'), ['c2']);
  });

  test('releasing an unknown client is a no-op', () => {
    assert.deepEqual(registry.releaseClient('ghost'), []);
  });

  test('a released symbol can be acquired again as if new', () => {
    registry.acquire('AAPL', 'c1');
    registry.release('AAPL', 'c1');
    assert.equal(registry.acquire('AAPL', 'c2'), true, 'must re-subscribe upstream');
  });

  test('counts stay consistent through a mixed sequence', () => {
    registry.acquire('AAPL', 'c1');
    registry.acquire('NVDA', 'c1');
    registry.acquire('AAPL', 'c2');
    assert.equal(registry.symbolCount, 2);
    assert.equal(registry.clientCount, 2);

    registry.releaseClient('c1');
    assert.equal(registry.symbolCount, 1, 'AAPL still held by c2');
    assert.equal(registry.clientCount, 1);

    registry.releaseClient('c2');
    assert.equal(registry.symbolCount, 0);
    assert.equal(registry.clientCount, 0);
  });
});
