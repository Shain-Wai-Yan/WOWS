import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REQUIRED_USAGE, evaluateCostGate, newsForecast } from '../scripts/cost-budget.mjs';

const now = new Date('2026-11-15T04:00:00Z');
function evidence() {
  return {
    schemaVersion: 1,
    billing: { account: 'test-account', source: 'invoice export', measuredAt: now.toISOString(), allProjectsVerified: true, freeTierOnly: true, netCost: 0, unexplainedCharges: 0 },
    inngestAccountingVerified: true,
    vercelBaseline: { verified: true, source: 'dashboard export', measuredAt: now.toISOString(), activeCpuMs: 10, invocations: 10, durationMs: 100,
      periodStart: '2026-11-01T00:00:00Z', periodEnd: now.toISOString() },
    usage: REQUIRED_USAGE.map((name) => ({ name, allowance: 100, consumed: 10, baselineForecast: 20, proposedIncrement: 30,
      scope: 'all applicable account resources', scopeComplete: true, unit: 'test-units', source: 'provider export', measuredAt: now.toISOString(),
      periodStart: '2026-11-01T00:00:00Z', periodEnd: '2026-12-01T00:00:00Z' })),
  };
}

test('quarter-hour forecasts distinguish runs, steps and conservative retry reserve', () => {
  assert.deepEqual(newsForecast(), { days: 30, intervalMinutes: 15, runs: 2880, stepsPerRun: 1, nominalExecutions: 5760, retryReserveExecutions: 5760 });
  assert.equal(newsForecast(31).nominalExecutions, 5952);
  assert.equal(newsForecast(30, 5).runs, 8640);
  assert.throws(() => newsForecast(0));
});
test('missing account evidence keeps the gate closed', () => {
  const result = evaluateCostGate(null, now);
  assert.equal(result.passed, false);
  assert.ok(result.reasons.some((r) => r.includes('inngest.executions')));
});
test('verified account-wide forecasts with headroom pass', () => {
  assert.deepEqual(evaluateCostGate(evidence(), now), { passed: true, reasons: [] });
});
test('exactly 70% consumption, including existing work, fails', () => {
  const data = evidence();
  data.usage[0].baselineForecast = 40;
  assert.equal(evaluateCostGate(data, now).passed, false);
});
test('a second project or provider exceeding its allowance cannot hide behind the first', () => {
  const data = evidence();
  data.usage.push({ ...data.usage[0], scope: 'another-account', baselineForecast: 90 });
  assert.equal(evaluateCostGate(data, now).passed, false);
});
test('stale, future, incomplete and malformed evidence fails closed', () => {
  for (const patch of [
    { measuredAt: '2026-11-13T00:00:00Z' }, { measuredAt: '2026-11-16T00:00:00Z' },
    { allowance: 0 }, { consumed: -1 }, { baselineForecast: 1 }, { proposedIncrement: null },
    { proposedIncrement: '0' }, { proposedIncrement: Infinity }, { scopeComplete: false },
    { periodEnd: '2026-11-14T00:00:00Z' }, { source: '' },
  ]) {
    const data = evidence();
    Object.assign(data.usage[0], patch);
    assert.equal(evaluateCostGate(data, now).passed, false, JSON.stringify(patch));
  }
});
test('trial credits, charges, unverified billing scope and missing CPU baseline block rollout', () => {
  for (const patch of [{ freeTierOnly: false }, { netCost: 0.01 }, { unexplainedCharges: 1 }, { allProjectsVerified: false }]) {
    const data = evidence(); Object.assign(data.billing, patch);
    assert.equal(evaluateCostGate(data, now).passed, false);
  }
  const data = evidence(); data.vercelBaseline.verified = false;
  assert.equal(evaluateCostGate(data, now).passed, false);
});
