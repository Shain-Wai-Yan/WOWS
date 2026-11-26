import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const provider = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('../lib/actions/finnhub.actions.ts', () => ({ getStockQuote: provider }));
vi.mock('next/cache', () => ({
  unstable_cache: (load: (symbol: string) => Promise<unknown>, _keys: string[], { revalidate }: { revalidate: number }) => {
    const entries = new Map<string, { value: unknown; expiresAt: number }>();
    return async (symbol: string) => {
      const cached = entries.get(symbol);
      if (cached && cached.expiresAt > Date.now()) return cached.value;
      const value = await load(symbol);
      entries.set(symbol, { value, expiresAt: Date.now() + revalidate * 1000 });
      return value;
    };
  },
}));

beforeEach(() => {
  vi.resetModules();
  provider.mockReset();
  vi.useFakeTimers();
  provider.mockImplementation(async (symbol: string) => ({ symbol, price: 195, source: 'Yahoo Finance' }));
});

afterEach(() => vi.useRealTimers());

it('coalesces overlapping pairs by symbol and reuses the result for 60 seconds', async () => {
  const { getComparisonQuote } = await import('../lib/compare-quotes.ts');
  const [[apple, first], [second, nvidia]] = await Promise.all([
    Promise.all(['AAPL', ' msft '].map(getComparisonQuote)),
    Promise.all(['MSFT', 'NVDA'].map(getComparisonQuote)),
  ]);

  expect(apple.symbol).toBe('AAPL');
  expect(nvidia.symbol).toBe('NVDA');
  expect(second).toEqual(first);
  expect(provider.mock.calls).toEqual([['AAPL'], ['MSFT'], ['NVDA']]);
  vi.advanceTimersByTime(59_000);
  expect(await getComparisonQuote('msft')).toEqual(first);
  expect(provider).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(1000);
  await getComparisonQuote('msft');
  expect(provider).toHaveBeenCalledTimes(4);
});

it('retries an unavailable symbol on a later request', async () => {
  const { getComparisonQuote } = await import('../lib/compare-quotes.ts');
  provider.mockResolvedValueOnce(null);
  expect(await getComparisonQuote('REL.L')).toBeNull();
  expect(await getComparisonQuote('REL.L')).toMatchObject({ symbol: 'REL.L' });
  expect(provider.mock.calls).toEqual([['REL.L'], ['REL.L']]);
});
