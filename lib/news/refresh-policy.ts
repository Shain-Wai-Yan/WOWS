import { enforcedNewsMode } from '../cost-control/runtime.ts';

/** Deployment controls, not evidence that the Phase 0 financial gate passed. */
export function resolveNewsRefreshCron(env: Record<string, string | undefined> = process.env): string | null {
  const schedule = env.NEWS_REFRESH_SCHEDULE?.trim() || 'off';
  if (schedule === 'off') return null;
  if (schedule !== '15m' && schedule !== 'hourly') throw new Error('NEWS_REFRESH_SCHEDULE must be off, 15m, or hourly');
  if (env.VERCEL || !env.K_SERVICE) throw new Error('Scheduled news collection is restricted to the Cloud Run worker');
  if (env.NEWS_REFRESH_BUDGET_APPROVED !== 'true') throw new Error('News refresh requires a reviewed Phase 0 budget');
  const budgetMode = enforcedNewsMode(env);
  if (budgetMode === 'off') return null;
  return schedule === 'hourly' || budgetMode === 'hourly' ? '0 * * * *' : '*/15 * * * *';
}
