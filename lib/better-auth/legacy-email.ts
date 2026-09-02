import { connectToDatabase } from '../../database/mongoose.ts';
import { guardedDb, withWritePermit } from '../../database/backup-gate.ts';

export function legacyEmailVerificationFilter(email: string) {
  return {
    email: email.trim().toLowerCase(),
    emailVerified: { $ne: true },
    // Added together with mandatory verification. Its absence is the durable
    // boundary between pre-verification accounts and newly protected accounts.
    welcomeEmailSent: { $exists: false },
  } as const;
}

/**
 * Trust a password-authenticated account created before verification existed.
 * This must only be called after Better Auth has returned EMAIL_NOT_VERIFIED,
 * because that response occurs after the password has been validated.
 */
export async function verifyLegacyEmailAccount(email: string): Promise<boolean> {
  try {
    const mongoose = await connectToDatabase();
    const rawDb = mongoose.connection.db;
    const db = rawDb && guardedDb(rawDb);
    if (!db) return false;

    const result = await withWritePermit('better-auth.legacy-email-verification', () => db.collection('user').updateOne(
      legacyEmailVerificationFilter(email),
      {
        $set: {
          emailVerified: true,
          // A legacy account should not receive the new-account welcome flow.
          welcomeEmailSent: true,
          updatedAt: new Date(),
        },
      },
    ));
    return result.modifiedCount === 1;
  } catch (error) {
    console.error('[auth] could not apply legacy email-verification compatibility', error);
    return false;
  }
}

export function isEmailNotVerifiedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const body = 'body' in error ? error.body : undefined;
  return Boolean(
    body
    && typeof body === 'object'
    && 'code' in body
    && body.code === 'EMAIL_NOT_VERIFIED',
  );
}
