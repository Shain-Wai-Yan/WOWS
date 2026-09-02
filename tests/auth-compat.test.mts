import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { resolveAuthBaseURL } from '../lib/better-auth/base-url.ts';
import {
  isEmailNotVerifiedError,
  legacyEmailVerificationFilter,
} from '../lib/better-auth/legacy-email.ts';

describe('Better Auth public origin', () => {
  test('uses a valid configured HTTPS origin and removes paths', () => {
    assert.equal(
      resolveAuthBaseURL({ NODE_ENV: 'production', BETTER_AUTH_URL: 'https://example.com/api/auth/' }),
      'https://example.com',
    );
  });

  test('rejects the hostless value that produced http:///verify-email', () => {
    assert.equal(
      resolveAuthBaseURL({
        NODE_ENV: 'production',
        BETTER_AUTH_URL: 'http://',
        NEXT_PUBLIC_SITE_URL: 'https://app.example.com',
      }),
      'https://app.example.com',
    );
  });

  test('never emits an insecure production verification origin', () => {
    assert.equal(
      resolveAuthBaseURL({ NODE_ENV: 'production', BETTER_AUTH_URL: 'http://example.com' }),
      'https://wows.shainwaiyan.com',
    );
  });

  test('keeps localhost available in development', () => {
    assert.equal(resolveAuthBaseURL({ NODE_ENV: 'development' }), 'http://localhost:3000');
  });
});

describe('legacy email-verification compatibility', () => {
  test('only targets unverified records created before the migration marker existed', () => {
    assert.deepEqual(legacyEmailVerificationFilter(' OLD@Example.COM '), {
      email: 'old@example.com',
      emailVerified: { $ne: true },
      welcomeEmailSent: { $exists: false },
    });
  });

  test('recognizes Better Auth email-verification errors without matching unrelated failures', () => {
    assert.equal(isEmailNotVerifiedError({ body: { code: 'EMAIL_NOT_VERIFIED' } }), true);
    assert.equal(isEmailNotVerifiedError({ body: { code: 'INVALID_EMAIL_OR_PASSWORD' } }), false);
    assert.equal(isEmailNotVerifiedError(new Error('Email not verified')), false);
  });
});
