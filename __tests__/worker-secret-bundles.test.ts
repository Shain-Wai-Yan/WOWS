import { expect, it } from 'vitest';
import { loadSecretBundles } from '../services/inngest-worker/bootstrap.mjs';
it('loads complete boundary bundles and retains legacy deployments', () => {
  const env: Record<string, string> = { WOWS_SECRET_INTERNAL: JSON.stringify({ BOT_API_KEY: 'test-bot', BETTER_AUTH_SECRET: 'test-auth' }) };
  loadSecretBundles(env);
  expect(env.BOT_API_KEY).toBe('test-bot');
  expect(() => loadSecretBundles({ BOT_API_KEY: 'legacy' })).not.toThrow();
});
it('loads optional R2 credentials in PERSISTENCE without breaking legacy bundles', () => {
  const basePersistence = {
    MONGODB_URI: 'm',
    TURSO_DATABASE_URL: 't',
    TURSO_AUTH_TOKEN: 'a',
    UPSTASH_REDIS_REST_URL: 'u',
    UPSTASH_REDIS_REST_TOKEN: 'r',
  };
  const legacyEnv: Record<string, string> = { WOWS_SECRET_PERSISTENCE: JSON.stringify(basePersistence) };
  expect(() => loadSecretBundles(legacyEnv)).not.toThrow();
  expect(legacyEnv.MACRO_R2_ACCESS_KEY_ID).toBeUndefined();

  const updatedEnv: Record<string, string> = {
    WOWS_SECRET_PERSISTENCE: JSON.stringify({
      ...basePersistence,
      MACRO_R2_ACCESS_KEY_ID: 'macro-ak',
      MACRO_R2_SECRET_ACCESS_KEY: 'macro-sk',
    }),
  };
  loadSecretBundles(updatedEnv);
  expect(updatedEnv.MACRO_R2_ACCESS_KEY_ID).toBe('macro-ak');
  expect(updatedEnv.MACRO_R2_SECRET_ACCESS_KEY).toBe('macro-sk');

  expect(() =>
    loadSecretBundles({
      WOWS_SECRET_PERSISTENCE: JSON.stringify({ ...basePersistence, MACRO_R2_ACCESS_KEY_ID: '' }),
    }),
  ).toThrow('fields');
});
it('rejects cross-boundary injection, malformed data and conflicts without partial application', () => {
  const env = { WOWS_SECRET_INTERNAL: JSON.stringify({ BOT_API_KEY: 'test', BETTER_AUTH_SECRET: 'test', NODE_ENV: 'injected' }) };
  expect(() => loadSecretBundles(env)).toThrow('fields');
  expect('BOT_API_KEY' in env).toBe(false);
  expect(() => loadSecretBundles({ WOWS_SECRET_INTERNAL: '{bad' })).toThrow('Invalid');
  expect(() => loadSecretBundles({ BOT_API_KEY: 'old', WOWS_SECRET_INTERNAL: JSON.stringify({ BOT_API_KEY: 'new', BETTER_AUTH_SECRET: 'test' }) })).toThrow('Conflicting');
});
