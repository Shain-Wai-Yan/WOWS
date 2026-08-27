import { OHLCV } from './types';

export function normalizeBars(data: any): OHLCV[] {
  // Validate TradingView UDF payload
  if (!data || data.s !== 'ok' || !Array.isArray(data.t) || !Array.isArray(data.c)) {
    return [];
  }

  const length = data.t.length;
  if (
    !Array.isArray(data.o) || data.o.length !== length ||
    !Array.isArray(data.h) || data.h.length !== length ||
    !Array.isArray(data.l) || data.l.length !== length ||
    !Array.isArray(data.v) || data.v.length !== length
  ) {
    return [];
  }

  const bars: OHLCV[] = [];
  const seenTimes = new Set<number>();

  for (let i = 0; i < length; i++) {
    const t = data.t[i];
    const o = data.o[i];
    const h = data.h[i];
    const l = data.l[i];
    const c = data.c[i];
    const v = data.v[i];

    if (
      !Number.isFinite(t) ||
      !Number.isFinite(o) ||
      !Number.isFinite(h) ||
      !Number.isFinite(l) ||
      !Number.isFinite(c) ||
      !Number.isFinite(v)
    ) {
      continue;
    }

    if (seenTimes.has(t)) continue;
    seenTimes.add(t);

    bars.push({ time: t, open: o, high: h, low: l, close: c, volume: v });
  }

  // Sort ascending by time
  bars.sort((a, b) => a.time - b.time);

  // Remove the current day's incomplete candle if it represents today
  // Assuming 1D resolution. We can check if the last candle is from today.
  if (bars.length > 0) {
    const lastBar = bars[bars.length - 1];
    const now = Math.floor(Date.now() / 1000);
    // If the bar time is within the last 24 hours, it might be incomplete.
    // TradingView 1D bars usually have the time set to 00:00 UTC of that day.
    // To be safe for educational stability, we drop the last candle if it's the current day.
    const barDate = new Date(lastBar.time * 1000);
    const nowDate = new Date();
    if (
      barDate.getUTCFullYear() === nowDate.getUTCFullYear() &&
      barDate.getUTCMonth() === nowDate.getUTCMonth() &&
      barDate.getUTCDate() === nowDate.getUTCDate()
    ) {
      bars.pop();
    }
  }

  return bars;
}
