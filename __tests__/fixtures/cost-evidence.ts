import { REQUIRED_USAGE } from '../../lib/cost-control/budget.mjs';

export const budgetNow = new Date('2026-11-15T04:00:00Z');
export function costEvidence(ratio = 0.5) {
  return {
    schemaVersion: 1,
    billing: { account: 'test-account', source: 'test export', measuredAt: budgetNow.toISOString(), allProjectsVerified: true, freeTierOnly: true, netCost: 0, unexplainedCharges: 0 },
    inngestAccountingVerified: true,
    vercelBaseline: { verified: true, source: 'dashboard', measuredAt: budgetNow.toISOString(), activeCpuMs: 1, invocations: 1, durationMs: 1, periodStart: '2026-11-01T00:00:00Z', periodEnd: budgetNow.toISOString() },
    usage: REQUIRED_USAGE.map((name) => ({ name, scope: 'account', scopeComplete: true, unit: 'units', source: 'test export', measuredAt: budgetNow.toISOString(),
      periodStart: '2026-11-01T00:00:00Z', periodEnd: '2026-12-01T00:00:00Z', allowance: 100, consumed: 1, baselineForecast: 10, proposedIncrement: ratio * 100 - 10 })),
  };
}
