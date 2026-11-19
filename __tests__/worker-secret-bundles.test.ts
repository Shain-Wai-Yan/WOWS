import { expect, it } from 'vitest';
import { loadSecretBundles } from '../services/inngest-worker/bootstrap.mjs';
it('loads complete boundary bundles and retains legacy deployments', () => {
  const env: Record<string, string> = { WOWS_SECRET_INTERNAL: JSON.stringify({ BOT_API_KEY: 'test-bot', BETTER_AUTH_SECRET: 'test-auth' }) };
  loadSecretBundles(env);
  expect(env.BOT_API_KEY).toBe('test-bot');
  expect(() => loadSecretBundles({ BOT_API_KEY: 'legacy' })).not.toThrow();
});
it('rejects cross-boundary injection, malformed data and conflicts without partial application', () => {
  const env = { WOWS_SECRET_INTERNAL: JSON.stringify({ BOT_API_KEY: 'test', BETTER_AUTH_SECRET: 'test', NODE_ENV: 'injected' }) };
  expect(() => loadSecretBundles(env)).toThrow('fields');
  expect('BOT_API_KEY' in env).toBe(false);
  expect(() => loadSecretBundles({ WOWS_SECRET_INTERNAL: '{bad' })).toThrow('Invalid');
  expect(() => loadSecretBundles({ BOT_API_KEY: 'old', WOWS_SECRET_INTERNAL: JSON.stringify({ BOT_API_KEY: 'new', BETTER_AUTH_SECRET: 'test' }) })).toThrow('Conflicting');
});
