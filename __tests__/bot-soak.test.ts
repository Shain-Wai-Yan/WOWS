import { expect, it } from 'vitest';
import { assessSoak } from '../scripts/bot-soak.mjs';
const sample = (minutes = 0, restarts = 0) => ({ at: new Date(Date.UTC(2026, 10, 19) + minutes * 60000).toISOString(),
  container: 'one', restarts, memory: { limitBytes: 100, workingSetEstimateBytes: 60, oomKills: 0 } });
it('does not combine gaps, changed containers, high memory or failures into a stability pass', () => {
  const first = assessSoak(null, sample());
  expect(assessSoak(first, sample(5)).stableHours).toBeCloseTo(5 / 60);
  expect(assessSoak(first, sample(1440)).passed).toBe(false);
  expect(assessSoak(first, { ...sample(5), container: 'two' }).stableHours).toBe(0);
  expect(assessSoak(first, sample(5, 1)).lastSampleHealthy).toBe(false);
  expect(assessSoak(first, { ...sample(5), memory: { limitBytes: 100, workingSetEstimateBytes: 80, oomKills: 0 } }).lastSampleHealthy).toBe(false);
});
