import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { POST } from '../app/api/macro/sync/route';

const { getRedis, get, set, evaluate, resolveBatch, revalidatePath } = vi.hoisted(() => ({
  getRedis: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  evaluate: vi.fn(),
  resolveBatch: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('../lib/redis/client.ts', () => ({ getRedis }));
vi.mock('../lib/macro/providers/index.ts', () => ({ macroEngine: { resolveBatch, getProvider: () => null } }));
vi.mock('next/cache', () => ({ revalidatePath }));

const request = (headers: HeadersInit = {}) => new Request('https://example.com/api/macro/sync', { method: 'POST', headers });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CRON_SECRET', 'fixture-macro-secret');
  getRedis.mockReturnValue({ get, set, eval: evaluate });
  get.mockResolvedValue(null);
  set.mockResolvedValue('OK');
  evaluate.mockResolvedValue(1);
  resolveBatch.mockResolvedValue([]);
});

afterEach(() => vi.unstubAllEnvs());

test('fails closed for missing and invalid credentials before accessing Redis', async () => {
  const browser = request({ 'sec-fetch-site': 'same-origin', referer: 'https://example.com/economy' });
  expect((await POST(browser)).status).toBe(401);
  expect((await POST(request({ authorization: 'Bearer wrong' }))).status).toBe(401);
  vi.stubEnv('CRON_SECRET', '');
  expect((await POST(browser)).status).toBe(503);
  expect(getRedis).not.toHaveBeenCalled();
});

test('allows one refresh at a time and publishes under the owner token', async () => {
  const job = request({ authorization: 'Bearer fixture-macro-secret' });
  set.mockResolvedValueOnce('OK').mockResolvedValueOnce(null);
  const entered = Promise.withResolvers<void>();
  const pending = Promise.withResolvers<unknown[]>();
  resolveBatch.mockImplementationOnce(() => {
    entered.resolve();
    return pending.promise;
  });

  const first = POST(job);
  await entered.promise;
  try {
    const second = await POST(job);
    expect(second.status).toBe(409);
    expect(second.headers.get('retry-after')).toBe('30');
    expect(resolveBatch).toHaveBeenCalledTimes(1);
    expect(evaluate).not.toHaveBeenCalled();
  } finally {
    pending.resolve([]);
  }
  expect((await first).status).toBe(200);

  const [lockKey, token, options] = set.mock.calls[0];
  expect(options).toEqual({ nx: true, ex: 360 });
  expect(evaluate.mock.calls[0][1][0]).toBe(lockKey);
  expect(evaluate.mock.calls[0][2][0]).toBe(token);
  expect(evaluate.mock.calls[1].slice(1)).toEqual([[lockKey], [token]]);
  expect(revalidatePath).toHaveBeenCalledWith('/economy');
});

test('preserves a published result and fails safely when Redis or lock ownership is lost', async () => {
  const job = request({ authorization: 'Bearer fixture-macro-secret' });
  const previous = { success: true, profilesCount: 177, banksCount: 39, syncedAt: '2026-11-25T00:00:00Z' };
  get.mockResolvedValueOnce(previous);
  expect(await (await POST(job)).json()).toEqual(previous);
  expect(set).not.toHaveBeenCalled();

  get.mockRejectedValueOnce(new Error('Redis unavailable'));
  expect((await POST(job)).status).toBe(503);
  expect(resolveBatch).not.toHaveBeenCalled();

  evaluate.mockResolvedValueOnce(0);
  expect((await POST(job)).status).toBe(503);
  expect(evaluate).toHaveBeenCalledTimes(2);
  expect(revalidatePath).not.toHaveBeenCalled();
});
