import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { __test, chooseMailAccount, verificationEmailKey } from '../lib/email/delivery.ts';

const accounts = [
  { id: 'email' as const, apiKey: 'a', domain: 'email.wows.shainwaiyan.com', rateLimitPerSecond: 5 },
  { id: 'e-mail' as const, apiKey: 'b', domain: 'e-mail.wows.shainwaiyan.com', rateLimitPerSecond: 5 },
];

describe('central email delivery policy', () => {
  it('selects a healthy account using the supplied random choice', () => {
    __test.health.clear();
    assert.equal(chooseMailAccount(accounts, [], () => 0)?.id, 'email');
    assert.equal(chooseMailAccount(accounts, [], () => 0.99)?.id, 'e-mail');
  });

  it('excludes failed accounts during account-level failover', () => {
    __test.health.clear();
    assert.equal(chooseMailAccount(accounts, ['email'], () => 0.9)?.id, 'e-mail');
  });

  it('uses a stable, non-secret idempotency key for a verification link', () => {
    assert.equal(verificationEmailKey('https://wows.example/verify?a=1'), verificationEmailKey('https://wows.example/verify?a=1'));
    assert.notEqual(verificationEmailKey('https://wows.example/verify?a=1'), verificationEmailKey('https://wows.example/verify?a=2'));
  });
});
