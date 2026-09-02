import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  normalizeRecoveryEmail,
  RESET_PASSWORD_MAX_LENGTH,
  RESET_PASSWORD_MIN_LENGTH,
  RESET_PASSWORD_TOKEN_TTL_SECONDS,
  RESET_REQUEST_RATE_LIMIT,
  RESET_SUBMISSION_RATE_LIMIT,
  validateResetPassword,
} from '../lib/better-auth/password-recovery.ts';
import { __test as emailTest, passwordResetEmailKey } from '../lib/email/delivery.ts';

describe('password recovery policy', () => {
  it('uses one-hour, one-time reset tokens', () => {
    assert.equal(RESET_PASSWORD_TOKEN_TTL_SECONDS, 60 * 60);
  });

  it('limits reset emails more tightly than reset submissions', () => {
    assert.deepEqual(RESET_REQUEST_RATE_LIMIT, { window: 15 * 60, max: 3 });
    assert.deepEqual(RESET_SUBMISSION_RATE_LIMIT, { window: 15 * 60, max: 10 });
  });

  it('normalizes valid emails and rejects malformed recovery requests', () => {
    assert.equal(normalizeRecoveryEmail(' USER@Example.com '), 'user@example.com');
    assert.equal(normalizeRecoveryEmail('not-an-email'), null);
    assert.equal(normalizeRecoveryEmail(null), null);
  });

  it('enforces the password boundaries used by Better Auth', () => {
    assert.match(validateResetPassword('short') ?? '', /at least/);
    assert.equal(validateResetPassword('a'.repeat(RESET_PASSWORD_MIN_LENGTH)), null);
    assert.equal(validateResetPassword('a'.repeat(RESET_PASSWORD_MAX_LENGTH)), null);
    assert.match(validateResetPassword('a'.repeat(RESET_PASSWORD_MAX_LENGTH + 1)) ?? '', /at most/);
  });

  it('derives stable, opaque idempotency keys from reset URLs', () => {
    const first = passwordResetEmailKey('https://wows.example/api/auth/reset-password/token-a');
    assert.equal(first, passwordResetEmailKey('https://wows.example/api/auth/reset-password/token-a'));
    assert.notEqual(first, passwordResetEmailKey('https://wows.example/api/auth/reset-password/token-b'));
    assert.doesNotMatch(first, /token-a/);
  });

  it('prioritizes password recovery alongside account verification', () => {
    assert.equal(emailTest.priorityForStream('password-reset'), 100);
    assert.equal(emailTest.priorityForStream('digest'), 10);
  });
});
