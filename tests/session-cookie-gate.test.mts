import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSessionFromHeaders } from '../lib/better-auth/session.ts';
import { shouldEnableOtel } from '../instrumentation.ts';

test('resolveSessionFromHeaders skips getAuth() and MongoDB when no Better Auth session cookie is present', async () => {
  let authInitialized = false;
  const fakeLoadAuth = async () => {
    authInitialized = true;
    throw new Error('getAuth() must not be called for anonymous requests');
  };

  // 1. Completely empty headers (bots, crawlers)
  const emptyResult = await resolveSessionFromHeaders(new Headers(), fakeLoadAuth as never);
  assert.equal(emptyResult, null);
  assert.equal(authInitialized, false);

  // 2. Unrelated analytics/theme cookies only
  const unrelatedCookies = new Headers({
    cookie: '_ga=GA1.1.123456; theme=dark; cf_clearance=xyz',
  });
  const unrelatedResult = await resolveSessionFromHeaders(unrelatedCookies, fakeLoadAuth as never);
  assert.equal(unrelatedResult, null);
  assert.equal(authInitialized, false);
});

test('resolveSessionFromHeaders invokes Better Auth for standard and __Secure- session cookies', async () => {
  const calls: string[] = [];
  const fakeSession = {
    user: { id: 'user-123', email: 'trader@wows.example' },
    session: { id: 'sess-123' },
  };

  const fakeLoadAuth = async () => ({
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        calls.push(headers.get('cookie') ?? '');
        return fakeSession;
      },
    },
  });

  // Standard HTTP/localhost cookie
  const standardHeaders = new Headers({
    cookie: 'better-auth.session_token=token-abc.signature',
  });
  const stdSession = await resolveSessionFromHeaders(standardHeaders, fakeLoadAuth as never);
  assert.deepEqual(stdSession, fakeSession);
  assert.equal(calls.length, 1);

  // Production HTTPS __Secure- prefixed cookie
  const secureHeaders = new Headers({
    cookie: '__Secure-better-auth.session_token=token-secure.signature',
  });
  const secSession = await resolveSessionFromHeaders(secureHeaders, fakeLoadAuth as never);
  assert.deepEqual(secSession, fakeSession);
  assert.equal(calls.length, 2);
});

test('shouldEnableOtel gates OpenTelemetry registration on exporter configuration', () => {
  assert.equal(shouldEnableOtel({}), false);
  assert.equal(shouldEnableOtel({ OTEL_EXPORTER_OTLP_ENDPOINT: '   ' }), false);
  assert.equal(shouldEnableOtel({ VERCEL_OTEL_ENABLED: 'false' }), false);

  assert.equal(
    shouldEnableOtel({ OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otlp-gateway-prod-us-east-0.grafana.net/otlp' }),
    true,
  );
  assert.equal(shouldEnableOtel({ VERCEL_OTEL_ENABLED: 'true' }), true);
  assert.equal(shouldEnableOtel({ VERCEL_OTEL_ENABLED: '1' }), true);
});

