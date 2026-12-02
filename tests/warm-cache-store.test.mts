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

test('merges deltas, records unchanged checks, rejects a stale writer, and replaces the base atomically', async () => {
  process.env.TURSO_DATABASE_URL = `file:${join(tmpdir(), `wows-warm-delta-${process.pid}-${Date.now()}.db`)}`;
  const { readSeries, readRefreshStates, writeRefreshBatch, writeSeries } = await import(
    `../lib/warm-cache/store.ts?delta-store-test=${Date.now()}`
  );
  const { warmPayload } = await import('../lib/warm-cache/window.ts');
  const now = Date.now();
  const bar = { time: Math.floor(now / 1000) - 86_400, open: 10, high: 12, low: 9, close: 11, volume: 1_000 };
  const next = { ...bar, time: bar.time + 86_400, close: 12 };
  await writeSeries('AAPL', 'D', warmPayload([bar]));
  const state = async () => (await readRefreshStates(['AAPL'], 'D')).get('AAPL')!;
  const previous = await state();
  const append = { symbol: 'AAPL', kind: 'incremental' as const, previous, changes: [next], recent: [bar, next], deltaCount: 1 };
  assert.deepEqual([...await writeRefreshBatch('D', [append], now)], ['AAPL']);
  assert.deepEqual([...await writeRefreshBatch('D', [append], now)], []);
  assert.deepEqual((await readSeries('AAPL', 'D'))?.payload, warmPayload([bar, next]));

  await writeRefreshBatch('D', [{ ...append, previous: await state(), changes: [] }], now + 10_000);
  assert.equal((await state()).deltaCount, 1);
  assert.equal((await readSeries('AAPL', 'D'))?.lastTime, next.time);
  assert.equal((await readSeries('AAPL', 'D'))?.updatedAt, now + 10_000);

  const revised = { ...bar, close: 10 };
  await writeRefreshBatch('D', [{ symbol: 'AAPL', kind: 'full', previous: await state(), bars: [revised, next] }], now + 20_000);
  assert.equal((await state()).deltaCount, 0);
  assert.deepEqual((await readSeries('AAPL', 'D'))?.payload, warmPayload([revised, next]));
});
