/**
 * Coordinates the hand-off from permitted writes to an armed change-stream
 * observer. A poll that was already in flight when draining completed cannot
 * establish the boundary; the server must return an empty batch for a poll
 * started afterwards.
 */
export class BackupDataChangedError extends Error {
  readonly code = 'BACKUP_DATA_CHANGED';

  constructor() {
    super('Application data changed during backup freeze');
    this.name = 'BackupDataChangedError';
  }
}

export function isBackupDataChangedError(error: unknown): error is BackupDataChangedError {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { code?: unknown }).code === 'BACKUP_DATA_CHANGED';
}

export class BackupChangeMonitor {
  private armed = false;
  private drainComplete = false;
  private invalidated = false;
  private failure: Error | null = null;

  noteChange(): boolean {
    if (!this.armed) return false;
    this.invalidated = true;
    return true;
  }

  noteFailure(error: unknown): Error {
    this.failure = error instanceof Error ? error : new Error(String(error));
    return this.failure;
  }

  notifyDrained(): void {
    this.drainComplete = true;
  }

  /**
   * Returns true when an empty server batch completes a requested boundary.
   * The first boundary arms the observer; later boundaries prove that every
   * change through a critical backup phase has been inspected.
   */
  finishBoundaryPoll(startedForBoundary: boolean, receivedChange: boolean): boolean {
    if (!startedForBoundary || receivedChange) return false;
    if (!this.drainComplete) throw new Error('Backup write drain boundary has not been established');
    this.assertHealthy();
    this.armed = true;
    return true;
  }

  assertHealthy(): void {
    if (this.failure) throw this.failure;
    if (this.invalidated) throw new BackupDataChangedError();
  }
}
