import type { PlaceOrderInput } from './types.ts';

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export class PendingSubmissionCorruptError extends Error {}

function parse(raw: string | null): Record<string, string> | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (Object.values(value).some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(id))) return null;
    return value as Record<string, string>;
  } catch {
    return null;
  }
}

function read(storage: Storage, key: string): Record<string, string> {
  const raw = storage.getItem(key);
  const value = parse(raw);
  if (value) return value;
  const backupRaw = storage.getItem(`${key}:backup`);
  const backup = parse(backupRaw);
  if (backup) {
    storage.setItem(key, JSON.stringify(backup));
    return backup;
  }
  if (raw === null && backupRaw === null) return {};
  // Losing an unresolved ID is ambiguous: do not silently mint a new ID and
  // possibly repeat an accepted trade. The UI offers review and explicit reset.
  throw new PendingSubmissionCorruptError('Saved order confirmations are damaged');
}

function write(storage: Storage, key: string, pending: Record<string, string>) {
  const value = JSON.stringify(pending);
  // Write the recovery copy first; any successful submission has two copies.
  storage.setItem(`${key}:backup`, value);
  storage.setItem(key, value);
}

/** Only called after the user reviews orders and explicitly confirms reset. */
export function resetPendingSubmissions(storage: Storage, userId: string): void {
  write(storage, `paper-order-pending:v1:${userId}`, {});
}

/** Keep every unresolved intent, including when a user edits then restores it. */
export function pendingSubmission(storage: Storage, userId: string, input: PlaceOrderInput, newId: () => string) {
  const key = `paper-order-pending:v1:${userId}`;
  const fingerprint = JSON.stringify(input);
  const pending = read(storage, key);
  const requestId = typeof pending[fingerprint] === 'string' ? pending[fingerprint] : newId();
  pending[fingerprint] = requestId;
  write(storage, key, pending);
  return { requestId, key, fingerprint };
}

export function completeSubmission(storage: Storage, submission: ReturnType<typeof pendingSubmission>): void {
  const pending = read(storage, submission.key);
  // An older response must never clear another in-flight order's retry ID.
  if (pending[submission.fingerprint] !== submission.requestId) return;
  delete pending[submission.fingerprint];
  write(storage, submission.key, pending);
}
