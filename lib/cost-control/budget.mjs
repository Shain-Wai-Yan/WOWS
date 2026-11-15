/** Phase 0 policy. Published allowances are not evidence of available capacity. */
export const REQUIRED_USAGE = [
  'inngest.executions', 'inngest.events', 'inngest.spanBytes',
  'gcp.cpuSeconds', 'gcp.memoryGiBSeconds', 'gcp.requests', 'gcp.egress',
  'gcp.logging', 'gcp.buildMinutes', 'gcp.artifactStorage', 'gcp.buildStorage',
  'gcp.secretVersions', 'gcp.secretAccesses',
  'redis.requests', 'redis.storage', 'turso.reads', 'turso.writes', 'turso.storage',
  'providers',
  'github.actionsMinutes',
];

export function newsForecast(days = 30, intervalMinutes = 15, steps = 1, retries = 1) {
  if (![days, intervalMinutes, steps, retries].every(Number.isInteger)
    || days < 1 || days > 31 || intervalMinutes < 1 || steps < 0 || retries < 0) {
    throw new Error('Invalid forecast parameters');
  }
  const runs = Math.ceil(days * 1440 / intervalMinutes);
  return {
    days, intervalMinutes, runs, stepsPerRun: steps,
    nominalExecutions: runs * (1 + steps),
    // Conservative planning bound, not a claim about provider retry accounting.
    retryReserveExecutions: runs * (1 + steps) * retries,
  };
}

function evaluateEvidence(evidence, now = new Date(), threshold = 0.7, requirePerformance = true) {
  const reasons = [];
  const fresh = (value) => {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) && timestamp <= now.getTime()
      && now.getTime() - timestamp <= 86400_000;
  };
  if (!evidence || evidence.schemaVersion !== 1) reasons.push('Missing schemaVersion: 1 evidence');
  const billing = evidence?.billing;
  if (!billing?.account || !billing?.source || !fresh(billing?.measuredAt)
    || billing?.allProjectsVerified !== true
    || billing?.freeTierOnly !== true || billing?.netCost !== 0
    || billing?.unexplainedCharges !== 0) {
    reasons.push('Billing must verify all projects, zero net cost without trial/promotional credits, and no unexplained charges within 24 hours');
  }
  if (evidence?.inngestAccountingVerified !== true) reasons.push('Inngest run/step/failure/retry accounting has not been verified');
  const vercel = evidence?.vercelBaseline;
  if (requirePerformance && (vercel?.verified !== true || !vercel?.source || !fresh(vercel?.measuredAt)
    || ![vercel?.activeCpuMs, vercel?.invocations, vercel?.durationMs]
      .every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    || !(Date.parse(vercel?.periodStart) < Date.parse(vercel?.periodEnd)
      && Date.parse(vercel?.periodEnd) <= now.getTime()))) {
    reasons.push('Missing recent Vercel CPU/invocation/duration baseline');
  }
  const rows = Array.isArray(evidence?.usage) ? evidence.usage : [];
  for (const name of REQUIRED_USAGE) {
    const matches = rows.filter((row) => row?.name === name);
    if (!matches.length) { reasons.push(`Missing usage: ${name}`); continue; }
    for (const row of matches) {
      const values = [row.allowance, row.consumed, row.baselineForecast, row.proposedIncrement];
      const valid = values.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
        && row.allowance > 0 && row.baselineForecast >= row.consumed;
      const start = Date.parse(row.periodStart), end = Date.parse(row.periodEnd);
      if (!valid || !row.scope || !row.unit || !row.source || !fresh(row.measuredAt)
        || !(start <= now.getTime() && now.getTime() < end)
        || row.scopeComplete !== true) {
        reasons.push(`Incomplete, stale, or invalid evidence: ${name}`);
        continue;
      }
      if (row.baselineForecast + row.proposedIncrement >= row.allowance * threshold) {
        reasons.push(`Insufficient 30% headroom: ${name} (${row.scope})`);
      }
    }
  }
  return { passed: reasons.length === 0, reasons };
}

export function evaluateCostGate(evidence, now = new Date()) {
  return evaluateEvidence(evidence, now);
}

/** Forecasts include existing work and the entire proposed phase, not just news. */
export function deriveOperatingMode(evidence, now = new Date()) {
  const integrity = evaluateEvidence(evidence, now, Infinity, false);
  if (!integrity.passed) return { mode: 'off', reasons: integrity.reasons, maximumRatio: null };
  const maximumRatio = Math.max(...evidence.usage.map((row) => (row.baselineForecast + row.proposedIncrement) / row.allowance));
  return {
    mode: maximumRatio >= 0.85 ? 'off' : maximumRatio >= 0.7 ? 'hourly' : 'normal',
    maximumRatio,
    reasons: maximumRatio >= 0.7 ? ['Forecast approaches a shared free-tier allowance'] : [],
  };
}
