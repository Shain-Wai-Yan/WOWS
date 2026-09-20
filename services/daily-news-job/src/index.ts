import { connectToDatabase, disconnectFromDatabase } from '../../../database/mongoose.ts';
import { runDailyNews } from '../../../lib/background/news.ts';

async function main() {
    if (process.env.ENABLE_STANDALONE_JOBS !== 'true') {
        console.log('[daily-news-job] skipped: Inngest is the canonical scheduler; set ENABLE_STANDALONE_JOBS=true only for a standalone deployment');
        return;
    }
    console.log('[daily-news-job] starting...');
    await connectToDatabase();
    try {
        const result = await runDailyNews();
        console.log(`[daily-news-job] sent=${result.sent} errors=${result.errors}`);
        await disconnectFromDatabase();
        // Any missed recipient keeps the run retryable. Delivery has stable
        // idempotency keys, so retrying will not duplicate messages that were
        // already accepted during a partially successful attempt.
        if (result.errors > 0) {
            process.exit(1);
        }
        process.exit(0);
    } catch (e) {
        await disconnectFromDatabase().catch(() => {});
        throw e;
    }
}

main().catch(e => {
    console.error('Fatal startup error', e);
    process.exit(1);
});
