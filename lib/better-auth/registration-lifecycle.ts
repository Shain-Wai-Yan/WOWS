import type { Filter, Document, WithId, Condition, ObjectId } from 'mongodb';

export type ExpirationCheckResult =
  | { eligible: true; reason: 'expired' }
  | { eligible: false; reason: 'verified' | 'legacy_account' | 'superseded' | 'not_expired' };

export type RegistrationLifecycleUser = {
  _id?: unknown;
  email?: string | null;
  emailVerified?: boolean | null;
  verificationExpiresAt?: Date | string | null;
  [key: string]: unknown;
};

/**
 * Pure evaluation of whether a user is eligible for automatic unverified account expiration.
 *
 * Guarantees:
 * 1. Verified accounts are never expired.
 * 2. Legacy accounts (created before mandatory verification, missing `verificationExpiresAt`) are never expired.
 * 3. Sleeper workflows whose expected deadline differs from the user's current deadline (e.g. resend occurred)
 *    are marked as superseded and will not delete the user.
 * 4. Users whose deadline has not yet arrived are not expired.
 */
export function evaluateRegistrationExpiration(
  user: WithId<Document> | RegistrationLifecycleUser | Record<string, unknown>,
  expectedExpiresAt?: string,
  now = new Date(),
): ExpirationCheckResult {
  if (user.emailVerified === true) {
    return { eligible: false, reason: 'verified' };
  }

  if (!user.verificationExpiresAt) {
    return { eligible: false, reason: 'legacy_account' };
  }

  const currentExpiry = new Date(user.verificationExpiresAt as string | Date);
  if (expectedExpiresAt && currentExpiry.toISOString() !== expectedExpiresAt) {
    return { eligible: false, reason: 'superseded' };
  }

  if (now.getTime() < currentExpiry.getTime()) {
    return { eligible: false, reason: 'not_expired' };
  }

  return { eligible: true, reason: 'expired' };
}

/**
 * Atomic conditional deletion filter.
 * Ensures the deletion succeeds if and only if the user remains unverified and the deadline has passed.
 */
export function registrationExpirationFilter(
  user: { _id?: unknown },
  now = new Date(),
): Filter<Document> {
  return {
    _id: user._id as Condition<ObjectId>,
    emailVerified: { $ne: true },
    verificationExpiresAt: { $lte: now },
  };
}
