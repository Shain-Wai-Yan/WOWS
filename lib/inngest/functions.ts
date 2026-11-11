import { inngest } from "../../lib/inngest/client.ts";
import { connectToDatabase } from "../../database/mongoose.ts";
import { withWritePermit } from "../../database/backup-gate.ts";
import { recordActivity, incrementDurableCounter } from '../observability/store.ts';
import { userIdFilter } from '../user-store.ts';
import { evaluateRegistrationExpiration, registrationExpirationFilter } from "../better-auth/registration-lifecycle.ts";
import { NEWS_SUMMARY_EMAIL_PROMPT, PERSONALIZED_WELCOME_EMAIL_PROMPT } from "../../lib/inngest/prompts.ts";
import { sendNewsSummaryEmail, sendWelcomeEmail } from "../email/index.ts";
import { getAllUsersForNewsEmail } from "../../lib/internal/user-data.ts";
import { getWatchlistSymbolsByEmail } from "../../lib/internal/watchlist-data.ts";
import { getNews } from "../../lib/actions/finnhub.actions.ts";
import { getFormattedTodayDate } from "../../lib/utils.ts";
import { SYMBOL_UNIVERSE } from "../../lib/seo/symbol-universe.ts";
import { COMMODITY_SYMBOLS } from "../../lib/markets/commodity-futures.ts";
import { refreshBatch } from "../../lib/warm-cache/refresh.ts";
import { warmStoreEnabled } from "../../lib/warm-cache/store.ts";
// MarketNewsArticle is a global ambient type (see types/global.d.ts)
type UserForNewsEmail = { id: string; email: string; name: string };

const NEWS_FETCH_BATCH = 25;
const NEWS_AI_BATCH = 10;
const NEWS_EMAIL_BATCH = 50;

/**
 * Symbols per Inngest step in the warm-cache refresh.
 *
 * ~403 curated symbols at 25 a step is ~17 steps, which keeps each step short
 * enough for a serverless host while staying far below the per-run step budget.
 * One step per symbol would be 403, which is both slower and wasteful.
 */
const WARM_CHUNK_SIZE = 25;

/**
 * Paper trading and alerts are owned by the always-on paper worker. Inngest
 * owns lifecycle email, daily news, and the warm bar cache.
 *
 * The population is every account with a position or a resting order, not just
 * those with resting orders — see `loadActiveTickState` for why that
 * distinction was a bug rather than an optimisation.
 *
 * Prices are fetched once for the whole tick and threaded into every account.
 * That is what makes widening the population affordable: cost now scales with
 * the number of distinct symbols anyone holds, not with the number of accounts.
 * It also means every account in a tick is valued against the same prices, and
 * that a retried step reuses the memoized map rather than re-pricing against a
 * market that has moved.
 */


export const sendSignUpEmail = inngest.createFunction(
    { id: 'sign-up-email', concurrency: { limit: 5 } },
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

            const { data: { id, email, name } } = event;

            return await sendWelcomeEmail({ email, name, intro: introText, userId: id });
        });

        return {
            success: true,
            message: 'Welcome email sent successfully'
        };
    }
);

const DAILY_ARTICLE_CAP = 6;

/**
 * A user's own watchlist first; a quiet inbox falls back to general market
 * news rather than sending nothing. `getNews([])` inside `fetchUserNews`
 * already resolves to the general feed for a watchlist-less user, so this
 * second call only fires when someone IS tracking symbols but nothing on
 * them cleared `validateArticle` today.
 */
async function fetchNewsForUser(user: UserForNewsEmail): Promise<MarketNewsArticle[]> {
    const symbols = await getWatchlistSymbolsByEmail(user.email);
    const tracked = (await getNews(symbols)) ?? [];
    if (tracked.length > 0) return tracked.slice(0, DAILY_ARTICLE_CAP);

    const general = (await getNews()) ?? [];
    return general.slice(0, DAILY_ARTICLE_CAP);
}

