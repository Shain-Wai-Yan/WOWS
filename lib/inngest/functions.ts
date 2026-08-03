import { inngest } from "@/lib/inngest/client";
import { NEWS_SUMMARY_EMAIL_PROMPT, PERSONALIZED_WELCOME_EMAIL_PROMPT } from "@/lib/inngest/prompts";
import { sendNewsSummaryEmail, sendWelcomeEmail, sendPriceAlertEmail } from "@/lib/nodemailer";
import { getAllUsersForNewsEmail, getUserContactsByIds } from "@/lib/actions/user.actions";
import { evaluateActiveAlerts, markAlertNotified } from "@/lib/alerts/alert-engine";
import { getWatchlistSymbolsByEmail } from "@/lib/actions/watchlist.actions";
import { getNews } from "@/lib/actions/finnhub.actions";
import { getFormattedTodayDate } from "@/lib/utils";
import { evaluateUserOpenOrders, userIdsWithOpenOrders, recordEquitySnapshot } from "@/lib/paper-trading/order-engine";
// MarketNewsArticle is a global ambient type (see types/global.d.ts)
type UserForNewsEmail = { id: string; email: string; name: string };

// Background fill engine: every minute, evaluate resting limit/stop orders and
// run margin-call liquidation for every account that has open orders.
export const processPaperOrders = inngest.createFunction(
    { id: 'process-paper-orders' },
    { cron: '* * * * *' },
    async ({ step }) => {
        const userIds = await step.run('load-users-with-open-orders', () => userIdsWithOpenOrders());
        for (const userId of userIds) {
            await step.run(`evaluate-orders-${userId}`, async () => {
                await evaluateUserOpenOrders(userId);
                await recordEquitySnapshot(userId);
                return { userId };
            });
        }
        return { evaluated: userIds.length };
    }
);

/**
 * Price alerts: sweep every active alert each minute and email the ones that fire.
 *
 * Runs as its own function rather than inside `processPaperOrders` because the
 * two have different populations — that one iterates users holding open orders,
 * this one iterates symbols anyone is watching, and most users have one without
 * the other.
 *
 * The sweep itself prices each distinct symbol once for all users watching it
 * (see `lib/alerts/engine.ts`), so the upstream cost scales with the number of
 * *symbols* under alert, not the number of alerts.
 */
export const processPriceAlerts = inngest.createFunction(
    { id: 'process-price-alerts' },
    { cron: '* * * * *' },
    async ({ step }) => {
        const fired = await step.run('evaluate-active-alerts', () => evaluateActiveAlerts());

        if (fired.length === 0) return { triggered: 0, notified: 0 };

        const contacts = await step.run('load-alert-recipients', () =>
            getUserContactsByIds(fired.map((alert) => alert.userId))
        );

        let notified = 0;

        for (const alert of fired) {
            const contact = contacts[alert.userId];
            // The alert already flipped to `triggered` in the sweep, so a user
            // we cannot reach still sees it in the UI — it just never emails.
            if (!contact?.email) continue;

            await step.run(`notify-alert-${alert.id}`, async () => {
                await sendPriceAlertEmail({
                    email: contact.email,
                    symbol: alert.symbol,
                    company: alert.company,
                    condition: alert.condition,
                    threshold: alert.threshold,
                    price: alert.price,
                });
                // Guarded on notifiedAt being unset, so an Inngest retry of
                // this step cannot send the same alert a second time.
                await markAlertNotified(alert.id);
                return { alertId: alert.id };
            });

            notified += 1;
        }

        return { triggered: fired.length, notified };
    }
);

