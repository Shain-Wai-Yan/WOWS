import { randomUUID } from 'node:crypto';
import { PaperWorkModel } from '../../../database/models/paperWork.model.ts';

import {
    sweepAccounts,
    recalcAndSchedule,
    loadTickStateForUsers,
    pruneIntradayEquityPoints,
} from '../../../lib/paper-trading/order-engine.ts';
import { getPricesForSymbols } from '../../../lib/paper-trading/pricing.ts';
import { runAlertGate } from './alert-gate.ts';
import { updateLeaderboardScore } from '../../../lib/redis/leaderboard.ts';
import type { MarginRisk } from '../../../lib/paper-trading/work-schedule.ts';
import { withWritePermit } from '../../../database/backup-gate.ts';
import { emailQueueLoop } from './email-queue-loop.ts';

const WORKER_ID = randomUUID();
const BATCH_SIZE = 25;
const LOOP_DELAY_MS = 3_000;
/** Price alerts have their own timer so paper-trading work cannot starve them. */
// Alerts still run much faster than the old three-minute cron, while giving
// Yahoo/Alpaca-backed free tiers enough time for their short-lived caches to be
// reused instead of issuing a fresh quote sweep every minute.
const ALERT_GATE_DELAY_MS = 60_000;
/** Prune intraday equity points every Nth loop tick (≈ every 30 s at 3 s/tick). */
const PRUNE_EVERY_N = 10;
/**
 * Stuck-job recovery every Nth tick (≈ every 60 s at 3 s/tick).
 *
 * Stuck jobs only become relevant after CLAIM_TIMEOUT_MS (2 min), so running
 * the scan every 3 s was 40× more frequent than needed — ~172k pointless
 * indexed reads per day on the PaperWork collection.
 */
const RECOVER_EVERY_N = 20;

let loopTick = 0;
const CLAIM_TIMEOUT_MS = 2 * 60 * 1000;

let workerLoopStarted = false;
let alertGateRunning = false;
let lastLoopStartedAt: Date | null = null;
let lastLoopCompletedAt: Date | null = null;
let lastLoopErrorAt: Date | null = null;
let lastLoopError: string | null = null;
let totalLoopRuns = 0;
let totalLoopErrors = 0;
let totalAccountsProcessed = 0;
let lastLoopDurationSeconds = 0;
let totalLoopDurationSeconds = 0;
let totalLoopDurationCount = 0;
const loopDurationBuckets = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30].map((le) => ({ le, count: 0 }));
let totalAlertRuns = 0;
let totalAlertErrors = 0;

export interface WorkerLoopHealth {
    started: boolean;
    tick: number;
    lastLoopStartedAt: string | null;
    lastLoopCompletedAt: string | null;
    lastLoopErrorAt: string | null;
    lastLoopError: string | null;
    healthy: boolean;
}

export function getWorkerLoopHealth(): WorkerLoopHealth {
    const healthy = lastLoopCompletedAt !== null && Date.now() - lastLoopCompletedAt.getTime() < LOOP_DELAY_MS * 5;
    return {
        started: workerLoopStarted,
        tick: loopTick,
        lastLoopStartedAt: lastLoopStartedAt?.toISOString() ?? null,
        lastLoopCompletedAt: lastLoopCompletedAt?.toISOString() ?? null,
        lastLoopErrorAt: lastLoopErrorAt?.toISOString() ?? null,
        lastLoopError,
        healthy,
    };
}

export function getWorkerLoopMetrics() {
    return {
        totalLoopRuns,
        totalLoopErrors,
        totalAccountsProcessed,
        lastLoopDurationSeconds,
        totalLoopDurationSeconds,
        totalLoopDurationCount,
        loopDurationBuckets: loopDurationBuckets.map((bucket) => ({ ...bucket })),
        totalAlertRuns,
        totalAlertErrors,
        emailQueue: emailQueueLoop.getMetrics(),
    };
}

export interface CompletedWorkResult {
    userId: string;
    positions?: { assetType: string; symbol?: string }[];
    hasOrders?: boolean;
    marginRisk?: MarginRisk;
    totalReturnPercent?: number;
    error?: boolean;
}

export function startWorkerLoop() {
    if (workerLoopStarted) return;
    workerLoopStarted = true;
    setTimeout(loop, 1000);
    // Keep alert evaluation independent from the paper-trading batch. A busy
    // or slow batch must not delay notifications indefinitely.
    setTimeout(alertLoop, ALERT_GATE_DELAY_MS);
    emailQueueLoop.start();
}

async function loop() {
    loopTick += 1;
    lastLoopStartedAt = new Date();
    const startedAt = performance.now();
    try {
        const processed = await withWritePermit('paper-worker.batch', processBatch);
        totalAccountsProcessed += processed;

        // Stuck-job recovery every RECOVER_EVERY_N ticks (≈ 60 s).
        // Stuck jobs are only relevant after the 2-min claim timeout, so
        // running this every 3 s was 40× more often than useful.
        if (loopTick % RECOVER_EVERY_N === 0) {
            await withWritePermit('paper-worker.recover-stuck', () => recoverStuckJobs());
        }

        // Prune equity points every PRUNE_EVERY_N ticks (≈ 30 s)
        if (loopTick % PRUNE_EVERY_N === 0) {
            await withWritePermit('paper-worker.prune-equity', () => pruneIntradayEquityPoints()).catch(e => console.error('[worker-loop] Prune failed', e));
        }
        lastLoopCompletedAt = new Date();
        lastLoopError = null;
        totalLoopRuns += 1;
    } catch (e) {
        totalLoopErrors += 1;
        lastLoopErrorAt = new Date();
        lastLoopError = e instanceof Error ? e.message : String(e);
        console.error('[worker-loop] iteration failed', e);
    } finally {
        lastLoopDurationSeconds = (performance.now() - startedAt) / 1_000;
        totalLoopDurationSeconds += lastLoopDurationSeconds;
        totalLoopDurationCount += 1;
        for (const bucket of loopDurationBuckets) {
            if (lastLoopDurationSeconds <= bucket.le) bucket.count += 1;
        }
        setTimeout(loop, LOOP_DELAY_MS);
    }
}