export const sendDailyNewsSummary = inngest.createFunction(
    { id: 'daily-news-summary', concurrency: { limit: 1 } },
    [ { event: 'app/send.daily.news' }, { cron: '0 12 * * *' } ],
    async ({ step }) => {
        const users = (await step.run('get-all-users', getAllUsersForNewsEmail)) as UserForNewsEmail[];
        if (!users || users.length === 0) return { success: false, message: 'No users found for news email' };

        const withNews: { user: UserForNewsEmail; articles: MarketNewsArticle[] }[] = [];
        for (let i = 0; i < users.length; i += NEWS_FETCH_BATCH) {
            const batch = users.slice(i, i + NEWS_FETCH_BATCH);
            const chunkResult = await step.run(`fetch-news-${i / NEWS_FETCH_BATCH}`, () =>
                Promise.all(
                    batch.map(async (user) => {
                        try {
                            return { user, articles: await fetchNewsForUser(user) };
                        } catch (e) {
                            console.error('daily-news: error preparing user news', user.email, e);
                            return { user, articles: [] as MarketNewsArticle[] };
                        }
                    })
                )
            );
            withNews.push(...chunkResult);
        }

        const summaries: { user: UserForNewsEmail; newsContent: string | null }[] = [];
        for (let i = 0; i < withNews.length; i += NEWS_AI_BATCH) {
            const batch = withNews.slice(i, i + NEWS_AI_BATCH);
            const batchSummaries = await step.run(`summarize-batch-${i / NEWS_AI_BATCH}`, async () => {
                return await Promise.all(batch.map(async ({ user, articles }) => {
                    try {
                        const prompt = NEWS_SUMMARY_EMAIL_PROMPT.replace('{{newsData}}', JSON.stringify(articles, null, 2));
                        const res = await fetch(
                            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`,
                            {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                signal: AbortSignal.timeout(15_000),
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
            });
            summaries.push(...batchSummaries);
        }

        for (let i = 0; i < summaries.length; i += NEWS_EMAIL_BATCH) {
            const batch = summaries.slice(i, i + NEWS_EMAIL_BATCH);
            await step.run(`send-emails-${i / NEWS_EMAIL_BATCH}`, () =>
                Promise.all(
                    batch.map(async ({ user, newsContent }) => {
                        if (!newsContent) return false;
                        try {
                            return await sendNewsSummaryEmail({
                                email: user.email,
                                date: getFormattedTodayDate(),
                                newsContent,
                                userId: user.id,
                            });
                        } catch (e) {
                            // Swallowed on purpose: one bad address must not fail the
                            // step and replay 49 already-delivered emails on retry.
                            console.error('daily-news: send failed for', user.email, e);
                            return false;
                        }
                    })
                )
            );
        }

        return { success: true, message: 'Daily news summary emails sent successfully' };
    }
);

/**
 * Refills the warm bar cache overnight, so charts stop racing Yahoo on load.
 *
 * Measured on a four-pane dashboard with a cold cache, every pane waits on its
 * own Yahoo round trip — 1517ms, 2048ms, 2068ms, 2176ms. They go out within six
 * milliseconds of each other and run in parallel, so that is not queueing; it
 * is the provider's per-ticker latency, and the spread between fastest and
 * slowest is why panes visibly finish at different times. This job moves that
 * cost off the request path entirely for the curated symbols.
 *
 * WHY ONCE A NIGHT rather than through the day: the store deliberately holds
 * only finished sessions. Today's forming candle arrives over the existing
 * realtime stream, which already paints it a moment after first render, so
 * refreshing intraday would buy a candle we already have at the cost of ~58,000
 * Yahoo calls a day instead of ~400.
 *
 * WHY IT LIVES HERE and not in `services/stream-worker`, which is the other
 * long-lived process: that service is deliberately dependency-free — its
 * Dockerfile has no `npm install` at all — so giving it a database client would
 * undo the thing that makes it simple to deploy. Inngest is already this app's
 * scheduler.
 *
 * The function runs only on weeknights and batches symbols rather than fanning
 * out one step per symbol.
 */
export const warmDailyBars = inngest.createFunction(
    {
        id: 'warm-daily-bars',
        // One run at a time. A run takes minutes; overlapping runs would double
        // the load on Yahoo to write byte-identical rows.
        concurrency: { limit: 1 },
    },
    // 23:00 UTC on weekdays: past the US close in both winter and summer, and
    // past the settle allowance the read side applies (see `expectedLastSession`
    // in lib/warm-cache/window.ts). Weekdays only — a weekend run would refetch
    // Friday's bars to write exactly what is already stored.
    { cron: '0 23 * * 1-5' },
    async ({ step }) => {
        if (!warmStoreEnabled()) {
            // No Turso configured. Not an error: the cache is optional and the
            // app serves live in exactly the way it did before it existed.
            return { skipped: true, reason: 'warm store not configured' };
        }

        const symbols = Array.from(new Set([...SYMBOL_UNIVERSE, ...COMMODITY_SYMBOLS]));
        let refreshed = 0;
        const failures: string[] = [];

        for (let i = 0; i < symbols.length; i += WARM_CHUNK_SIZE) {
            const chunk = symbols.slice(i, i + WARM_CHUNK_SIZE);
            const outcomes = await step.run(`warm-${i / WARM_CHUNK_SIZE}`, async () => {
                const batchOutcomes = await refreshBatch(chunk);

                // Throw inside the durable step, not after it. Inngest memoizes a
                // successful step result, so returning an all-failure result and
                // throwing later would replay that result on every function retry
                // without contacting Yahoo or Turso again.
                if (batchOutcomes.length > 0 && batchOutcomes.every((outcome) => !outcome.ok)) {
                    throw new Error(
                        `Warm cache batch completely failed: 0/${batchOutcomes.length} refreshed. ` +
                        `First failure: ${batchOutcomes[0]?.error ?? 'unknown'}`,
                    );
                }

                return batchOutcomes;
            });

            for (const outcome of outcomes) {
                if (outcome.ok) refreshed += 1;
                else failures.push(`${outcome.symbol}: ${outcome.error ?? 'unknown'}`);
            }
        }

        return { symbols: symbols.length, refreshed, failed: failures.length, failures: failures.slice(0, 20) };
    }
);

/**
 * Expires a pending registration after 24 hours.
 * Listens to app/registration.started and checks whether the deadline has elapsed.
 */
export const expireUnverifiedRegistration = inngest.createFunction(
    { id: 'expire-unverified-registration', concurrency: { limit: 5 } },
    { event: 'app/registration.started' },
    async ({ event, step }) => {
        const userId = event.data.id;
        const expectedExpiresAt = event.data.expiresAt;
        if (!userId) return { success: false, reason: 'No user ID in event' };

        // Sleep until the exact expiration deadline (or 24h fallback if unparseable)
        const deadlineDate = expectedExpiresAt ? new Date(expectedExpiresAt) : null;
        if (deadlineDate && !Number.isNaN(deadlineDate.getTime())) {
            await step.sleepUntil('wait-for-verification', deadlineDate);
        } else {
            await step.sleep('wait-for-verification', '24h');
        }

        type ExpirationStepResult = {
            deleted: boolean;
            newlyDeleted: boolean;
            userStringId?: string;
        };

        const dbResult = await step.run('check-and-delete-unverified', async (): Promise<ExpirationStepResult> => {
            const mongoose = await connectToDatabase();
            const db = mongoose.connection.db;
            if (!db) throw new Error('MongoDB connection not found');

            // Find the user safely with userIdFilter
            const filter = await userIdFilter(userId);
            const user = await db.collection('user').findOne(filter);

            if (!user) return { deleted: false, newlyDeleted: false }; // Already deleted

            // Evaluate registration lifecycle eligibility (guards verified users, legacy accounts, and superseded deadlines)
            const evaluation = evaluateRegistrationExpiration(user, expectedExpiresAt);
            if (!evaluation.eligible) {
                return { deleted: false, newlyDeleted: false };
            }

            // Still unverified and deadline reached: perform atomic conditional deletion
            const userStringId = (user.id as string) || (user._id ? String(user._id) : userId);

            const result = await withWritePermit('auth.expire-unverified-registration', async (): Promise<ExpirationStepResult> => {
                const deleteResult = await db.collection('user').deleteOne(
                    registrationExpirationFilter(user)
                );

                if (deleteResult.deletedCount !== 1) {
                    // Idempotency check: if the user no longer exists, a previous retry of this 
                    // job already removed them. We must still cascade the cleanup.
                    const stillExists = await db.collection('user').findOne({ _id: user._id }, { projection: { _id: 1 } });
                    if (stillExists) {
                        // User still exists, meaning they became verified or their deadline was extended 
                        // right before our deleteOne ran. Do not cascade.
                        return { deleted: false, newlyDeleted: false };
                    }
                }

                // Strictly and only after successful atomic deletion:
                const cleanupPromises: Promise<unknown>[] = [
                    db.collection('session').deleteMany({ userId: userStringId }),
                    db.collection('account').deleteMany({ userId: userStringId }),
                ];
                await Promise.all(cleanupPromises);

                return { deleted: true, newlyDeleted: deleteResult.deletedCount === 1, userStringId };
            });

            return result;
        });

        if (dbResult && dbResult.deleted && dbResult.newlyDeleted && dbResult.userStringId) {
            await step.run('emit-expiration-telemetry', async () => {
                await Promise.all([
                    recordActivity({ actorId: dbResult.userStringId!, feature: 'authentication', action: 'registration_expired' }),
                    incrementDurableCounter('wows_registration_expired_total'),
                ]);
            });
        }

        return { success: true, deleted: dbResult?.deleted || false };
    }
);

/**
 * Daily Inngest Scheduled Job:
 * Evaluates the 200-day SMA macro regime for BTC and calculates +-5% drift bands
 * across all active paper trading accounts.
 */
export const syncCoreRegimeDaily = inngest.createFunction(
    { id: 'sync-core-macro-regime', concurrency: { limit: 1 } },
    [ { event: 'app/portfolio.sync-regime' }, { cron: '0 0 * * *' } ],
    async ({ step }) => {
        const result = await step.run('evaluate-and-sync-core-regime', async () => {
            const { PaperAccountModel } = await import('../../database/models/paperTrading.model.ts');
            const { connectToDatabase } = await import('../../database/mongoose.ts');
            const { syncAccountCoreRegime } = await import('../bot-trading/core-regime.ts');

            await connectToDatabase();
            const accounts = await PaperAccountModel.find({}).select('userId').lean();
            const targetUserIds = accounts.map(a => a.userId);
            if (targetUserIds.length === 0) {
                targetUserIds.push(process.env.BOT_ACCOUNT_USER_ID || 'bot-alpha');
            }

            const results = [];
            for (const userId of targetUserIds) {
                try {
                    const syncRes = await syncAccountCoreRegime(userId, false);
                    results.push({
                        userId,
                        isDefensive: syncRes.regime.isDefensive,
                        rebalanceRequired: syncRes.drift.rebalanceRequired,
                        driftTriggers: syncRes.drift.driftTriggers,
                    });
                } catch (err) {
                    console.error(`[Inngest] Failed to sync core regime for user ${userId}:`, err);
                }
            }
            return results;
        });

        return { success: true, accountsEvaluated: result.length, summary: result };
    }
);

