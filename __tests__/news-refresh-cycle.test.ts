import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ market: vi.fn(), crypto: vi.fn() }));
vi.mock('../lib/news/refresh.ts', () => ({ refreshNewsSnapshot: mocks.market }));
vi.mock('../lib/market-engine/crypto-news/refresh.ts', () => ({ refreshCryptoNewsSnapshot: mocks.crypto }));
beforeEach(() => { vi.resetAllMocks(); });

it('publishes both pipelines from one durable job cycle', async () => {
  mocks.market.mockResolvedValue({ published: true, count: 3 }); mocks.crypto.mockResolvedValue({ published: true, count: 4 });
  const { refreshNewsCycle } = await import('../lib/news/refresh-cycle.ts');
  expect(await refreshNewsCycle()).toEqual({ market: { published: true, count: 3 }, crypto: { published: true, count: 4 } });
});
it('waits for successful pipeline publication before propagating another failure for retry', async () => {
  let persisted = false;
  mocks.market.mockRejectedValue(new Error('Global provider outage'));
  mocks.crypto.mockImplementation(async () => { await Promise.resolve(); persisted = true; return { published: true, count: 4 }; });
  const { refreshNewsCycle } = await import('../lib/news/refresh-cycle.ts');
  await expect(refreshNewsCycle()).rejects.toThrow('snapshots were preserved');
  expect(persisted).toBe(true);
});
