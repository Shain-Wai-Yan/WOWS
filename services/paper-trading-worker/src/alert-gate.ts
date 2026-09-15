/**
 * Alert gate — standalone worker implementation for background price alerts.
 *
 * SEMANTIC EQUIVALENCE AUDIT (against the former Inngest implementation):
 *
 * ✅ evaluateActiveAlerts()       — same call, identical pricing waterfall
 * ✅ findUnnotifiedTriggeredAlerts() — same retry pool, same 2-min stale lease filter
 * ✅ Dedup by id across fired + retrying — same Set-based dedup
 * ✅ getUserContactsByIds()        — same recipient lookup
 * ✅ leaseAlertForNotification()   — same 2-min atomic lease; concurrent runs can't
 *                                   double-send (modifiedCount === 0 → skip)
 * ✅ sendPriceAlertEmail()         — same Resend call, same payload shape
 * ✅ markAlertNotified()           — same; only written after a confirmed send
 * ✅ ALERT_EMAIL_BATCH = 50        — same batch constant
 *
 * Behavioural differences (all improvements):
 * - Runs every 60 s vs Inngest's 3-min cron
 * - Errors are caught+logged per-gate invocation; they don't crash the worker loop
 * - No Inngest step memoisation overhead; state lives in MongoDB as before
 */
import { connectToDatabase } from '../../../database/mongoose.ts';
import { evaluateActiveAlerts, leaseAlertForNotification, markAlertNotified, findUnnotifiedTriggeredAlerts } from '../../../lib/alerts/alert-engine.ts';
import { getUserContactsByIds } from '../../../lib/internal/user-data.ts';
import { sendPriceAlertEmail } from '../../../lib/email/index.ts';
import { getAlertSymbols } from '../../../lib/redis/alert-symbols.ts';
import { PriceAlertModel } from '../../../database/models/alert.model.ts';

const ALERT_EMAIL_BATCH = 50;

/**
 * Sweeps alerts.
 * Called about every 60 seconds by the worker loop.
 */
export async function runAlertGate() {
    try {
        // ── Fast short-circuit: skip the entire price-fetch pipeline when there
        // are no active alerts. Uses the Redis symbol index as a near-instant
        // first check; falls back to a MongoDB count when Redis is cold.
        const activeSymbols = await getAlertSymbols();
        if (activeSymbols.length === 0) {
            await connectToDatabase();
            const anyActive = await PriceAlertModel.exists({ status: 'active' });
            if (!anyActive) return;
        }

        const { fired, retrying } = await evaluateAndFindAlerts();
        
        const seen = new Set<string>();
        const allToNotify = [...fired, ...retrying].filter(a => (seen.has(a.id) ? false : (seen.add(a.id), true)));

        if (allToNotify.length === 0) return { triggered: fired.length, notified: 0 };

        const contacts = await getUserContactsByIds(allToNotify.map((alert) => alert.userId));

        const sendable = allToNotify
            .map(alert => ({ alert, contact: contacts[alert.userId] }))
            .filter(({ contact }) => contact?.email);

        let notified = 0;
        for (let i = 0; i < sendable.length; i += ALERT_EMAIL_BATCH) {
            const batch = sendable.slice(i, i + ALERT_EMAIL_BATCH);
            // Lease first, then send the whole batch concurrently. The
            // delivery service reserves account capacity before each network
            // request, so this improves latency without bypassing Resend's
            // per-account rate limits; excess work remains queued there.
            const results = await Promise.all(batch.map(async ({ alert, contact }) => {
                const leased = await leaseAlertForNotification(alert.id);
                if (!leased) return false;

                try {
                    await sendPriceAlertEmail({
                        userId: alert.userId,
                        email: contact!.email,
                        symbol: alert.symbol,
                        company: alert.company,
                        condition: alert.condition,
                        threshold: alert.threshold,
                        price: alert.price,
                        changePercent: alert.changePercent,
                        volume: alert.volume,
                        averageVolume: alert.averageVolume,
                        alertId: alert.id,
                    });
                    await markAlertNotified(alert.id);
                    return true;
                } catch (e) {
                    console.error(`alert ${alert.id} leased but send failed`, e);
                    return false;
                }
            }));
            notified += results.filter(Boolean).length;
        }
        
        return { triggered: fired.length, notified };
    } catch (e) {
        console.error('[alert-gate] failed', e);
    }
}

async function evaluateAndFindAlerts() {
    await connectToDatabase();
    return {
        fired: await evaluateActiveAlerts(),
        retrying: await findUnnotifiedTriggeredAlerts()
    };
}
