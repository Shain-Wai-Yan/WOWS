import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKUP_TIME_ZONE, backupFinalPrefix, backupTiers } from '../lib/backup/schedule.ts';

test('daily backups use the Myanmar calendar at midnight', () => {
  // 17:30 UTC on Sep 1 is 00:00 Myanmar time on Sep 2.
  const midnightMyanmar = new Date('2026-09-01T17:30:00.000Z');
  assert.equal(BACKUP_TIME_ZONE, 'Asia/Yangon');
  assert.deepEqual(backupTiers(midnightMyanmar), ['daily']);
  assert.equal(backupFinalPrefix('daily', midnightMyanmar), 'daily/2026-09-02');
});

test('Myanmar Sunday backups receive daily and weekly immutable copies', () => {
  // This is still Saturday in UTC, proving the tier is not using UTC weekday.
  const sunday = new Date('2026-09-05T17:30:00.000Z');
  assert.deepEqual(backupTiers(sunday), ['daily', 'weekly']);
  assert.match(backupFinalPrefix('weekly', sunday), /^weekly\/2026-W\d{2}$/);
});

test('Myanmar first-of-month Sunday backups are promoted to every tier', () => {
  const overlap = new Date('2026-10-31T17:30:00.000Z');
  assert.deepEqual(backupTiers(overlap), ['daily', 'weekly', 'monthly']);
  assert.equal(backupFinalPrefix('monthly', overlap), 'monthly/2026-11');
});
