import { inngest } from "../../lib/inngest/client.ts";
import { NEWS_SUMMARY_EMAIL_PROMPT, PERSONALIZED_WELCOME_EMAIL_PROMPT } from "../../lib/inngest/prompts.ts";
import { sendNewsSummaryEmail, sendWelcomeEmail, sendPriceAlertEmail } from "../email/index.ts";
import { getAllUsersForNewsEmail, getUserContactsByIds } from "../../lib/actions/user.actions.ts";
import { evaluateActiveAlerts, leaseAlertForNotification, markAlertNotified, findUnnotifiedTriggeredAlerts } from "../../lib/alerts/alert-engine.ts";
import { getWatchlistSymbolsByEmail } from "../../lib/actions/watchlist.actions.ts";
import { getNews } from "../../lib/actions/finnhub.actions.ts";
import { getFormattedTodayDate } from "../../lib/utils.ts";
import { loadActiveTickState, sweepAccounts, pruneIntradayEquityPoints } from "../../lib/paper-trading/order-engine.ts";
import { getPricesForSymbols } from "../../lib/paper-trading/pricing.ts";
import { SYMBOL_UNIVERSE } from "../../lib/seo/symbol-universe.ts";
import { refreshBatch } from "../../lib/warm-cache/refresh.ts";
import { warmStoreEnabled } from "../../lib/warm-cache/store.ts";
// MarketNewsArticle is a global ambient type (see types/global.d.ts)
type UserForNewsEmail = { id: string; email: string; name: string };

/** Accounts per Inngest step. Bounds one step's runtime on a serverless host. */
const SWEEP_CHUNK_SIZE = 25;

const NEWS_FETCH_BATCH = 25;
const NEWS_AI_BATCH = 10;
const NEWS_EMAIL_BATCH = 50;
const ALERT_EMAIL_BATCH = 50;

/**
 * Symbols per Inngest step in the warm-cache refresh.
 *
 * ~403 curated symbols at 25 a step is ~17 steps, which keeps each step short
 * enough for a serverless host while staying far below the per-run step budget.
 * One step per symbol would be 403, which is both slower and wasteful.
 */
const WARM_CHUNK_SIZE = 25;

/**
 * Margin liquidation writes only when this is explicitly enabled.
 *
 * `runMarginCall` has been unreachable from the cron for its whole life — it sat
 * behind an early return for "no resting orders" — so accounts have been sitting
 * over maintenance with nothing enforcing it. Enabling enforcement and
 * liquidating them in the same release would fire a burst of forced sales on
 * accounts that have been in breach for weeks, with no warning.
 *
 * So the first deploy runs with this unset: the sweep decides, logs what it
 * would sell, and writes nothing. Read the count, then set
 * `PAPER_MARGIN_LIQUIDATION=enabled`.
 *
 * This gates the cron only. Liquidation on the order-placement path is
 * unchanged — that user is present and acting, and it has always worked.
 */
const liquidationEnabled = () => process.env.PAPER_MARGIN_LIQUIDATION === 'enabled';

