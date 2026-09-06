/**
 * Price-alert decision logic. Pure — no I/O, no database, no clock.
 *
 * Split out for the same reason `lib/paper-trading/engine.ts` is: the identical
 * decision runs from the every-minute cron and from any on-demand path, and a
 * rule about money that cannot be unit-tested is a rule nobody can trust.
 */

export type AlertCondition = 'above' | 'below' | 'percentChange' | 'volumeSpike';

export interface AlertRule {
  condition: AlertCondition;
  /**
   * What it means depends on the condition, which is why it is not called
   * `price`: a dollar level for `above`/`below`, a percentage magnitude for
   * `percentChange`, a multiple of average volume for `volumeSpike`.
   */
  threshold: number;
}

/**
 * Everything a rule may need to decide, in one shape.
 *
 * `price` is the only field always present. The rest are per-condition and may
 * be missing when a provider gives a partial answer — every rule below treats
 * absent data as "not yet", never as "condition met".
 */
export interface MarketSample {
  price: number;
  /** Today's move, signed. Needed by `percentChange`. */
  changePercent?: number;
  /** Today's traded volume. Needed by `volumeSpike`. */
  volume?: number;
  /** Baseline to compare against. Needed by `volumeSpike`. */
  averageVolume?: number;
}

/** Hard cap per user. Each active alert costs a quote lookup on every cron tick. */
export const MAX_ACTIVE_ALERTS_PER_USER = 50;

/** Days of history averaged for a volume baseline, and the fewest that will do. */
export const VOLUME_LOOKBACK_DAYS = 20;
export const VOLUME_MIN_SAMPLES = 5;

const toSample = (input: number | MarketSample): MarketSample =>
  typeof input === 'number' ? { price: input } : input;

/**
 * Should this alert fire against this sample?
 *
 * Inclusive on every comparison: someone who asks to be told when a stock
 * reaches 250 means at 250, not strictly past it. Non-finite or non-positive
 * inputs never fire — a failed quote parses to NaN, and NaN comparisons are
 * false in a way that would silently read as "not yet" rather than "no data".
 *
 * Still accepts a bare price so the two original conditions read the same way
 * they always did.
 */
export function shouldTrigger(rule: AlertRule, input: number | MarketSample): boolean {
  const sample = toSample(input);
  if (!Number.isFinite(rule.threshold)) return false;

  if (rule.condition === 'percentChange') {
    const move = sample.changePercent;
    if (typeof move !== 'number' || !Number.isFinite(move)) return false;
    // Direction-agnostic: "tell me if it moves 5%" means either way. A
    // directional version of this question is already `above`/`below`.
    return Math.abs(move) >= rule.threshold;
  }

  if (rule.condition === 'volumeSpike') {
    const { volume, averageVolume } = sample;
    if (typeof volume !== 'number' || !Number.isFinite(volume) || volume <= 0) return false;
    if (typeof averageVolume !== 'number' || !Number.isFinite(averageVolume) || averageVolume <= 0) return false;
    return volume >= averageVolume * rule.threshold;
  }

  if (!Number.isFinite(sample.price) || sample.price <= 0) return false;
  return rule.condition === 'above' ? sample.price >= rule.threshold : sample.price <= rule.threshold;
}

/**
 * The average daily volume a spike is measured against.
 *
 * Takes the raw series oldest-first *including* today and drops the last bar —
 * comparing today against an average that contains today is how a genuine 5×
 * spike quietly becomes a 4× one. Nulls are skipped rather than counted as
 * zero: Yahoo returns them for holidays and halts, and treating a market
 * closure as a zero-volume day drags the baseline down and manufactures spikes.
 *
 * Returns null when too little history survives, because a baseline built from
 * two days is noise and firing on it is worse than not firing.
 */
export function averageVolume(
  series: readonly (number | null | undefined)[],
  options: { lookback?: number; minSamples?: number } = {},
): number | null {
  const lookback = options.lookback ?? VOLUME_LOOKBACK_DAYS;
  const minSamples = options.minSamples ?? VOLUME_MIN_SAMPLES;

  const prior = series
    .slice(0, -1)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .slice(-lookback);

  if (prior.length < minSamples) return null;
  return prior.reduce((sum, v) => sum + v, 0) / prior.length;
}

