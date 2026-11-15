import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const providers = vi.hoisted(() => ({ quote: vi.fn(), profile: vi.fn(), metrics: vi.fn(), news: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: () => { throw new Error('Private request data in public cache'); }, headers: () => { throw new Error('Private request data in public cache'); } }));
vi.mock('../lib/actions/finnhub.actions.ts', () => ({ getStockQuote: providers.quote, getCompanyProfile: providers.profile, getKeyMetrics: providers.metrics, getNews: providers.news }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...args: string[]) => Promise<unknown>, _key: string[], options: { revalidate: number }) => {
  const entries = new Map<string, { at: number; value: Promise<unknown> }>();
  return (...args: string[]) => {
    const key = JSON.stringify(args), entry = entries.get(key);
    if (entry && Date.now() - entry.at < options.revalidate * 1000) return entry.value;
    const value = fn(...args); entries.set(key, { at: Date.now(), value }); return value;
  };
} }));
beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-15T00:00:00Z'));
  providers.quote.mockImplementation(async (symbol) => ({ symbol, price: 100 }));
  providers.profile.mockResolvedValue({ name: 'Public company' });
  providers.metrics.mockResolvedValue({ peTTM: 15 }); providers.news.mockResolvedValue([]);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

it('uses canonical symbol cache keys across sessions and never passes user context to providers', async () => {
  const loader = await import('../lib/stock-page-data.ts');
  vi.stubEnv('TEST_SESSION_USER', 'alice');
  const a = await loader.getPublicStockPageData(' aapl ');
  vi.stubEnv('TEST_SESSION_USER', 'bob');
  const b = await loader.getPublicStockPageData('AAPL');
  vi.stubEnv('TEST_SESSION_USER', '');
  const guest = await loader.getPublicStockPageData('aapl');
  expect(a).toEqual(b); expect(guest).toEqual(a);
  expect(providers.quote.mock.calls).toEqual([['AAPL', undefined, false]]);
  expect(providers.profile.mock.calls).toEqual([['AAPL']]);
});
it('refreshes summaries in five minutes, fundamentals hourly and profiles in 24 hours', async () => {
  const { getPublicStockPageData } = await import('../lib/stock-page-data.ts');
  await getPublicStockPageData('AAPL');
  vi.advanceTimersByTime(301_000);
  await getPublicStockPageData('AAPL');
  expect(providers.quote).toHaveBeenCalledTimes(2); expect(providers.metrics).toHaveBeenCalledTimes(1);
  expect(providers.profile).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(3600_000);
  await getPublicStockPageData('AAPL');
  expect(providers.metrics).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(86400_000);
  await getPublicStockPageData('AAPL');
  expect(providers.profile).toHaveBeenCalledTimes(2);
});
it('keeps exchange-qualified symbols separate and never fetches a US profile for foreign listings', async () => {
  const { getPublicStockPageData, getPublicStockPageNews } = await import('../lib/stock-page-data.ts');
  const data = await getPublicStockPageData('REL.L');
  await getPublicStockPageNews('REL.L');
  expect(data.profile).toBeNull(); expect(data.metrics).toBeNull();
  expect(providers.profile).not.toHaveBeenCalled(); expect(providers.news).toHaveBeenCalledWith(['REL.L']);
});
it('does not issue requests for malformed symbols and tolerates upstream failure', async () => {
  const { getPublicStockPageData, getPublicStockPageNews } = await import('../lib/stock-page-data.ts');
  expect(await getPublicStockPageData('<script>')).toEqual({ quote: null, profile: null, metrics: null });
  expect(await getPublicStockPageNews('')).toEqual([]); expect(providers.quote).not.toHaveBeenCalled();
  providers.quote.mockRejectedValue(new Error('Unavailable'));
  expect((await getPublicStockPageData('AAPL')).quote).toBeNull();
});
