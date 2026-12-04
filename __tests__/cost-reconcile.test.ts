import { afterEach, expect, it, vi } from 'vitest';
import { deriveOperatingMode } from '../lib/cost-control/budget.mjs';
import { enforcedNewsMode } from '../lib/cost-control/runtime.ts';
import { reconcileCostControls } from '../scripts/cost-reconcile.mjs';
import { costEvidence, budgetNow } from './fixtures/cost-evidence.ts';
import { readFile } from 'node:fs/promises';

afterEach(() => vi.useRealTimers());
const mandatory = ['sign-up-email', 'daily-news-summary', 'warm-daily-bars', 'expire-unverified-registration', 'sync-core-macro-regime'].map((id) => ({ id }));

function io(schedule: string, operator = 'true') {
  let replaced: unknown;
  const run = vi.fn(async (args: string[]) => {
    if (args[2] === 'describe') return JSON.stringify({
      metadata: { resourceVersion: 'test-version' },
      status: { url: 'https://worker-test.a.run.app', traffic: [{ latestRevision: true, percent: 100 }] },
      spec: { template: { spec: { containers: [{ env: [{ name: 'NEWS_REFRESH_OPERATOR_ENABLED', value: operator }, { name: 'NEWS_REFRESH_BUDGET_APPROVED', value: 'true' }] }] } } },
    });
    if (args[2] === 'replace') replaced = JSON.parse(await readFile(args[3], 'utf8'));
    return '';
  });
  let lists = 0;
  const fetcher = vi.fn(async (url: string) => {
    if (url.includes('/functions?')) {
      lists++;
      return Response.json({ data: [...mandatory, ...(lists > 1 && schedule !== 'off' ? [{ id: 'market-news-refresh', triggers: [{ type: 'CRON', value: schedule === 'hourly' ? '0 * * * *' : '*/15 * * * *' }] }] : [])], page: { hasMore: false } });
    }
    return Response.json({ data: { status: 'success', id: 'sync-id' } });
  });
  return { run, fetch: fetcher, now: budgetNow, apply: true, replacement: () => replaced, env: { COST_CONTROL_INITIAL_GATE_PASSED: 'true', INNGEST_API_KEY: 'test-credential' } };
}

it('uses account-wide forecasts at exact thresholds and turns off optional work for missing/stale evidence', () => {
  expect(deriveOperatingMode(costEvidence(0.69), budgetNow).mode).toBe('normal');
  expect(deriveOperatingMode(costEvidence(0.7), budgetNow).mode).toBe('hourly');
  expect(deriveOperatingMode(costEvidence(0.85), budgetNow).mode).toBe('off');
  expect(deriveOperatingMode(null, budgetNow).mode).toBe('off');
  expect(deriveOperatingMode(costEvidence(), new Date('2026-11-17T00:00:00Z')).mode).toBe('off');
});
it('runtime enforcement is opt-in and expires stored evidence instead of trusting it forever', () => {
  vi.useFakeTimers(); vi.setSystemTime(budgetNow);
  expect(enforcedNewsMode({})).toBe('normal');
  expect(enforcedNewsMode({ COST_CONTROL_ENFORCEMENT: 'true' })).toBe('off');
  const env = { COST_CONTROL_ENFORCEMENT: 'true', COST_CONTROL_EVIDENCE_B64: Buffer.from(JSON.stringify(costEvidence())).toString('base64') };
  expect(enforcedNewsMode(env)).toBe('normal');
  vi.advanceTimersByTime(86400_001);
  expect(enforcedNewsMode(env)).toBe('off');
});
it('dry runs do not perform any external requests or configuration changes', async () => {
  const mocks = io('hourly'); mocks.apply = false;
  expect((await reconcileCostControls(costEvidence(0.7), mocks)).schedule).toBe('hourly');
  expect(mocks.run).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
});
it('initial review cannot be bypassed by invoking the controller with apply', async () => {
  const mocks = io('off'); mocks.env.COST_CONTROL_INITIAL_GATE_PASSED = 'false';
  await expect(reconcileCostControls(null, mocks)).rejects.toThrow('Phase 0');
  expect(mocks.run).not.toHaveBeenCalled();
});
it('merges only cost controls, syncs Inngest and verifies the new cadence while preserving lifecycle functions', async () => {
  const mocks = io('hourly');
  const result = await reconcileCostControls(costEvidence(0.7), mocks);
  expect(result).toMatchObject({ applied: true, synced: true, schedule: 'hourly' });
  const args = mocks.run.mock.calls[1][0];
  expect(args[2]).toBe('replace');
  expect(JSON.stringify(mocks.replacement())).toContain('test-version');
  expect(JSON.stringify(mocks.replacement())).toContain('COST_CONTROL_STATE_B64');
  expect(args.some((arg) => arg.startsWith('--set-env-vars') || arg.startsWith('--env-vars-file'))).toBe(false);
  expect(mocks.fetch.mock.calls.some(([url]) => url.endsWith('/syncs'))).toBe(true);
});
it('removes optional registration at 85% and respects an operator stop during recovery', async () => {
  expect(await reconcileCostControls(costEvidence(0.85), io('off'))).toMatchObject({ synced: true, schedule: 'off' });
  expect(await reconcileCostControls(costEvidence(0.5), io('off', 'false'))).toMatchObject({ synced: true, schedule: 'off' });
});
it('refuses destructive sync when the remote registry contains unknown active functions', async () => {
  const mocks = io('off'); mocks.fetch.mockResolvedValue(Response.json({ data: [...mandatory, { id: 'unrelated-business-job' }], page: { hasMore: false } }));
  await expect(reconcileCostControls(costEvidence(0.85), mocks)).rejects.toThrow('Unknown active');
  expect(mocks.run).not.toHaveBeenCalled();
});
it('allows registered optional macro cron functions alongside lifecycle functions', async () => {
  const mocks = io('off');
  const original = mocks.fetch.getMockImplementation()!;
  let lists = 0;
  mocks.fetch.mockImplementation(async (url: string) => {
    if (url.includes('/functions?')) {
      lists++;
      const macroFns = [
        { id: 'macro-market-refresh' },
        { id: 'macro-rates-refresh' },
        { id: 'macro-global-release-etl' },
      ];
      return Response.json({ data: [...mandatory, ...macroFns], page: { hasMore: false } });
    }
    return original(url);
  });
  await expect(reconcileCostControls(costEvidence(0.85), mocks)).resolves.toMatchObject({ synced: true, schedule: 'off' });
  expect(lists).toBe(2);
});
it('a sync failure is never reported as a successful reconciliation', async () => {
  const mocks = io('off');
  const original = mocks.fetch.getMockImplementation()!;
  mocks.fetch.mockImplementation(async (url) => url.endsWith('/syncs') ? Response.json({ data: { status: 'error' } }) : original(url));
  await expect(reconcileCostControls(costEvidence(0.85), mocks)).rejects.toThrow('sync did not complete');
});