export const sendSignUpEmail = inngest.createFunction(
    { id: 'sign-up-email' },
    { event: 'app/user.created' },
    async ({ event, step }) => {
        const userProfile = `
            - Country: ${event.data.country}
            - Investment goals: ${event.data.investmentGoals}
            - Risk tolerance: ${event.data.riskTolerance}
            - Preferred industry: ${event.data.preferredIndustry}
        `;

        const prompt = PERSONALIZED_WELCOME_EMAIL_PROMPT.replace('{{userProfile}}', userProfile);

        const response = await step.ai.infer('generate-welcome-intro', {
            model: step.ai.models.gemini({ model: 'gemini-2.5-flash-lite' }),
            body: {
                contents: [
                    {
                        role: 'user',
                        parts: [
                            { text: prompt }
                        ]
                    }
                ]
            }
        });

        await step.run('send-welcome-email', async () => {
            const part = response.candidates?.[0]?.content?.parts?.[0];
            const introText = (part && 'text' in part ? part.text : null) || 'Thanks for joining WOWS. You now have the tools to track markets and make smarter moves.';

            const { data: { email, name } } = event;

            return await sendWelcomeEmail({ email, name, intro: introText });
        });

        return {
            success: true,
            message: 'Welcome email sent successfully'
        };
    }
);

export const sendDailyNewsSummary = inngest.createFunction(
    { id: 'daily-news-summary' },
    [ { event: 'app/send.daily.news' }, { cron: '0 12 * * *' } ],
    async ({ step }) => {
        // Step #1: Get all users for news delivery
        const users = await step.run('get-all-users', getAllUsersForNewsEmail);

        if (!users || users.length === 0) return { success: false, message: 'No users found for news email' };

        // Step #2: For each user, get watchlist symbols -> fetch news (fallback to general)
        const results = await step.run('fetch-user-news', async () => {
            const perUser: Array<{ user: UserForNewsEmail; articles: MarketNewsArticle[] }> = [];
            for (const user of users as UserForNewsEmail[]) {
                try {
                    const symbols = await getWatchlistSymbolsByEmail(user.email);
                    let articles = await getNews(symbols);
                    // Enforce max 6 articles per user
                    articles = (articles || []).slice(0, 6);
                    // If still empty, fallback to general
                    if (!articles || articles.length === 0) {
                        articles = await getNews();
                        articles = (articles || []).slice(0, 6);
                    }
                    perUser.push({ user, articles });
                } catch (e) {
                    console.error('daily-news: error preparing user news', user.email, e);
                    perUser.push({ user, articles: [] });
                }
            }
            return perUser;
        });

        // Step #3: (placeholder) Summarize news via AI
        const userNewsSummaries: { user: UserForNewsEmail; newsContent: string | null }[] = [];

        for (const { user, articles } of results) {
            try {
                const prompt = NEWS_SUMMARY_EMAIL_PROMPT.replace('{{newsData}}', JSON.stringify(articles, null, 2));

                const response = await step.ai.infer(`summarize-news-${user.email}`, {
                    model: step.ai.models.gemini({ model: 'gemini-2.5-flash-lite' }),
                    body: {
                        contents: [{ role: 'user', parts: [{ text: prompt }] }]
                    }
                });

                const part = response.candidates?.[0]?.content?.parts?.[0];
                const newsContent = (part && 'text' in part ? part.text : null) || 'No market news.';

                userNewsSummaries.push({ user, newsContent });
            } catch (e) {
                console.error('Failed to summarize news for : ', user.email);
                userNewsSummaries.push({ user, newsContent: null });
            }
        }

        // Step #4: (placeholder) Send the emails
        await step.run('send-news-emails', async () => {
            await Promise.all(
                userNewsSummaries.map(async ({ user, newsContent }) => {
                    if (!newsContent) return false;

                    // `user.id` signs the unsubscribe link, so the footer opts
                    // out this recipient specifically.
                    return await sendNewsSummaryEmail({
                        email: user.email,
                        date: getFormattedTodayDate(),
                        newsContent,
                        userId: user.id,
                    });
                })
            );
        });

        return { success: true, message: 'Daily news summary emails sent successfully' };
    }
);
