import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSignupSecurityConfig } from '../lib/better-auth/signup-security.ts';

describe('public signup security configuration', () => {
  it('permits local development without production services', () => {
    const config = getSignupSecurityConfig({ NODE_ENV: 'development' });
    assert.equal(config.isReady, true);
    assert.equal(config.turnstileSecretKey, null);
  });

  it('fails closed in production until every public-signup dependency exists', () => {
    assert.equal(getSignupSecurityConfig({ NODE_ENV: 'production' }).isReady, false);
    assert.equal(getSignupSecurityConfig({
      NODE_ENV: 'production',
      TURNSTILE_SECRET_KEY: 'secret',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site-key',
    }).isReady, false);
  });

  it('enables protected public signup only with Turnstile and email configured', () => {
    const config = getSignupSecurityConfig({
      NODE_ENV: 'production',
      TURNSTILE_SECRET_KEY: 'secret',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site-key',
      RESEND_API_KEY: 'resend-key',
    });
    assert.equal(config.isReady, true);
    assert.equal(config.turnstileSecretKey, 'secret');
  });

  it('recognises the two-account Resend configuration during migration', () => {
    const config = getSignupSecurityConfig({
      NODE_ENV: 'production',
      TURNSTILE_SECRET_KEY: 'secret',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site-key',
      RESEND_E_MAIL_API_KEY: 'account-b-key',
    });
    assert.equal(config.isReady, true);
  });
});
