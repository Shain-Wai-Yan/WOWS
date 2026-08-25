import { getAllUsersForNewsEmail } from '../actions/user.actions.ts';
import { getWatchlistSymbolsByEmail } from '../actions/watchlist.actions.ts';
import { getNews } from '../actions/finnhub.actions.ts';
import { sendNewsSummaryEmail } from '../email/index.ts';
import { NEWS_SUMMARY_EMAIL_PROMPT } from './prompts.ts';
import { getFormattedTodayDate } from '../utils.ts';


type UserForNewsEmail = { id: string; email: string; name: string };
const DAILY_ARTICLE_CAP = 6;
const NEWS_FETCH_BATCH = 25;
const NEWS_AI_BATCH = 10;
const NEWS_EMAIL_BATCH = 50;

async function fetchNewsForUser(user: UserForNewsEmail): Promise<MarketNewsArticle[]> {
    const symbols = await getWatchlistSymbolsByEmail(user.email);
    const tracked = (await getNews(symbols)) ?? [];
    if (tracked.length > 0) return tracked.slice(0, DAILY_ARTICLE_CAP);

    const general = (await getNews()) ?? [];
    return general.slice(0, DAILY_ARTICLE_CAP);
}

export async function runDailyNews(): Promise<{ sent: number; errors: number }> {
    const users = (await getAllUsersForNewsEmail()) as UserForNewsEmail[];
    if (!users || users.length === 0) {
        console.log('No users found for news email');
        return { sent: 0, errors: 0 };
    }

    const withNews: { user: UserForNewsEmail; articles: MarketNewsArticle[] }[] = [];
    for (let i = 0; i < users.length; i += NEWS_FETCH_BATCH) {
        const batch = users.slice(i, i + NEWS_FETCH_BATCH);
        const chunkResult = await Promise.all(
            batch.map(async (user) => {
                try {
                    return { user, articles: await fetchNewsForUser(user) };
                } catch (e) {
                    console.error('daily-news: error preparing user news', user.email, e);
                    return { user, articles: [] as MarketNewsArticle[] };
                }
            })
        );
        withNews.push(...chunkResult);
    }

    const summaries: { user: UserForNewsEmail; newsContent: string | null }[] = [];
    for (let i = 0; i < withNews.length; i += NEWS_AI_BATCH) {
        const batch = withNews.slice(i, i + NEWS_AI_BATCH);
        const batchSummaries = await Promise.all(batch.map(async ({ user, articles }) => {
            try {
                const prompt = NEWS_SUMMARY_EMAIL_PROMPT.replace('{{newsData}}', JSON.stringify(articles, null, 2));
                const res = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: [{ role: 'user', parts: [{ text: prompt }] }],
                        }),
                    },
                );
                
                if (!res.ok) {
                    throw new Error(`Gemini API error: ${res.status} ${res.statusText}`);
                }

                const json = await res.json();
                const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
                return { user, newsContent: text ?? 'No market news.' };
            } catch (e) {
                console.error('daily-news: summarization failed for', user.email, e);
                return { user, newsContent: null };
            }
        }));
        summaries.push(...batchSummaries);
    }

    let sent = 0;
    let errors = 0;

    for (let i = 0; i < summaries.length; i += NEWS_EMAIL_BATCH) {
        const batch = summaries.slice(i, i + NEWS_EMAIL_BATCH);
        const emailResults = await Promise.all(
            batch.map(async ({ user, newsContent }) => {
                if (!newsContent) return false;
                try {
                    await sendNewsSummaryEmail({
                        email: user.email,
                        date: getFormattedTodayDate(),
                        newsContent,
                        userId: user.id,
                    });
                    return true;
                } catch (e) {
                    console.error('daily-news: send failed for', user.email, e);
                    return false;
                }
            })
        );

        for (const success of emailResults) {
            if (success) sent++;
            else errors++;
        }
    }

    return { sent, errors };
}
