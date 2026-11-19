import { expect, it, vi } from 'vitest';
import { collectProviderObservations } from '../scripts/cost-provider-observations.mjs';
it('keeps database observations separate from account billing evidence', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ result: 'used_memory:1024\r\nmaxmemory:67108864\r\ntotal_commands_processed:200\r\n' }));
  const result = await collectProviderObservations({ UPSTASH_REDIS_REST_URL: 'https://test.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'test-key' }, { fetch: fetcher });
  expect(result.financialGateEligible).toBe(false);
  expect(result.observations).toContainEqual(expect.objectContaining({ name: 'used_memory', value: 1024, scopeComplete: false }));
  expect(result.observations).toContainEqual(expect.objectContaining({ provider: 'Upstash billing', confidence: 'Unavailable', value: null }));
  expect(JSON.stringify(result)).not.toContain('test-key');
});
it('does not turn authentication failures into zero usage or leak exception text', async () => {
  const result = await collectProviderObservations({ UPSTASH_REDIS_REST_URL: 'https://test.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'private-key' },
    { fetch: vi.fn().mockRejectedValue(new Error('private-key')) });
  expect(result.observations[0]).toMatchObject({ confidence: 'Unavailable', value: null });
  expect(JSON.stringify(result)).not.toContain('private-key');
});
