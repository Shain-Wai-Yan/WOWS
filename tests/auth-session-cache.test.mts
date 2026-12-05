import assert from 'node:assert/strict';
import test from 'node:test';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { browserSessionOptions, requireAuthoritativeSession } from '../lib/better-auth/session-policy.ts';

test('the browser probe uses its encrypted cache and revoked sessions cannot authorize work', async () => {
  const db = { user: [], session: [], account: [], verification: [] };
  const origin = 'https://auth-cache.example';
  const auth = betterAuth({
    baseURL: origin,
    secret: 'auth-cache-test-secret-longer-than-32-characters',
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true },
    session: browserSessionOptions,
    hooks: { before: requireAuthoritativeSession },
  });
  const call = (path: string, method: 'GET' | 'POST', cookie?: string, body?: unknown) => auth.handler(new Request(`${origin}/api/auth/${path}`, {
    method,
    headers: {
      Origin: origin,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }));

  const signUp = await call('sign-up/email', 'POST', undefined, {
    name: 'Cache Test', email: 'cache@example.test', password: 'a-long-test-password',
  });
  assert.equal(signUp.status, 200);
  const cookies = signUp.headers.getSetCookie();
  const cache = cookies.find(value => value.startsWith('__Secure-better-auth.session_data='));
  assert.ok(cache);
  assert.match(cache, /; Max-Age=300(?:;|$)/i);
  assert.match(cache, /; HttpOnly(?:;|$)/i);
  assert.match(cache, /; Secure(?:;|$)/i);
  assert.equal(cache.split(';', 1)[0].split('=')[1].split('.').length, 5, 'compact JWE');
  const cookie = cookies.map(value => value.split(';', 1)[0]).join('; ');
  assert.equal(db.session.length, 1);

  db.session.splice(0);
  const probe = await call('get-session', 'GET', cookie);
  assert.equal(probe.headers.get('cache-control'), 'no-store');
  assert.equal((await probe.json()).user.name, 'Cache Test');
  assert.equal(await auth.api.getSession({ headers: new Headers({ Cookie: cookie }) }), null);
  assert.equal((await call('update-user', 'POST', cookie, { name: 'Revoked user' })).status, 401);
  const fresh = await call('get-session?disableCookieCache=true', 'GET', cookie);
  assert.equal(await fresh.json(), null);
});
