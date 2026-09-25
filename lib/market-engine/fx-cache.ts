/**
 * StablecoinFxCache: Tracks fiat-pegged stablecoin exchange rates (e.g. USDT/USD)
 * to ensure mathematically sound cross-venue quote comparisons.
 *
 * Professional terminals never assume 1 USDT === 1.000000 USD.
 */

export interface StablecoinFxRate {
  rate: number;
  timestamp: number;
}

export interface FxRateProvider {
  getRate(base: string, quote: string): Promise<StablecoinFxRate>;
}

const DEFAULT_STALE_THRESHOLD_MS = 60_000; // 60 seconds

export class DefaultFxRateProvider implements FxRateProvider {
  public async getRate(base: string, quote: string): Promise<StablecoinFxRate> {
    const baseUpper = base.toUpperCase();
    const quoteUpper = quote.toUpperCase();
    if (baseUpper === quoteUpper) {
      return { rate: 1.0, timestamp: Date.now() };
    }
    const response = await fetch(`/api/crypto/fx?quote=${encodeURIComponent(baseUpper)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4_000),
    });
    if (!response.ok) throw new Error(`FX endpoint returned HTTP ${response.status}`);
    const payload: unknown = await response.json();
    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as { rate?: unknown }).rate !== 'number' ||
      !Number.isFinite((payload as { rate: number }).rate) ||
      (payload as { rate: number }).rate <= 0
    ) {
      throw new Error(`FX endpoint returned no observation for ${baseUpper}/${quoteUpper}`);
    }
    return {
      rate: (payload as { rate: number }).rate,
      timestamp: typeof (payload as { updatedAt?: unknown }).updatedAt === 'number'
        ? (payload as { updatedAt: number }).updatedAt
        : Date.now(),
    };
  }
}

export class StablecoinFxCache {
  private rates = new Map<string, StablecoinFxRate>();
  private staleThresholdMs: number;
  private provider: FxRateProvider;
  private refreshes = new Map<string, Promise<number | null>>();

  constructor(
    provider: FxRateProvider = new DefaultFxRateProvider(),
    staleThresholdMs = DEFAULT_STALE_THRESHOLD_MS,
  ) {
    this.provider = provider;
    this.staleThresholdMs = staleThresholdMs;
    // USD is the exact numeraire. Stablecoins must come from observations.
    this.setRate('USD', 1.0);
  }

  public setProvider(provider: FxRateProvider): void {
    this.provider = provider;
  }

  public setRate(quoteCurrency: string, rate: number, timestamp = Date.now()): void {
    if (!Number.isFinite(rate) || rate <= 0) return;
    this.rates.set(quoteCurrency.toUpperCase(), { rate, timestamp });
  }

  public getRate(quoteCurrency: string): number | null {
    const upper = quoteCurrency.toUpperCase();
    if (upper === 'USD') return 1.0;
    const entry = this.rates.get(upper);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > this.staleThresholdMs) {
      return null;
    }
    return entry.rate;
  }

  public isStale(quoteCurrency: string): boolean {
    const upper = quoteCurrency.toUpperCase();
    if (upper === 'USD') return false;
    const entry = this.rates.get(upper);
    if (!entry) return true;
    return Date.now() - entry.timestamp > this.staleThresholdMs;
  }

  public normalizePriceToUsd(price: number, quoteCurrency: string): number | null {
    const upper = quoteCurrency.toUpperCase();
    if (upper === 'USD') return price;
    const rate = this.getRate(upper);
    if (rate === null) return null;
    return price * rate;
  }

  public async refreshRate(quoteCurrency: string): Promise<number | null> {
    const upper = quoteCurrency.toUpperCase();
    if (upper === 'USD') return 1.0;
    const active = this.refreshes.get(upper);
    if (active) return active;
    const refresh = (async () => {
      try {
        const res = await this.provider.getRate(upper, 'USD');
        this.setRate(upper, res.rate, res.timestamp);
        return res.rate;
      } catch {
        return this.getRate(upper);
      } finally {
        this.refreshes.delete(upper);
      }
    })();
    this.refreshes.set(upper, refresh);
    return refresh;
  }
}

export const stablecoinFxCache = new StablecoinFxCache();
