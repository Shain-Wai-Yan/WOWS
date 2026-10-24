import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { getGoogleOAuthConfig } from '../lib/better-auth/google-oauth.ts';
import { getOAuthErrorMessage } from '../lib/better-auth/oauth-errors.ts';

describe('Google OAuth configuration', () => {
  test('uses a complete server-only credential pair', () => {
    assert.deepEqual(getGoogleOAuthConfig({
      GOOGLE_CLIENT_ID: ' client-id ',
      GOOGLE_CLIENT_SECRET: ' client-secret ',
    }), {
      clientId: 'client-id',
      clientSecret: 'client-secret',
    });
  });

  test('does not enable Google with missing or partial credentials', () => {
    assert.equal(getGoogleOAuthConfig({}), null);
    assert.equal(getGoogleOAuthConfig({ GOOGLE_CLIENT_ID: 'client-id' }), null);
    assert.equal(getGoogleOAuthConfig({ GOOGLE_CLIENT_SECRET: 'client-secret' }), null);
  });
});

describe('Google OAuth errors', () => {
  test('gives an actionable message for a protected unverified account', () => {
    const message = getOAuthErrorMessage('account_not_linked');
    assert.match(message, /password/i);
    assert.match(message, /verify/i);
  });

  test('handles cancellation, expired state, and configuration errors', () => {
    assert.match(getOAuthErrorMessage('access_denied'), /cancelled/i);
    assert.match(getOAuthErrorMessage('state_mismatch'), /expired/i);
    assert.match(getOAuthErrorMessage('oauth_provider_not_found'), /temporarily unavailable/i);
  });

  test('uses a non-sensitive fallback for unknown provider errors', () => {
    const message = getOAuthErrorMessage('unexpected_provider_failure');
    assert.doesNotMatch(message, /account exists/i);
    assert.match(message, /try again/i);
  });
});
