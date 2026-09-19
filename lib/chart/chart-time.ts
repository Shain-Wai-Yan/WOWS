/**
 * TradingView Bar.time is milliseconds UTC.
 * PeriodParams.from/to are seconds UTC.
 */
export const secondsToMs = (seconds: number): number => seconds * 1000;
export const msToSeconds = (ms: number): number => Math.floor(ms / 1000);

/**
 * Normalizes a TradingView timestamp to milliseconds UTC.
 * requestSelectBar() and timescale methods may return seconds (< 1e11) or ms.
 */
export const normalizeToMs = (time: number): number =>
  time < 1e11 ? time * 1000 : time;