/** What the threshold is denominated in, for labelling the input. */
export function thresholdUnit(condition: AlertCondition): '$' | '%' | '×' {
  if (condition === 'percentChange') return '%';
  if (condition === 'volumeSpike') return '×';
  return '$';
}

/**
 * Validates a threshold coming from a user.
 *
 * Condition-aware, because the bounds are not remotely the same: $0.01 is a
 * legitimate price and a meaningless percentage move, while 2 is a sensible
 * volume multiple and an absurd one for a share price. Defaults to the price
 * conditions so existing callers keep their meaning.
 *
 * Returns the parsed number, or an error string suitable for showing them.
 */
export function parseThreshold(
  input: unknown,
  condition: AlertCondition = 'above',
): { value: number } | { error: string } {
  const value = typeof input === 'number' ? input : Number(String(input ?? '').trim());

  if (condition === 'percentChange') {
    if (!Number.isFinite(value)) return { error: 'Enter a percentage as a number.' };
    if (value <= 0) return { error: 'The move must be greater than zero.' };
    if (value > 1000) return { error: 'That move is unrealistically large.' };
    return { value };
  }

  if (condition === 'volumeSpike') {
    if (!Number.isFinite(value)) return { error: 'Enter a multiple as a number.' };
    // Below about 1.2× you are describing an ordinary day, and the alert would
    // fire almost every session — which trains people to ignore it.
    if (value < 1.2) return { error: 'Use at least 1.2× — anything lower is a normal day.' };
    if (value > 100) return { error: 'That multiple is unrealistically large.' };
    return { value };
  }

  if (!Number.isFinite(value)) return { error: 'Enter a price as a number.' };
  if (value <= 0) return { error: 'Price must be greater than zero.' };
  if (value > 1e12) return { error: 'That price is unrealistically large.' };

  return { value };
}

/**
 * Validates a ticker coming from a user.
 *
 * Matches the filter `/compare` applies to its query string, and for the same
 * reason: a symbol is not inert text here. It is interpolated into a provider
 * URL by the pricing layer and into the alert email's HTML by the mailer, so
 * anything outside this character set is either a typo or an attempt at one of
 * those two. The dot and dash are in because real tickers use them — VOD.L,
 * BTC-USD.
 *
 * Returns the normalised symbol, or an error string suitable for showing them.
 */
export function parseSymbol(input: unknown): { value: string } | { error: string } {
  const value = String(input ?? '').trim().toUpperCase();

  if (!value) return { error: 'A symbol is required.' };
  if (!/^[A-Z0-9.\-=]{1,15}$/.test(value)) return { error: 'That does not look like a ticker symbol.' };

  return { value };
}

/**
 * Flags an alert that would fire the instant it is created.
 *
 * Not an error — "tell me if it drops below 300" when it is already at 290 is a
 * legitimate thing to ask for. But it fires on the next tick, which looks like
 * a bug unless the UI says so up front.
 */
export function firesImmediately(rule: AlertRule, current: number | MarketSample | null): boolean {
  if (current == null) return false;
  return shouldTrigger(rule, current);
}

/** Human-readable summary, e.g. "AAPL rises above $250.00". */
export function describeAlert(symbol: string, rule: AlertRule): string {
  if (rule.condition === 'percentChange') {
    return `${symbol} moves ${rule.threshold}% in a day`;
  }
  if (rule.condition === 'volumeSpike') {
    return `${symbol} trades ${rule.threshold}× its average volume`;
  }
  const direction = rule.condition === 'above' ? 'rises above' : 'falls below';
  return `${symbol} ${direction} $${rule.threshold.toFixed(2)}`;
}

/**
 * Groups alerts by symbol so the caller prices each symbol once regardless of
 * how many users are watching it.
 *
 * The naive shape — fetch a quote per alert — turns 200 users watching AAPL
 * into 200 identical upstream requests every single minute against a free-tier
 * API. `docs/ARCHITECTURE.md` already names that pattern as the known scaling
 * problem in the leaderboard; no reason to add a second one.
 */
export function groupBySymbol<T extends { symbol: string }>(alerts: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();

  for (const alert of alerts) {
    const key = alert.symbol.toUpperCase();
    const bucket = grouped.get(key);
    if (bucket) bucket.push(alert);
    else grouped.set(key, [alert]);
  }

  return grouped;
}
