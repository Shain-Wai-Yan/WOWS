/**
 * Context-Aware Adaptive Proportional Bubble Radius Engine for Sovereign World Maps.
 *
 * Implements the core cartographic clarity law:
 * 1. Data Magnitude Adaptation:
 *    - When data are small across the map (like Nominal GDP where ~160 of 177 nations have tiny
 *      sub-trillion outputs and only USA/China dominate), bubbles automatically scale UP (larger)
 *      so the sovereign markers are prominent, impactful, and easy to see.
 *    - When data are universally large numbers (like Growth YoY, Debt/GDP, or Policy Rates where
 *      almost EVERY nation has a high percentage), bubbles adaptively scale to maintain clarity
 *      without collapsing into tiny specks.
 *
 * 2. Scope & Density Adaptation:
 *    - Number of visible sovereigns (15 vs 25 vs 50 vs 177) and user density (Compact, Balanced, Large)
 *      provide rich tactile control. On 'Large' density with 177 sovereigns, growth and rate bubbles
 *      deliver full prominent presence while preserving clean spatial borders.
 *
 * 3. Proportional Contrast Preservation:
 *    - Never flattens or destroys relative differences. Superpowers and leaders remain distinct
 *      from the median and long-tail nations.
 */

export type BubbleSizeMetric =
  | "gdpNominal"
  | "inflationCPI"
  | "policyRate"
  | "debtToGDP"
  | "gdpGrowthYoY"
  | "unemploymentRate";

export type BubbleSizeDensity = "compact" | "balanced" | "prominent";

export const DENSITY_FACTORS: Record<BubbleSizeDensity, number> = {
  compact: 0.78,
  balanced: 1.05,
  prominent: 1.45,
};

export function calculateAdaptiveRadius(
  val: number,
  metric: BubbleSizeMetric,
  maxVal: number,
  minVal: number,
  avgVal: number,
  visibleCount: number,
  density: BubbleSizeDensity = "balanced"
): number {
  const userDensityMultiplier = DENSITY_FACTORS[density] || 1.05;

  // 1. Data Magnitude & Intensity Factor:
  // Are the data values across the map generally small (like GDP) or universally large (like YoY Growth)?
  const valRange = Math.max(0.1, maxVal - Math.min(0, minVal));
  const relativeIntensity = Math.max(0, (avgVal - Math.min(0, minVal)) / valRange);

  // Smooth magnitude scaling: ensures uniformly high datasets (YoY, Debt) stay disciplined
  // while small datasets (GDP) expand, without ever compressing bubbles into microscopic specks.
  const magnitudeMultiplier = 1.30 - 0.48 * Math.min(1.0, relativeIntensity * 1.8);

  // 2. Universe Scope Modifier:
  // The count of countries visible on the map (15, 25, 50, 177) provides contextual breathing room.
  let scopeMultiplier = 1.0;
  if (visibleCount <= 15) {
    scopeMultiplier = 1.30; // Sparse map: extra presence
  } else if (visibleCount <= 25) {
    scopeMultiplier = 1.18;
  } else if (visibleCount <= 50) {
    scopeMultiplier = 1.05;
  } else {
    // 50 to 177+ sovereigns: dense world map
    scopeMultiplier = 0.92;
  }

  // Combined scale factor
  const totalScale = magnitudeMultiplier * scopeMultiplier * userDensityMultiplier;

  // 3. Proportional Base Radius Calculation
  if (metric === "gdpNominal") {
    // Nominal GDP: aggregate mass (power-law distribution)
    const baseMinR = 3.5;
    const baseMaxR = 29.0;
    const normalized = Math.sqrt(Math.max(0.005, val) / Math.max(1, maxVal));
    const rawR = baseMinR + (baseMaxR - baseMinR) * normalized;
    return Math.max(3.5, Math.min(48.0, rawR * totalScale));
  }

  // Intensive rates and ratios: Inflation, Policy Rate, Debt/GDP, Growth YoY, Unemployment
  const baseMinR = 4.2;
  const baseMaxR = 27.0;

  let norm = 0;
  if (metric === "policyRate") {
    const clampedVal = Math.max(0, val);
    const refCeiling = 32.0;
    const ratio = Math.min(1, clampedVal / refCeiling);
    norm = Math.pow(ratio, 0.75);
  } else if (metric === "debtToGDP") {
    const clampedVal = Math.max(10, val);
    const baseline = 20.0;
    const ceiling = 160.0;
    const ratio = Math.max(0, Math.min(1, (clampedVal - baseline) / (ceiling - baseline)));
    norm = Math.pow(ratio, 0.65);
  } else if (metric === "gdpGrowthYoY") {
    if (val <= 0.5) {
      norm = 0.05;
    } else {
      const ceiling = 6.8;
      const ratio = Math.min(1, (val - 0.5) / (ceiling - 0.5));
      norm = Math.pow(ratio, 0.85);
    }
  } else if (metric === "inflationCPI") {
    const clampedVal = Math.max(0.5, val);
    const baseline = 1.5;
    const ceiling = 22.0;
    const ratio = Math.max(0, Math.min(1, (clampedVal - baseline) / (ceiling - baseline)));
    norm = Math.pow(ratio, 0.7);
  } else {
    const clampedVal = Math.max(2, val);
    const baseline = 3.0;
    const ceiling = 20.0;
    const ratio = Math.max(0, Math.min(1, (clampedVal - baseline) / (ceiling - baseline)));
    norm = Math.pow(ratio, 0.7);
  }

  const rawR = baseMinR + (baseMaxR - baseMinR) * norm;
  return Math.max(3.2, Math.min(42.0, rawR * totalScale));
}