/**
 * Every minute: fill resting orders, enforce maintenance margin, sample equity.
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
export const processPaperOrders = inngest.createFunction(
    {
        id: 'process-paper-orders',
        // Liquidation is read-then-write with no claim on the position, unlike
        // the alert sweep's conditional update. Two overlapping runs could sell
        // the same position twice. This is the cheap mitigation; a conditional
        // update on the position document is the real fix.
        // TODO: claim positions with a conditional update, then lift this.
        concurrency: { limit: 1 },
    },
    { cron: '*/3 * * * *' },
    async ({ step }) => {
        const tick = await step.run('load-tick-and-prune', async () => {
            const pruned = await pruneIntradayEquityPoints();
            const { userIds, symbols } = await loadActiveTickState();
            return {
                userIds,
                symbolCount: symbols.length,
                prices: symbols.length > 0 ? await getPricesForSymbols(symbols) : {},
                pruned
            };
        });

        const dryRun = !liquidationEnabled();
        if (tick.userIds.length === 0) return { swept: 0, symbols: 0, pruned: tick.pruned, dryRun };

        let liquidated = 0;
        let errors = 0;

        for (let i = 0; i < tick.userIds.length; i += SWEEP_CHUNK_SIZE) {
            const chunk = tick.userIds.slice(i, i + SWEEP_CHUNK_SIZE);
            const result = await step.run(`sweep-${i / SWEEP_CHUNK_SIZE}`, () =>
                sweepAccounts(chunk, tick.prices, { dryRun }),
            );
            liquidated += result.liquidated;
            errors += result.errors;
        }

        return { swept: tick.userIds.length, symbols: tick.symbolCount, liquidated, errors, pruned: tick.pruned, dryRun };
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
    {
        id: 'process-price-alerts',
        // Same reasoning as process-paper-orders: a slow send could still be
        // in flight when the next tick fires, and a stale lease shouldn't be
        // stealable by an overlapping run of this same function.
        concurrency: { limit: 1 },
    },
    { cron: '*/3 * * * *' },
    async ({ step }) => {
        const { fired, retrying } = await step.run('evaluate-and-find-alerts', async () => {
            return {
                fired: await evaluateActiveAlerts(),
                retrying: await findUnnotifiedTriggeredAlerts()
            };
        });
        
        const seen = new Set<string>();
        const allToNotify = [...fired, ...retrying].filter(a => (seen.has(a.id) ? false : (seen.add(a.id), true)));

        if (allToNotify.length === 0) return { triggered: fired.length, notified: 0 };

        const contacts = await step.run('load-alert-recipients', () =>
            getUserContactsByIds(allToNotify.map((alert) => alert.userId))
        );

        const sendable = allToNotify
            .map(alert => ({ alert, contact: contacts[alert.userId] }))
            .filter(({ contact }) => contact?.email);

        let notified = 0;
        for (let i = 0; i < sendable.length; i += ALERT_EMAIL_BATCH) {
            const batch = sendable.slice(i, i + ALERT_EMAIL_BATCH);
            const result = await step.run(`notify-batch-${i / ALERT_EMAIL_BATCH}`, async () => {
                let sent = 0;
                for (const { alert, contact } of batch) {
                    const leased = await leaseAlertForNotification(alert.id);
                    if (!leased) continue; // someone else has it, or already delivered

                    try {
                        await sendPriceAlertEmail({
                            email: contact!.email,
                            symbol: alert.symbol,
                            company: alert.company,
                            condition: alert.condition,
                            threshold: alert.threshold,
                            price: alert.price,
                            changePercent: alert.changePercent,
                            volume: alert.volume,
                            averageVolume: alert.averageVolume,
                        });
                        await markAlertNotified(alert.id); // only now is it "done"
                        sent += 1;
                    } catch (e) {
                        // Lease expires in 2 min; next tick retries automatically.
                        console.error(`alert ${alert.id} leased but send failed`, e);
                    }
                }
                return { sent };
            });
            notified += result.sent;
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
    { id: 'daily-news-summary' },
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
 * The step budget is the constraint that shapes the rest. Two existing crons
 * run every 3 minutes, which is ~29,000 runs a month against a Hobby tier that
 * allows on the order of 100,000, so this deliberately runs ~22 times a month
 * and batches symbols rather than fanning out one step per symbol.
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

        const symbols = [...SYMBOL_UNIVERSE];
        let refreshed = 0;
        const failures: string[] = [];

        for (let i = 0; i < symbols.length; i += WARM_CHUNK_SIZE) {
            const chunk = symbols.slice(i, i + WARM_CHUNK_SIZE);
            const outcomes = await step.run(`warm-${i / WARM_CHUNK_SIZE}`, () => refreshBatch(chunk));

            for (const outcome of outcomes) {
                if (outcome.ok) refreshed += 1;
                else failures.push(`${outcome.symbol}: ${outcome.error ?? 'unknown'}`);
            }
        }

        // Returned rather than only logged so the count is visible in Inngest's
        // run history: a job that quietly refreshes nothing looks identical to
        // one that works, until the read side starts rejecting everything as
        // stale three days later.
        return { symbols: symbols.length, refreshed, failed: failures.length, failures: failures.slice(0, 20) };
    }
);
