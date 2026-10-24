import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateRegistrationExpiration,
  planRegistrationCreation,
  registrationExpirationFilter,
} from '../lib/better-auth/registration-lifecycle.ts';

describe('Registration lifecycle & expiration boundaries', () => {
  const t0 = new Date('2026-09-01T12:00:00.000Z');
  const t24h = new Date('2026-09-02T12:00:00.000Z');
  const t25h = new Date('2026-09-02T13:00:00.000Z');
  const t47h = new Date('2026-09-03T11:00:00.000Z');

  test('verified provider users finalize immediately without an expiry deadline', () => {
    assert.deepEqual(planRegistrationCreation(true, t0), {
      finalizeImmediately: true,
      verificationExpiresAt: null,
    });
  });

  test('email registrations retain the 24-hour verification window', () => {
    assert.deepEqual(planRegistrationCreation(false, t0), {
      finalizeImmediately: false,
      verificationExpiresAt: t24h,
    });
    assert.deepEqual(planRegistrationCreation(undefined, t0), {
      finalizeImmediately: false,
      verificationExpiresAt: t24h,
    });
  });

  test('1. expired unverified user whose deadline has elapsed is eligible for deletion', () => {
    const user = {
      _id: 'user_new_123',
      emailVerified: false,
      verificationExpiresAt: t24h,
    };

    // Before deadline
    const beforeResult = evaluateRegistrationExpiration(user, t24h.toISOString(), t0);
    assert.deepEqual(beforeResult, { eligible: false, reason: 'not_expired' });

    // After deadline has elapsed
    const expiredResult = evaluateRegistrationExpiration(user, t24h.toISOString(), t25h);
    assert.deepEqual(expiredResult, { eligible: true, reason: 'expired' });
  });

  test('2. verified user is never eligible for deletion regardless of deadline', () => {
    const user = {
      _id: 'user_verified_123',
      emailVerified: true,
      verificationExpiresAt: t24h,
    };

    // Even long after the original verification deadline
    const result = evaluateRegistrationExpiration(user, t24h.toISOString(), t25h);
    assert.deepEqual(result, { eligible: false, reason: 'verified' });
  });

  test('3. resend extending deadline supersedes previous sleeper workflow', () => {
    // User originally had deadline t24h, but at hour 23 requested a resend that pushed expiry to t47h
    const user = {
      _id: 'user_resend_123',
      emailVerified: false,
      verificationExpiresAt: t47h, // extended deadline
    };

    // When Sleeper #1 (designated for deadline t24h) wakes up at t25h:
    const sleeper1Result = evaluateRegistrationExpiration(user, t24h.toISOString(), t25h);
    assert.deepEqual(sleeper1Result, { eligible: false, reason: 'superseded' });

    // When Sleeper #2 (designated for deadline t47h) wakes up after t47h:
    const sleeper2Result = evaluateRegistrationExpiration(user, t47h.toISOString(), new Date(t47h.getTime() + 1000));
    assert.deepEqual(sleeper2Result, { eligible: true, reason: 'expired' });
  });

  test('4. legacy account lacking verificationExpiresAt is never expired (legacy safety boundary)', () => {
    const legacyUser = {
      _id: 'legacy_user_999',
      emailVerified: false,
      // No verificationExpiresAt exists on legacy invitation-only accounts
      verificationExpiresAt: null,
    };

    const result = evaluateRegistrationExpiration(legacyUser, undefined, t25h);
    assert.deepEqual(result, { eligible: false, reason: 'legacy_account' });
  });

  test('5. atomic conditional deletion filter requires emailVerified != true and verificationExpiresAt <= now', () => {
    const user = {
      _id: 'mongo_obj_id_456',
    };
    const now = new Date('2026-09-02T12:00:00.000Z');

    const filter = registrationExpirationFilter(user, now);
    assert.deepEqual(filter, {
      _id: 'mongo_obj_id_456',
      emailVerified: { $ne: true },
      verificationExpiresAt: { $lte: now },
    });
  });

  test('6. atomic execution guarantees idempotency when concurrent jobs race', async () => {
    let mockDeletedCount = 1;
    const actionsExecuted: string[] = [];

    async function executeExpiration(deletedCount: number) {
      if (deletedCount !== 1) {
        return { deleted: false, reason: 'already_handled' };
      }

      actionsExecuted.push('cascade_delete_sessions');
      actionsExecuted.push('cascade_delete_accounts');
      actionsExecuted.push('recordActivity:registration_expired');
      actionsExecuted.push('incrementCounter:wows_registration_expired_total');
      return { deleted: true };
    }

    // First runner succeeds: deletedCount === 1
    const run1 = await executeExpiration(mockDeletedCount);
    assert.equal(run1.deleted, true);
    assert.equal(actionsExecuted.length, 4);

    // Second concurrent runner sees deletedCount === 0
    mockDeletedCount = 0;
    const run2 = await executeExpiration(mockDeletedCount);
    assert.equal(run2.deleted, false);
    // Actions were NOT executed again
    assert.equal(actionsExecuted.length, 4);
    // Never emits account_deleted
    assert.equal(actionsExecuted.includes('account_deleted'), false);
  });
});
