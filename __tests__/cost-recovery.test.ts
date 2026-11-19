import { expect, it } from 'vitest';
import { deriveOperatingMode } from '../lib/cost-control/budget.mjs';
import { budgetNow, costEvidence } from './fixtures/cost-evidence.ts';

function evidence(ratio: number, hours: number) {
  const e = costEvidence(ratio);
  const time = new Date(+budgetNow + hours * 3600000);
  e.billing.measuredAt = time.toISOString();
  e.usage.forEach(row => { row.measuredAt = time.toISOString(); });
  return { e, time };
}
it('recovers one level only after two new complete measurements an hour apart', () => {
  const off = deriveOperatingMode(costEvidence(.9), budgetNow);
  const first = evidence(.6, 1);
  const pending = deriveOperatingMode(first.e, first.time, off.state);
  expect(pending.mode).toBe('off');
  expect(deriveOperatingMode(first.e, new Date(+first.time + 3600000), pending.state).mode).toBe('off');
  const second = evidence(.6, 2);
  const hourly = deriveOperatingMode(second.e, second.time, pending.state);
  expect(hourly.mode).toBe('hourly');
  const third = evidence(.6, 3);
  const candidate = deriveOperatingMode(third.e, third.time, hourly.state);
  const fourth = evidence(.6, 4);
  expect(deriveOperatingMode(fourth.e, fourth.time, candidate.state).mode).toBe('normal');
});
it('keeps recovery boundaries strict and invalid evidence clears recovery', () => {
  const off = deriveOperatingMode(costEvidence(.9), budgetNow);
  expect(deriveOperatingMode(costEvidence(.8), budgetNow, off.state).mode).toBe('off');
  const hourly = deriveOperatingMode(costEvidence(.7), budgetNow);
  expect(deriveOperatingMode(costEvidence(.65), budgetNow, hourly.state).mode).toBe('hourly');
  expect(deriveOperatingMode(null, budgetNow, off.state).state.recoveryAt).toBeNull();
  expect(deriveOperatingMode(costEvidence(.5), budgetNow, { mode: 'corrupt' }).mode).toBe('off');
});
it('uses measured-through time rather than a fresh retrieval time', () => {
  const e = costEvidence() as ReturnType<typeof costEvidence> & { billing: { measuredThrough?: string } };
  e.billing.measuredThrough = new Date(+budgetNow - 86400001).toISOString();
  expect(deriveOperatingMode(e, budgetNow).mode).toBe('off');
});
it('does not count relabeled forecasts with unchanged measurement time as a recovery cycle', () => {
  const off = deriveOperatingMode(costEvidence(.9), budgetNow);
  expect(deriveOperatingMode(costEvidence(.6), budgetNow, off.state).state.recoveryAt).toBeNull();
});
it('names the limiting account dimension and distinguishes measured and projected utilization', () => {
  const e = costEvidence(.5);
  const row = e.usage.find(row => row.name === 'gcp.egress')!;
  row.proposedIncrement = 70;
  expect(deriveOperatingMode(e, budgetNow).limitingResource).toMatchObject({ name: 'gcp.egress', measuredUtilization: .01, projectedUtilization: .8 });
});
