export type CapacityForecast =
  | { status: 'insufficient_history'; daysToExhaustion: null; dailyGrowth: null }
  | { status: 'no_growth'; daysToExhaustion: null; dailyGrowth: number }
  | { status: 'projected'; daysToExhaustion: number; dailyGrowth: number };

export function forecastCapacity(
  dailyValues: Array<{ day: string; value: number }>,
  current: number,
  limit: number,
): CapacityForecast {
  const points = dailyValues
    .filter((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.day) && Number.isFinite(point.value))
    .sort((a, b) => a.day.localeCompare(b.day));
  if (points.length < 14 || !Number.isFinite(current) || !Number.isFinite(limit) || limit <= 0) {
    return { status: 'insufficient_history', daysToExhaustion: null, dailyGrowth: null };
  }

  const origin = Date.parse(`${points[0].day}T00:00:00.000Z`);
  const xs = points.map((point) => (Date.parse(`${point.day}T00:00:00.000Z`) - origin) / 86_400_000);
  const ys = points.map((point) => point.value);
  const xMean = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const yMean = ys.reduce((sum, value) => sum + value, 0) / ys.length;
  const numerator = xs.reduce((sum, x, index) => sum + (x - xMean) * (ys[index] - yMean), 0);
  const denominator = xs.reduce((sum, x) => sum + (x - xMean) ** 2, 0);
  const dailyGrowth = denominator > 0 ? numerator / denominator : 0;
  if (dailyGrowth <= 0) return { status: 'no_growth', daysToExhaustion: null, dailyGrowth };

  return {
    status: 'projected',
    daysToExhaustion: Math.max(0, (limit - current) / dailyGrowth),
    dailyGrowth,
  };
}
