import { inngest } from './client.ts';
import { resolveNewsRefreshCron } from '../news/refresh-policy.ts';
import { refreshNewsCycle } from '../news/refresh-cycle.ts';

export function createNewsRefreshFunction(env: NodeJS.ProcessEnv = process.env) {
  const cron = resolveNewsRefreshCron(env);
  if (!cron) return null;
  return inngest.createFunction(
    { id: 'market-news-refresh', concurrency: { limit: 1 }, retries: 1 },
    { cron },
    async ({ step }) => step.run('collect-and-persist', () => refreshNewsCycle()),
  );
}
