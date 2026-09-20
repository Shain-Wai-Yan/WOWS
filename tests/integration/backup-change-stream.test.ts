import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { resolve } from 'node:path';
import { BackupChangeMonitor } from '../../services/database-backup-job/src/change-monitor.ts';

let replica: MongoMemoryReplSet;
let client: MongoClient;

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ launchTimeout: 60_000 }],
    binary: { version: '8.2.6', downloadDir: resolve('node_modules/.cache/mongodb-memory-server') },
  });
  client = new MongoClient(replica.getUri('wows_backup_observer_test'));
  await client.connect();
}, 180_000);

afterAll(async () => {
  await client?.close();
  await replica?.stop();
});

describe('backup change-stream boundary', () => {
  it('drains delayed writes, arms on a later empty server batch, and rejects post-boundary writes', async () => {
    const db = client.db('wows_backup_observer_test');
    const stream = db.watch([], { maxAwaitTimeMS: 100, batchSize: 1 });
    const monitor = new BackupChangeMonitor();

    try {
      expect(await stream.tryNext()).toBeNull();
      expect(stream.resumeToken).toBeTruthy();

      // The write has completed, but its event is deliberately left buffered
      // until after the application permit count would have reached zero.
      await db.collection('items').insertOne({ phase: 'draining' });
      monitor.notifyDrained();

      const delayedEvent = await stream.tryNext();
      expect(delayedEvent).toBeTruthy();
      expect(monitor.noteChange()).toBe(false);
      expect(monitor.finishBoundaryPoll(true, true)).toBe(false);

      expect(await stream.tryNext()).toBeNull();
      expect(monitor.finishBoundaryPoll(true, false)).toBe(true);

      await db.collection('items').insertOne({ phase: 'frozen' });
      expect(await stream.tryNext()).toBeTruthy();
      expect(monitor.noteChange()).toBe(true);
      expect(() => monitor.assertHealthy()).toThrow(/changed during backup freeze/);
    } finally {
      await stream.close();
    }
  });
});
