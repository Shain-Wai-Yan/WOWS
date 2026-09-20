/**
 * Yahoo's chart endpoint, and the bar hygiene every consumer of it needs.
 *
 * Moved here verbatim from `app/api/tradingview/history/route.ts` when the
 * nightly warm-cache job needed the same fetch. Two callers now share one copy:
 * the route, which serves a request, and `lib/inngest/functions.ts`, which
 * refills the store overnight.
 *
 * Sharing the circuit breaker across both is deliberate rather than incidental.
 * It is the same provider and the same health signal, so a run of failures the
 * warm job sees should stop the route hammering an upstream that is already
 * struggling, and the reverse.
 */

/** One OHLCV bar. `time` is SECONDS, matching the UDF protocol and Yahoo alike. */
export interface BarData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** One resolution, spelled the way each provider wants it. */
export interface ResolutionMaps {
  poly: string;
  polyMult: number;
  binance: string;
  yahoo: string;
}

const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_TIMEOUT = 60 * 1000; // 1 minute

interface CircuitBreakerState {
  failures: number;
  lastFailure: number;
  isOpen: boolean;
}

const circuitBreakers = new Map<string, CircuitBreakerState>();

function initCircuitBreaker(provider: string): void {
  if (!circuitBreakers.has(provider)) {
    circuitBreakers.set(provider, {
      failures: 0,
      lastFailure: 0,
      isOpen: false,
    });
  }
}

export function recordProviderFailure(provider: string): void {
  initCircuitBreaker(provider);
  const state = circuitBreakers.get(provider)!;
  state.failures++;
  state.lastFailure = Date.now();

  if (state.failures >= CIRCUIT_BREAKER_THRESHOLD) {
    state.isOpen = true;
    console.warn(`[History] ⚠️ Circuit breaker OPEN for ${provider}`);
  }
}

export function recordProviderSuccess(provider: string): void {
  const state = circuitBreakers.get(provider);
  if (state) {
    state.failures = 0;
    state.isOpen = false;
  }
}

export function isCircuitOpen(provider: string): boolean {
  const state = circuitBreakers.get(provider);
  if (!state || !state.isOpen) return false;

  if (Date.now() - state.lastFailure > CIRCUIT_BREAKER_TIMEOUT) {
    state.failures = 0;
    state.isOpen = false;
    console.log(`[History] 🔄 Circuit breaker RESET for ${provider}`);
    return false;
  }

  return true;
}

// ── RESOLUTION MAPPING ──────────────────────────────────────────────────

export function mapResolution(res: string): ResolutionMaps {
  const upper = res.toUpperCase();

  if (upper === '1D' || upper === 'D') return { poly: 'day', polyMult: 1, binance: '1d', yahoo: '1d' };
  if (upper === '1W' || upper === 'W') return { poly: 'week', polyMult: 1, binance: '1w', yahoo: '1wk' };
  if (upper === '1M' || upper === 'M') return { poly: 'month', polyMult: 1, binance: '1M', yahoo: '1mo' };

  const n = parseInt(res, 10);
  if (!isNaN(n) && n > 0) {
    if (n >= 60) {
      const hours = n / 60;
      return { poly: 'hour', polyMult: hours, binance: `${hours}h`, yahoo: '60m' };
    }
    return { poly: 'minute', polyMult: n, binance: `${n}m`, yahoo: `${n}m` };
  }

  return { poly: 'day', polyMult: 1, binance: '1d', yahoo: '1d' };
}

// ── VALIDATION & NORMALIZATION ──────────────────────────────────────────

export function validateBar(bar: BarData): boolean {
  return (
    bar.time > 0 &&
    bar.open > 0 &&
    bar.high >= bar.low &&
    bar.high >= bar.close &&
    bar.high >= bar.open &&
    bar.low <= bar.close &&
    bar.low <= bar.open &&
    bar.volume >= 0
  );
}

export function normalizeBars(bars: BarData[]): BarData[] {
  return bars
    .filter(validateBar)
    .sort((a, b) => a.time - b.time)
    .reduce((unique, bar) => {
      if (unique.length === 0 || unique[unique.length - 1].time !== bar.time) {
        unique.push(bar);
      }
      return unique;
    }, [] as BarData[]);
}

export interface FetchYahooOptions {
  skipCircuitBreaker?: boolean;
}

export async function fetchFromYahoo(
  yahooTicker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number,
  options?: FetchYahooOptions
): Promise<BarData[]> {
  const skipCircuitBreaker = options?.skipCircuitBreaker ?? false;
  if (!skipCircuitBreaker && isCircuitOpen('yahoo')) {
    console.log('[History] ⏭️ Yahoo circuit OPEN, skipping');
    return [];
  }

  try {
    console.log(`[History] 🔗 Waterfall #4: Trying Yahoo for ${yahooTicker}`);

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=${mapped.yahoo}&period1=${from}&period2=${to}&includePrePost=false`;

    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(10_000),
    });

    // 400/404 mean "bad symbol or out-of-range request" for THIS query (e.g. a
    // recent listing asked for old dates) — Yahoo is still healthy, so treat it
    // as no-data and DON'T trip the global breaker. Only 429/5xx (and network/
    // timeout in catch) count as real provider-health failures.
    if (res.status === 400 || res.status === 404) {
      if (!skipCircuitBreaker) recordProviderSuccess('yahoo');
      console.log(`[History] ⚪ Yahoo: ${res.status} for ${yahooTicker} (bad symbol/range)`);
      return [];
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const result = data?.chart?.result?.[0];

    // A 200 response proves Yahoo is healthy — reset its breaker even if this
    // particular range has no bars. Empty is NOT a provider failure.
    if (!skipCircuitBreaker) recordProviderSuccess('yahoo');

    const timestamps: number[] | undefined = result?.timestamp;
    const quote = result?.indicators?.quote?.[0];
    if (!timestamps?.length || !quote?.close) {
      console.log('[History] ⚪ Yahoo: no data for this range');
      return [];
    }

    const bars: BarData[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const close = quote.close[i];
      if (close == null) continue;

      bars.push({
        time: timestamps[i],
        open: quote.open?.[i] ?? close,
        high: quote.high?.[i] ?? close,
        low: quote.low?.[i] ?? close,
        close,
        volume: quote.volume?.[i] ?? 0,
      });
    }

    if (bars.length === 0) {
      console.log('[History] ⚪ Yahoo: no valid bars for this range');
      return [];
    }

    console.log(`[History] ✅ Yahoo: ${bars.length} bars`);
    return normalizeBars(bars);
  } catch (e) {
    if (!skipCircuitBreaker) recordProviderFailure('yahoo');
    console.error(`[History] ❌ Yahoo failed: ${e}`);
    return [];
  }
}
