/** Keep small treemaps readable without changing the user's saved display preference. */
export function heatmapDensity(width: number, height: number, requestedCount: number, grouped: boolean) {
  const compact = width < 440 || height < 240;
  const cap = width * height < 80_000 ? 25 : width * height < 180_000 ? 50 : requestedCount;
  return { grouped: grouped && !compact, count: Math.min(requestedCount, cap), compact };
}
