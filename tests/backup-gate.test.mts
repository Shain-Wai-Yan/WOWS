import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  BACKUP_MAINTENANCE_MESSAGE,
  BackupWriteBlockedError,
  assertWritePermit,
  backupGateEnabled,
  isBackupWriteBlockedError,
} from '../database/backup-gate.ts';
import {
  BackupChangeMonitor,
  BackupDataChangedError,
  isBackupDataChangedError,
} from '../services/database-backup-job/src/change-monitor.ts';

test('backup gate is opt-in outside production jobs', async () => {
  const prior = process.env.BACKUP_GATE_ENABLED;
  delete process.env.BACKUP_GATE_ENABLED;
  assert.equal(backupGateEnabled(), false);
  await assertWritePermit();
  if (prior === undefined) delete process.env.BACKUP_GATE_ENABLED;
  else process.env.BACKUP_GATE_ENABLED = prior;
});

test('a protected write requires a scoped permit when the gate is enabled', async () => {
  const prior = process.env.BACKUP_GATE_ENABLED;
  process.env.BACKUP_GATE_ENABLED = 'true';
  await assert.rejects(assertWritePermit(), BackupWriteBlockedError);
  if (prior === undefined) delete process.env.BACKUP_GATE_ENABLED;
  else process.env.BACKUP_GATE_ENABLED = prior;
});

test('backup maintenance errors have a stable, action-safe identity and message', () => {
  const error = new BackupWriteBlockedError();
  assert.equal(isBackupWriteBlockedError(error), true);
  assert.equal(isBackupWriteBlockedError({ code: 'BACKUP_MAINTENANCE' }), true);
  assert.equal(isBackupWriteBlockedError(new Error('unrelated')), false);
  assert.match(BACKUP_MAINTENANCE_MESSAGE, /brief maintenance/i);
});

test('lazy database thenables are adopted inside the write-permit context', async () => {
  const source = await readFile(new URL('../database/backup-gate.ts', import.meta.url), 'utf8');

  // Mongoose update/delete queries do not start until their `then` method is
  // consumed. Calling `context.run(localContext, run)` directly would restore
  // the outer context first, causing their write guard to reject a valid
  // operation as backup maintenance.
  assert.match(
    source,
    /context\.run\(localContext,\s*async \(\) => await run\(\)\)/,
  );
});

test('backup observer allows admitted writes before the drain boundary', () => {
  const monitor = new BackupChangeMonitor();

  assert.equal(monitor.noteChange(), false);
  assert.doesNotThrow(() => monitor.assertHealthy());
});

test('a poll already in flight at drain completion cannot arm the observer', () => {
  const monitor = new BackupChangeMonitor();

  monitor.notifyDrained();
  assert.equal(monitor.finishBoundaryPoll(false, false), false);
});

test('late drain events are consumed before an empty poll arms the observer', () => {
  const monitor = new BackupChangeMonitor();

  monitor.notifyDrained();
  assert.equal(monitor.noteChange(), false);
  assert.equal(monitor.finishBoundaryPoll(true, true), false);
  assert.equal(monitor.finishBoundaryPoll(true, false), true);
});

test('backup observer rejects every application change after it is armed', () => {
  const monitor = new BackupChangeMonitor();

  monitor.notifyDrained();
  assert.equal(monitor.finishBoundaryPoll(true, false), true);
  assert.equal(monitor.noteChange(), true);
  assert.throws(() => monitor.assertHealthy(), BackupDataChangedError);
});

test('backup data-change failures have a retry-safe identity', () => {
  assert.equal(isBackupDataChangedError(new BackupDataChangedError()), true);
  assert.equal(isBackupDataChangedError({ code: 'BACKUP_DATA_CHANGED' }), true);
  assert.equal(isBackupDataChangedError(new Error('Application data changed during backup freeze')), false);
});

test('an empty boundary poll can verify each critical backup phase', () => {
  const monitor = new BackupChangeMonitor();

  monitor.notifyDrained();
  assert.equal(monitor.finishBoundaryPoll(true, false), true);
  assert.equal(monitor.finishBoundaryPoll(true, false), true);
  assert.doesNotThrow(() => monitor.assertHealthy());
});

test('backup observer failures remain fatal before and after arming', () => {
  const monitor = new BackupChangeMonitor();

  monitor.noteFailure(new Error('change stream unavailable'));
  assert.throws(() => monitor.assertHealthy(), /change stream unavailable/);
  monitor.notifyDrained();
  assert.throws(() => monitor.finishBoundaryPoll(true, false), /change stream unavailable/);
});
