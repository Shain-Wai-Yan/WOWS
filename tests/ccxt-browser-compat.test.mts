import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patchCcxtBrowserTimeout, normalizeCcxtBrowserMessageEvent } from '../lib/market-engine/ccxt-browser-compat.ts';

test('browser connection timeout rejects and closes with an allowed code, idempotently', () => {
  class TimeoutError extends Error {}
  const prototype: Record<PropertyKey, unknown> = {};
  patchCcxtBrowserTimeout(prototype, TimeoutError);
  const patched = prototype.onConnectionTimeout;
  patchCcxtBrowserTimeout(prototype, TimeoutError);
  assert.equal(prototype.onConnectionTimeout, patched);
  let failure: Error | undefined;
  const codes: (number | undefined)[] = [];
  const client = Object.assign(Object.create(prototype), {
    url: 'wss://example.invalid', isOpen: () => false,
    onError: (error: Error) => { failure = error; },
    connection: { close: (code?: number) => {
      assert.ok(code === undefined || code === 1000 || (code >= 3000 && code <= 4999));
      codes.push(code);
    } },
  });
  assert.doesNotThrow(() => client.onConnectionTimeout());
  assert.ok(failure instanceof TimeoutError);
  assert.deepEqual(codes, [1000]);
  client.isOpen = () => true;
  client.onConnectionTimeout();
  assert.deepEqual(codes, [1000]);
});

test('binary transport compatibility still decodes ArrayBuffer frames', () => {
  const event = normalizeCcxtBrowserMessageEvent({ data: new TextEncoder().encode('pong').buffer });
  assert.ok(event.data instanceof Uint8Array);
  assert.equal(event.data.toString(), 'pong');
});
