import { beforeEach, expect, it, vi } from 'vitest';

const { profile, metrics, sharedRead, sharedWrite, afterResponse } = vi.hoisted(() => ({
  profile: vi.fn(),
  metrics: vi.fn(),
  sharedRead: vi.fn(),
  sharedWrite: vi.fn(),
  afterResponse: [] as Array<() => Promise<void>>,
}));
vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: (callback: () => Promise<void>) => afterResponse.push(callback),
}));
vi.mock('@/lib/actions/finnhub.actions', () => ({ getCompanyProfile: profile, getKeyMetrics: metrics }));
vi.mock('@/lib/actions/crypto-market.actions', () => ({ getCryptoMarketCap: async () => null }));
vi.mock('@/lib/providers/yahoo-profile', () => ({ getYahooCompanyProfile: async () => null }));
vi.mock('@/lib/providers/yahoo-fundamentals', () => ({ getYahooFundamentals: async () => null }));
vi.mock('@/lib/paper-trading/fx', () => ({ getExchangeRate: async () => 1 }));
vi.mock('@/lib/redis/client', () => ({ createRedis: () => ({ hmget: sharedRead, hset: sharedWrite }) }));

const request = (symbols: string, refresh = false) => new Request(
  `http://localhost/api/markets/screener-fundamentals?symbols=${encodeURIComponent(symbols)}${refresh ? '&_t=1' : ''}`,
);

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  afterResponse.length = 0;
  profile.mockResolvedValue({ marketCapitalization: 100, industry: 'Technology' });
  metrics.mockResolvedValue({ epsTTM: 5 });
  sharedRead.mockResolvedValue(null);
  sharedWrite.mockResolvedValue(1);
});

it('shares one batched cache across cold instances and keeps custom symbols out of it', async () => {
  const first = await import('../app/api/markets/screener-fundamentals/route');
  const response = await first.GET(request('AAPL,MSFT,CUSTOM'));
  const expected = await response.json();
  expect(profile).toHaveBeenCalledTimes(3);
  expect(sharedWrite).not.toHaveBeenCalled();
  await Promise.all(afterResponse.splice(0).map((run) => run()));
  expect(sharedWrite).toHaveBeenCalledTimes(1);
  const [key, entries] = sharedWrite.mock.calls[0];
  expect(Object.keys(entries).sort()).toEqual(['AAPL', 'MSFT']);

  vi.resetModules();
  sharedRead.mockResolvedValue(entries);
  const second = await import('../app/api/markets/screener-fundamentals/route');
  const cached = await second.GET(request('MSFT,AAPL'));
  expect(await cached.json()).toEqual({
    fundamentals: { AAPL: expected.fundamentals.AAPL, MSFT: expected.fundamentals.MSFT },
  });
  expect(sharedRead).toHaveBeenLastCalledWith(key, 'MSFT', 'AAPL');
  expect(metrics).toHaveBeenCalledTimes(3);
  expect(sharedWrite).toHaveBeenCalledTimes(1);
});

it('coalesces simultaneous provider misses and uses a fresh result on manual refresh', async () => {
  const { GET } = await import('../app/api/markets/screener-fundamentals/route');
  sharedRead.mockRejectedValue(new Error('cache unavailable'));
  const responses = await Promise.all([GET(request('AAPL')), GET(request('AAPL,AAPL,GC=F'))]);
  expect(await responses[0].json()).toEqual(await responses[1].json());
  expect(profile).toHaveBeenCalledTimes(1);
  expect(afterResponse).toHaveLength(0);

  profile.mockResolvedValueOnce({ marketCapitalization: 200 });
  const fresh = await GET(request('AAPL', true));
  expect(fresh.headers.get('Cache-Control')).toBe('no-store');
  expect((await fresh.json()).fundamentals.AAPL.marketCap).toBe(200);
  expect(profile).toHaveBeenCalledTimes(2);
  expect(sharedRead).toHaveBeenCalledTimes(2);
});

it('limits upstream work across different batches sharing a process', async () => {
  let active = 0;
  let peak = 0;
  const upstream = async () => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return { marketCapitalization: 100, epsTTM: 5 };
  };
  profile.mockImplementation(upstream);
  metrics.mockImplementation(upstream);
  const { GET } = await import('../app/api/markets/screener-fundamentals/route');
  await Promise.all(Array.from({ length: 4 }, (_, batch) => GET(request(
    Array.from({ length: 14 }, (_, i) => `TEST${batch * 14 + i}`).join(','),
  ))));
  expect(profile).toHaveBeenCalledTimes(56);
  expect(peak).toBeLessThanOrEqual(24);
});
