import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

const originalFetch = globalThis.fetch;
const originalError = console.error;

afterEach(() => {
  globalThis.fetch = originalFetch;
  console.error = originalError;
});

test('an unsupported Alpaca symbol does not discard valid snapshots or open an error overlay', async () => {
  process.env.ALPACA_API_KEY = 'test-key';
  process.env.ALPACA_API_SECRET = 'test-secret';
  globalThis.fetch = async (input) => {
    const symbols = new URL(String(input)).searchParams.get('symbols') ?? '';
    if (symbols.includes('UNSUPPORTED')) return new Response('{}', { status: 400 });
    return Response.json({ AAPL: {
      latestTrade: { p: 201 },
      prevDailyBar: { c: 200 },
      dailyBar: { v: 1_234_567 },
    } });
  };
  const errors: unknown[][] = [];
  console.error = (...args: unknown[]) => { errors.push(args); };

  const { getAlpacaSnapshotsPure } = await import(`../lib/providers/alpaca.ts?bad-symbol-test=${Date.now()}`);
  const snapshots = await getAlpacaSnapshotsPure(['AAPL', 'UNSUPPORTED']);
  assert.equal(snapshots.AAPL.price, 201);
  assert.equal(snapshots.AAPL.change, 1);
  assert.equal(snapshots.AAPL.changePercent, 0.5);
  assert.equal(snapshots.AAPL.volume, 1_234_567);
  assert.equal(snapshots.UNSUPPORTED, undefined);
  assert.deepEqual(errors, []);
});
