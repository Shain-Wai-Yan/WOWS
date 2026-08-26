import { randomUUID } from 'node:crypto';
import { PaperWorkModel } from '../../../database/models/paperWork.model.ts';
import { PaperAccountModel } from '../../../database/models/paperTrading.model.ts';
import {
    sweepAccounts,
    recalcAndSchedule,
    loadTickStateForUsers,
    pruneIntradayEquityPoints,
} from '../../../lib/paper-trading/order-engine.ts';
import { getPricesForSymbols } from '../../../lib/paper-trading/pricing.ts';
import { runAlertGate } from './alert-gate.ts';
import { updateLeaderboardScore } from '../../../lib/redis/leaderboard.ts';

const WORKER_ID = randomUUID();
const BATCH_SIZE = 25;
const LOOP_DELAY_MS = 3_000;
/** Run the alert gate every Nth loop tick (≈ every 15 s at 3 s/tick). */
const ALERT_GATE_EVERY_N = 5;
/** Prune intraday equity points every Nth loop tick (≈ every 30 s at 3 s/tick). */
const PRUNE_EVERY_N = 10;

let loopTick = 0;
const CLAIM_TIMEOUT_MS = 2 * 60 * 1000;

let workerLoopStarted = false;

export function startWorkerLoop() {
    if (workerLoopStarted) return;
    workerLoopStarted = true;
    setTimeout(loop, 1000);
}

async function loop() {
    loopTick += 1;
    try {
        await recoverStuckJobs();
        await processBatch();

        // Deterministic cadence: alert gate every ALERT_GATE_EVERY_N ticks (≈ 15 s)
        if (loopTick % ALERT_GATE_EVERY_N === 0) {
            await runAlertGate();
        }

        // Prune equity points every PRUNE_EVERY_N ticks (≈ 30 s)
        if (loopTick % PRUNE_EVERY_N === 0) {
            await pruneIntradayEquityPoints().catch(e => console.error('[worker-loop] Prune failed', e));
        }
    } catch (e) {
        console.error('[worker-loop] iteration failed', e);
    } finally {
        setTimeout(loop, LOOP_DELAY_MS);
    }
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
    const idsToClaim = (toClaim as any[]).map(d => d._id);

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
    
    return (claimedDocs as any[]).map(d => d.userId);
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

export async function completeWork(workerId: string, results: any[]) {
    for (const res of results) {
        const userId = res.userId;
        
        // Mark DONE and release claim
        await PaperWorkModel.updateOne(
            { userId, claimedBy: workerId },
            { $set: { status: 'done', claimedAt: null, claimedBy: null, updatedAt: new Date() } }
        );

        // Check if new work arrived during sweep
        const doc = await PaperWorkModel.findOne({ userId }).select('pendingWork').lean();
        
        if ((doc as any)?.pendingWork) {
            // Re-queue immediately
            await PaperWorkModel.updateOne(
                { userId },
                { $set: { status: 'ready', nextCheckAt: new Date(), pendingWork: false, updatedAt: new Date() } }
            );
            await PaperAccountModel.updateOne({ userId }, { $set: { needsWork: true } });
        } else {
            if (res.error) {
                // If it failed, use exponential backoff from attempts
                const work = await PaperWorkModel.findOne({ userId }).select('attempts').lean();
                const attempts = (work as any)?.attempts || 0;
                const backoffMs = Math.min(5000 * Math.pow(2, attempts), 5 * 60000);
                
                await PaperWorkModel.updateOne(
                    { userId },
                    { 
                        $set: { 
                            status: 'ready', 
                            nextCheckAt: new Date(Date.now() + backoffMs),
                            pendingWork: false,
                            updatedAt: new Date()
                        },
                        $inc: { attempts: 1 }
                    },
                );
            } else {
                // Normal path — schedule next check and refresh leaderboard score.
                await recalcAndSchedule(userId, res.positions, res.hasOrders, res.marginRisk);
                // Fire-and-forget — a Redis hiccup must never fail the sweep path.
                updateLeaderboardScore(userId, res.totalReturnPercent).catch(() => {});
            }
        }
    }
}

async function processBatch() {
    const claimedUserIds = await claimWork(WORKER_ID, BATCH_SIZE);
    if (claimedUserIds.length === 0) return;
    const results = await processAccountWork(claimedUserIds);
    await completeWork(WORKER_ID, results);
}

export async function recoverStuckJobs(timeoutMs: number = CLAIM_TIMEOUT_MS) {
    const stuck = await PaperWorkModel.find({
        status: 'claimed',
        claimedAt: { $lt: new Date(Date.now() - timeoutMs) },
    }).lean();

    for (const job of stuck as any[]) {
        const backoffMs = Math.min(5_000 * Math.pow(2, job.attempts ?? 0), 5 * 60_000);
        await PaperWorkModel.updateOne(
            { _id: job._id },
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
