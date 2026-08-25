import { connectToDatabase } from '../../../database/mongoose.ts';
import { runDailyNews } from '../../../lib/background/news.ts';

async function main() {
    console.log('[daily-news-job] starting...');
    await connectToDatabase();
    const result = await runDailyNews();
    console.log(`[daily-news-job] sent=${result.sent} errors=${result.errors}`);
    process.exit(result.errors > 0 ? 1 : 0);
}

main().catch(e => {
    console.error('Fatal startup error', e);
    process.exit(1);
});
