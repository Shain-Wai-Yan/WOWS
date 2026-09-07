import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createEmailQueueLoop,
  TRANSACTIONAL_EMAIL_STREAMS,
} from '../services/paper-trading-worker/src/email-queue-loop.ts';

describe('paper worker email queue loop', () => {
  it('starts only one scheduler and uses the one-minute cadence', () => {
    const scheduled: Array<{ callback: () => void; delay: number }> = [];
    const loop = createEmailQueueLoop({
      dispatch: async () => ({ attempted: 0, sent: 0, queued: 0 }),
      schedule: (callback, delay) => scheduled.push({ callback, delay }),
    });

    loop.start();
    loop.start();

    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0]?.delay, 60_000);
  });

  it('drains every transactional stream before digest and records totals', async () => {
    const calls: string[][] = [];
    const loop = createEmailQueueLoop({
      dispatch: async (_limit, streams) => {
        calls.push([...streams]);
        return streams.includes('digest')
          ? { attempted: 2, sent: 1, queued: 1 }
          : { attempted: 4, sent: 3, queued: 1 };
      },
    });

    assert.equal(await loop.runOnce(), true);
    assert.deepEqual(calls, [TRANSACTIONAL_EMAIL_STREAMS, ['digest']]);
    assert.deepEqual(loop.getMetrics(), {
      totalRuns: 1,
      totalErrors: 0,
      totalAttempted: 6,
      totalSent: 4,
    });
  });

  it('prevents overlap while a drain is active', async () => {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    const loop = createEmailQueueLoop({
      dispatch: async (_limit, streams) => {
        if (!streams.includes('digest')) await blocked;
        return { attempted: 0, sent: 0, queued: 0 };
      },
    });

    const activeRun = loop.runOnce();
    assert.equal(await loop.runOnce(), false);
    release();
    assert.equal(await activeRun, true);
  });

  it('isolates drain failures and schedules another iteration', async () => {
    const calls: string[][] = [];
    const scheduled: Array<() => void> = [];
    let failTransactional = true;
    const loop = createEmailQueueLoop({
      dispatch: async (_limit, streams) => {
        calls.push([...streams]);
        if (!streams.includes('digest') && failTransactional) {
          failTransactional = false;
          throw new Error('temporary failure');
        }
        return { attempted: 1, sent: 1, queued: 0 };
      },
      schedule: (callback) => scheduled.push(callback),
      logError: () => {},
    });

    loop.start();
    scheduled.shift()?.();
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.deepEqual(calls, [TRANSACTIONAL_EMAIL_STREAMS, ['digest']]);
    assert.equal(scheduled.length, 1);
    assert.deepEqual(loop.getMetrics(), {
      totalRuns: 1,
      totalErrors: 1,
      totalAttempted: 1,
      totalSent: 1,
    });

    scheduled.shift()?.();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(calls.slice(2), [TRANSACTIONAL_EMAIL_STREAMS, ['digest']]);
    assert.equal(loop.getMetrics().totalRuns, 2);
  });
});
