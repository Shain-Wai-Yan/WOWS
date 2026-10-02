import { beforeEach, describe, expect, it, vi } from 'vitest';

const getStockQuote = vi.fn();
const getLiveQuotes = vi.fn();

vi.mock('../lib/actions/finnhub.actions.ts', () => ({ getStockQuote }));
vi.mock('../lib/live-price-cache.ts', () => ({ getLiveQuotes }));

describe('paper-trading stablecoin FX', () => {
  beforeEach(() => {
    vi.resetModules();
    getStockQuote.mockReset();
    getLiveQuotes.mockReset();
  });

  it('uses a live stablecoin/USD observation instead of assuming the peg', async () => {
    getLiveQuotes.mockResolvedValue({ 'USDT-USD': { price: 0.9825 } });
    const { getExchangeRate } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRate('USDT', 'USD')).resolves.toBe(0.9825);
    expect(getStockQuote).not.toHaveBeenCalled();
  });

  it('falls back to the crypto quote provider when the tick cache is empty', async () => {
    getLiveQuotes.mockResolvedValue({});
    getStockQuote.mockResolvedValue({ price: 1.0042 });
    const { getExchangeRate } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRate('USDC', 'USD')).resolves.toBe(1.0042);
    expect(getStockQuote).toHaveBeenCalledWith('USDC-USD');
  });

  it('still tries the quote provider when the tick cache errors', async () => {
    getLiveQuotes.mockRejectedValue(new Error('tick cache offline'));
    getStockQuote.mockResolvedValue({ price: 0.997 });
    const { getExchangeRate } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRate('DAI', 'USD')).resolves.toBe(0.997);
    expect(getStockQuote).toHaveBeenCalledWith('DAI-USD');
  });

  it('uses a temporary 1.0 fallback instead of blocking a trade', async () => {
    getLiveQuotes.mockRejectedValue(new Error('provider offline'));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { getExchangeRateQuote } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRateQuote('FDUSD', 'USD')).resolves.toMatchObject({
      rate: 1,
      source: 'peg-fallback',
      isFallback: true,
    });
    expect(warning).toHaveBeenCalledOnce();
    warning.mockRestore();
  });

  it('keeps bulk portfolio valuation available during a provider outage', async () => {
    getLiveQuotes.mockRejectedValue(new Error('provider offline'));
    getStockQuote.mockRejectedValue(new Error('quote provider offline'));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { getExchangeRates } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRates(['USD', 'PYUSD'])).resolves.toEqual({
      USD: 1,
      PYUSD: 1,
    });
    warning.mockRestore();
  });

  it('inverts the observed rate when converting USD to a stablecoin', async () => {
    getLiveQuotes.mockResolvedValue({ 'USDT-USD': { price: 0.8 } });
    const { getExchangeRate } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRate('USD', 'USDT')).resolves.toBe(1.25);
  });

  it('does not collide USDT/USD with the inverse USD/TUSD cache key', async () => {
    getLiveQuotes.mockImplementation(async ([symbol]: string[]) => ({
      [symbol]: { price: symbol === 'USDT-USD' ? 0.98 : 0.8 },
    }));
    const { getExchangeRate } = await import('../lib/paper-trading/fx.ts');

    await expect(getExchangeRate('USDT', 'USD')).resolves.toBe(0.98);
    await expect(getExchangeRate('USD', 'TUSD')).resolves.toBe(1.25);
  });
});
