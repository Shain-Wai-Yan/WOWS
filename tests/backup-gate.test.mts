import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_MAINTENANCE_MESSAGE,
  BackupWriteBlockedError,
  assertWritePermit,
  backupGateEnabled,
  isBackupWriteBlockedError,
} from '../database/backup-gate.ts';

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