async function alertLoop() {
    // Do not overlap alert sweeps if an upstream quote request takes longer
    // than the interval. Database leases still protect individual sends; this
    // guard avoids duplicating expensive quote work.
    if (!alertGateRunning) {
        alertGateRunning = true;
        try {
            await withWritePermit('paper-worker.alert-gate', runAlertGate);
            totalAlertRuns += 1;
        } catch (e) {
            totalAlertErrors += 1;
            console.error('[alert-loop] iteration failed', e);
        } finally {
            alertGateRunning = false;
        }
    }
    setTimeout(alertLoop, ALERT_GATE_DELAY_MS);
}

export async function claimWork(workerId: string, limit: number): Promise<string[]> {
    const now = new Date();
    const toClaim = await PaperWorkModel.find({
        status: 'ready',
        nextCheckAt: { $lte: now }
    })
    .sort({ priority: -1, nextCheckAt: 1 })
    .limit(limit)
    .select('_id userId')
    .lean();

    if (toClaim.length === 0) return [];
    const idsToClaim = toClaim.map(d => d._id);

    // Atomic claim
    const claimResult = await PaperWorkModel.updateMany(
        { _id: { $in: idsToClaim }, status: 'ready' },
        {
            $set: {
                status: 'claimed',
                claimedAt: new Date(),
                claimedBy: workerId,
                updatedAt: new Date()
            }
        }
    );

    if (claimResult.modifiedCount === 0) return []; 

    // Return the ones we actually claimed
    const claimedDocs = await PaperWorkModel.find({
        _id: { $in: idsToClaim },
        claimedBy: workerId,
        status: 'claimed'
    }).select('userId').lean();
    
    return claimedDocs.map(d => d.userId);
}

export async function processAccountWork(userIds: string[]) {
    if (userIds.length === 0) return [];

    let prices = {};
    const { symbols } = await loadTickStateForUsers(userIds);
    if (symbols.length > 0) {
        prices = await getPricesForSymbols(symbols);
    }

    const resultsResponse = await sweepAccounts(userIds, prices, { dryRun: false });
    return resultsResponse.results;
}

export async function completeWork(workerId: string, results: CompletedWorkResult[]) {
    for (const res of results) {
        const userId = res.userId;

        // Mark DONE and read pendingWork in a single atomic round trip.
        // Previously this was updateOne + findOne (2 RTTs); findOneAndUpdate
        // collapses them into one and returns the post-update document so we
        // can branch on pendingWork without a second query.
        const doc = await PaperWorkModel.findOneAndUpdate(
            { userId, claimedBy: workerId },
            { $set: { status: 'done', claimedAt: null, claimedBy: null, updatedAt: new Date() } },
            { returnDocument: 'after', select: 'pendingWork attempts' },
        ).lean();

        if (!doc) continue; // claim already released (e.g. recovered as stuck)

        if (doc.pendingWork) {
            // New work arrived mid-sweep — re-queue immediately.
            await PaperWorkModel.updateOne(
                { userId },
                { $set: { status: 'ready', nextCheckAt: new Date(), pendingWork: false, updatedAt: new Date() } },
            );
        } else if (res.error) {
            // Sweep failed — exponential backoff using attempts already in doc.
            const attempts = doc.attempts ?? 0;
            const backoffMs = Math.min(5000 * Math.pow(2, attempts), 5 * 60000);
            await PaperWorkModel.updateOne(
                { userId },
                {
                    $set: {
                        status: 'ready',
                        nextCheckAt: new Date(Date.now() + backoffMs),
                        pendingWork: false,
                        updatedAt: new Date(),
                    },
                    $inc: { attempts: 1 },
                },
            );
        } else {
            // Normal path — schedule next check and refresh leaderboard score.
            await recalcAndSchedule(
                userId,
                res.positions ?? [],
                res.hasOrders ?? false,
                res.marginRisk ?? 'normal',
            );
            // Fire-and-forget — a Redis hiccup must never fail the sweep path.
            updateLeaderboardScore(userId, res.totalReturnPercent ?? 0).catch(() => {});
        }
    }
}

async function processBatch() {
    const claimedUserIds = await claimWork(WORKER_ID, BATCH_SIZE);
    if (claimedUserIds.length === 0) return 0;
    const results = await processAccountWork(claimedUserIds);
    await completeWork(WORKER_ID, results);
    return claimedUserIds.length;
}

export async function recoverStuckJobs(timeoutMs: number = CLAIM_TIMEOUT_MS) {
    const stuck = await PaperWorkModel.find({
        status: 'claimed',
        claimedAt: { $lt: new Date(Date.now() - timeoutMs) },
    }).lean();

    for (const job of stuck) {
        const backoffMs = Math.min(5_000 * Math.pow(2, job.attempts ?? 0), 5 * 60_000);
        await PaperWorkModel.updateOne(
            {
                _id: job._id,
                status: 'claimed',
                claimedBy: job.claimedBy,
                claimedAt: job.claimedAt,
            },
            {
                $set: {
                    status: 'ready',
                    nextCheckAt: new Date(Date.now() + backoffMs),
                    claimedAt: null,
                    claimedBy: null,
                    updatedAt: new Date(),
                },
                $inc: { attempts: 1 }
            },
        );
    }
}
