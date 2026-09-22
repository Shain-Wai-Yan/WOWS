import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('reads multiple warm candle series in one batch and isolates misses', async () => {
  const databasePath = join(tmpdir(), `wows-warm-batch-${process.pid}-${Date.now()}.db`);
  process.env.TURSO_DATABASE_URL = `file:${databasePath}`;
  delete process.env.TURSO_AUTH_TOKEN;

  const { readSeriesBatch, writeSeries } = await import(
    `../lib/warm-cache/store.ts?batch-store-test=${Date.now()}`
  );
  const payload = {
    t: [100, 200],
    o: [10, 11],
    h: [12, 13],
    l: [9, 10],
    c: [11, 12],
    v: [1_000, 1_200],
  };

  await writeSeries('AAPL', 'D', payload);
  await writeSeries('MSFT', 'D', { ...payload, c: [21, 22] });

  const result = await readSeriesBatch(['aapl', 'MSFT', 'MISSING', 'AAPL'], 'D');
  assert.deepEqual(Object.keys(result).sort(), ['AAPL', 'MSFT']);
  assert.deepEqual(result.AAPL.payload, payload);
  assert.deepEqual(result.MSFT.payload.c, [21, 22]);
  assert.equal(result.MISSING, undefined);
});
