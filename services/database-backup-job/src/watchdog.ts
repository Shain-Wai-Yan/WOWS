import { recoverExpiredBackupGate } from '../../../database/backup-gate.ts';
import { disconnectFromDatabase } from '../../../database/mongoose.ts';
import { sendBackupAlert } from '../../../lib/backup/alert.ts';

async function main(): Promise<void> {
  try {
    const recovered = await recoverExpiredBackupGate();
    if (recovered) {
      // Northflank records stdout/stderr and should notify on this non-zero exit.
      // A separate alert integration can consume this exact signal later.
      console.error('[backup-watchdog] recovered an expired write freeze');
      await sendBackupAlert('backup-gate-recovered', 'The independent watchdog released an expired backup write gate.');
      process.exitCode = 1;
    } else {
      console.log('[backup-watchdog] gate healthy');
    }
  } finally {
    await disconnectFromDatabase().catch(() => {});
  }
}

main().catch((error) => {
  console.error('[backup-watchdog] fatal', error);
  process.exitCode = 1;
});
