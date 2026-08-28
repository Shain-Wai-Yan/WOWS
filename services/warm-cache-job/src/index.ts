import { refreshBatch } from '../../../lib/warm-cache/refresh.ts';
import { warmStoreEnabled } from '../../../lib/warm-cache/store.ts';
import { SYMBOL_UNIVERSE } from '../../../lib/seo/symbol-universe.ts';

const WARM_CHUNK_SIZE = 25;

async function main() {
    if (process.env.ENABLE_STANDALONE_JOBS !== 'true') {
        console.log('[warm-cache-job] skipped: Inngest is the canonical scheduler; set ENABLE_STANDALONE_JOBS=true only for a standalone deployment');
        return;
    }
    console.log('[warm-cache-job] starting...');
    if (!warmStoreEnabled()) {
        console.log('[warm-cache-job] skipped: warm store not configured');
        process.exit(0);
    }

    const symbols = [...SYMBOL_UNIVERSE];
    let refreshed = 0;
    const failures: string[] = [];

    for (let i = 0; i < symbols.length; i += WARM_CHUNK_SIZE) {
        const chunk = symbols.slice(i, i + WARM_CHUNK_SIZE);
        const outcomes = await refreshBatch(chunk);

        for (const outcome of outcomes) {
            if (outcome.ok) refreshed += 1;
            else failures.push(`${outcome.symbol}: ${outcome.error ?? 'unknown'}`);
        }
    }

    console.log(`[warm-cache-job] finished: symbols=${symbols.length} refreshed=${refreshed} failed=${failures.length}`);
    if (failures.length > 0) {
        console.error('[warm-cache-job] First 20 failures:', failures.slice(0, 20));
    }
    
    // In Northflank Cron, a non-zero exit code marks the job run as Failed.
    // If we refreshed mostly successfully, we can exit 0. If completely failed, exit 1.
    if (failures.length === symbols.length && symbols.length > 0) {
        process.exit(1);
    }
    process.exit(0);
}

main().catch(e => {
    console.error('Fatal startup error', e);
    process.exit(1);
});
