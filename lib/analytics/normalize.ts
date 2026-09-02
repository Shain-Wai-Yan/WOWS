import type { OHLCV } from './types.ts';

interface UdfPayload {
  s?: unknown;
  t?: unknown;
  o?: unknown;
  h?: unknown;
  l?: unknown;
  c?: unknown;
  v?: unknown;
}

export function normalizeBars(data: unknown): OHLCV[] {
  if (!data || typeof data !== 'object') return [];
  const payload = data as UdfPayload;
  // Validate TradingView UDF payload
  if (payload.s !== 'ok' || !Array.isArray(payload.t) || !Array.isArray(payload.c)) {
    return [];
  }

  const length = payload.t.length;
  if (
    !Array.isArray(payload.o) || payload.o.length !== length ||
    !Array.isArray(payload.h) || payload.h.length !== length ||
    !Array.isArray(payload.l) || payload.l.length !== length ||
    !Array.isArray(payload.v) || payload.v.length !== length
  ) {
    return [];
  }

  const bars: OHLCV[] = [];
  const seenTimes = new Set<number>();

  for (let i = 0; i < length; i++) {
    const t = payload.t[i];
    const o = payload.o[i];
    const h = payload.h[i];
    const l = payload.l[i];
    const c = payload.c[i];
    const v = payload.v[i];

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
