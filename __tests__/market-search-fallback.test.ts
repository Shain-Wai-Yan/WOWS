import { afterEach, expect, it, vi } from 'vitest';
import { searchStocks } from '@/lib/actions/finnhub.actions';

vi.mock('server-only', () => ({}));

afterEach(() => vi.unstubAllGlobals());

it('returns the matching regional listing from the directory when upstream search fails', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(null, { status: 503 })));
  const results = await searchStocks('HSBA.L', 'stocks');
  expect(results[0]).toMatchObject({ symbol: 'HSBA.L', exchange: 'LSE', type: 'Stock' });
});

it('deduplicates the provider and directory entries for the same listing', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('finance.yahoo.com') ? {
    quotes: [{ symbol: 'HSBA.L', exchDisp: 'LSE', quoteType: 'EQUITY', longname: 'HSBC Holdings plc' }],
  } : { result: [] })));
  const results = await searchStocks('HSBA.L', 'stocks');
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({ exchange: 'LSE', name: 'HSBC Holdings plc' });
});
