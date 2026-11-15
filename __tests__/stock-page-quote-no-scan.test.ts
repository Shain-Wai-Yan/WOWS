import { afterEach, expect, it, vi } from 'vitest';
const pulse = vi.hoisted(() => ({ scan: vi.fn() }));
vi.mock('../lib/market-engine/crypto-pulse/aggregator.ts', () => ({ findCryptoAsset: pulse.scan }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('a page-scoped crypto quote fetches one pair without warming the full market pulse', async () => {
  const fetcher = vi.fn(async () => Response.json({ last: '100', open: '90', volume: '1000', high: '105', low: '85' }));
  vi.stubGlobal('fetch', fetcher);
  const { getStockQuote } = await import('../lib/actions/finnhub.actions.ts');
  const quote = await getStockQuote('BTC-USD', undefined, false);
  expect(quote?.price).toBe(100);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(pulse.scan).not.toHaveBeenCalled();
});
