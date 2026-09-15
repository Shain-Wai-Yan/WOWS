import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

const originalFetch = globalThis.fetch;
const originalError = console.error;

afterEach(() => {
  globalThis.fetch = originalFetch;
  console.error = originalError;
});

test('an expected Alpaca timeout falls through without a console error overlay', async () => {
  process.env.ALPACA_API_KEY = 'test-key';
  process.env.ALPACA_API_SECRET = 'test-secret';
  globalThis.fetch = async () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError'); };
  const errors: unknown[][] = [];
  console.error = (...args: unknown[]) => { errors.push(args); };

  // Import after setting credentials because the provider reads them once.
  const { getAlpacaSnapshotsPure } = await import(`../lib/providers/alpaca.ts?timeout-test=${Date.now()}`);
  assert.deepEqual(await getAlpacaSnapshotsPure(['AAPL']), {});
  assert.deepEqual(errors, []);
});
