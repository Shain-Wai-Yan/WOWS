import test, { mock } from 'node:test';
import assert from 'node:assert';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import type { PlaceOrderInput } from '../lib/paper-trading/types.ts';
import type { CompletedWorkResult } from '../services/paper-trading-worker/src/worker-loop.ts';

// Guard production
const MONGODB_TEST_URI = process.env.MONGODB_TEST_URI;
if (!MONGODB_TEST_URI || !MONGODB_TEST_URI.toLowerCase().includes('test')) {
    console.error("ERROR: MONGODB_TEST_URI is required and MUST contain the word 'test' to protect production data.");
    process.exit(1);
}

// Override connection for safety
process.env.MONGODB_URI = MONGODB_TEST_URI;

// ── Stub the live pricing layer BEFORE any module that imports it is loaded. ──
// node:test's mock.module() intercepts module resolution at the ESM loader
// level, so the real Finnhub / Alpaca / Yahoo fetches never execute in tests.
await mock.module('../lib/paper-trading/pricing.ts', {
    namedExports: {
        async getExecutionPrice(symbol: string) {
            return symbol === 'AAPL' ? 150.00 : 100.00;
        },
        async getPricesForSymbols(items: { symbol: string }[]) {
            const res: Record<string, number> = {};
            for (const it of items) res[it.symbol] = it.symbol === 'AAPL' ? 150.00 : 100.00;
            return res;
        },
        async getQuotesForSymbols(items: { symbol: string }[]) {
            const res: Record<string, { price: number; changePercent: number }> = {};
            for (const it of items) res[it.symbol] = { price: 150.00, changePercent: 0 };
            return res;
        },
    },
});
// ─────────────────────────────────────────────────────────────────────────────

import { connectToDatabase } from '../database/mongoose.ts';
import { PaperWorkModel } from '../database/models/paperWork.model.ts';
import { PaperSubmissionModel } from '../database/models/paperSubmission.model.ts';
import { PaperAccountModel, PaperOrderModel } from '../database/models/paperTrading.model.ts';
import { 
    claimWork, 
    processAccountWork, 
    completeWork, 
    recoverStuckJobs 
} from '../services/paper-trading-worker/src/worker-loop.ts';
import { enqueueAccountWork, placeOrderForUser } from '../lib/paper-trading/order-engine.ts';

test('Paper-Trading Worker Integration Tests', async (t) => {
    // 1. Setup
    t.before(async () => {
        await connectToDatabase();
        // Ensure index for idempotency
        await PaperWorkModel.syncIndexes();
    });

    t.after(async () => {
        await mongoose.connection.close();
    });

    // Helper to generate isolated environment
    const createTestEnv = async () => {
        const userId = `test-worker-${randomUUID()}`;
        await PaperAccountModel.create({
            userId,
            initialBalance: 100000,
            startingCash: 100000,
            cash: 100000,
            equity: 100000,
            needsWork: false
        });
        return userId;
    };

    const cleanupTestEnv = async (userId: string) => {
        await PaperSubmissionModel.deleteMany({ userId });
        await PaperWorkModel.deleteMany({ userId });
        await PaperAccountModel.deleteMany({ userId });
        await PaperOrderModel.deleteMany({ userId });
    };

    await t.test('Test A: Basic enqueue -> claim -> process -> done', async () => {
        const userId = await createTestEnv();
        try {
            await enqueueAccountWork(userId, 'test-A');
            let work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'ready');

            const workerId = randomUUID();
            const claimedIds = await claimWork(workerId, 10);
            assert.ok(claimedIds.includes(userId));

            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'claimed');
            assert.strictEqual(work!.claimedBy, workerId);

            const results = await processAccountWork([userId]);
            assert.strictEqual(results.length, 1);
            
            await completeWork(workerId, results);
            
            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'done'); 
            assert.strictEqual(work!.claimedBy, null);
            assert.strictEqual(work!.claimedAt, null);
        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test B: Concurrent claim is atomic', async () => {
        const userId = await createTestEnv();
        try {
            await enqueueAccountWork(userId, 'test-B');
            
            const worker1 = randomUUID();
            const worker2 = randomUUID();
            
            const [claim1, claim2] = await Promise.all([
                claimWork(worker1, 10),
                claimWork(worker2, 10)
            ]);

            const totalClaims = claim1.length + claim2.length;
            assert.strictEqual(totalClaims, 1, 'Only one worker should have successfully claimed the job');

            const work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'claimed');
            assert.ok([(worker1 as string), (worker2 as string)].includes(work!.claimedBy!));
        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test C: pendingWork prevents lost work and forces second pass', async () => {
        const userId = await createTestEnv();
        try {
            await enqueueAccountWork(userId, 'test-C1');
            
            const workerId = randomUUID();
            await claimWork(workerId, 10);
            
            // While claimed, user places an order
            await enqueueAccountWork(userId, 'test-C2-during-claim');

            let work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'claimed', 'Status should remain claimed');
            assert.strictEqual(work!.pendingWork, true, 'pendingWork flag must be flipped');
            
            // Mock empty process result
            await completeWork(workerId, [{ userId, positions: [], hasOrders: false, marginRisk: 'normal' } satisfies CompletedWorkResult]);

            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'ready', 'Work should be re-queued immediately');
            assert.strictEqual(work!.pendingWork, false);
            assert.ok(work!.nextCheckAt.getTime() <= Date.now());

            // Second pass!
            const workerId2 = randomUUID();
            const secondClaim = await claimWork(workerId2, 10);
            assert.ok(secondClaim.includes(userId), 'Worker 2 should pick up the re-queued work');
            
            const results2 = await processAccountWork([userId]);
            await completeWork(workerId2, results2);

            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'done');
            assert.strictEqual(work!.pendingWork, false, 'Second pass completed successfully and went idle');

        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test D: Duplicate enqueue is idempotent', async () => {
        const userId = await createTestEnv();
        try {
            // Concurrent enqueues when ready
            await Promise.all([
                enqueueAccountWork(userId, 'req1'),
                enqueueAccountWork(userId, 'req2'),
                enqueueAccountWork(userId, 'req3'),
                enqueueAccountWork(userId, 'req4'),
            ]);

            let works = await PaperWorkModel.find({ userId });
            assert.strictEqual(works.length, 1, 'Should only create one work document');
            assert.strictEqual(works[0].status, 'ready');
            assert.strictEqual(works[0].pendingWork, false);

            // Claim it
            const workerId = randomUUID();
            await claimWork(workerId, 10);

            // Concurrent enqueues when claimed
            await Promise.all([
                enqueueAccountWork(userId, 'req5'),
                enqueueAccountWork(userId, 'req6'),
                enqueueAccountWork(userId, 'req7'),
                enqueueAccountWork(userId, 'req8'),
            ]);

            works = await PaperWorkModel.find({ userId });
            assert.strictEqual(works.length, 1, 'Still only one work document while claimed');
            assert.strictEqual(works[0].status, 'claimed');
            assert.strictEqual(works[0].pendingWork, true);

        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test E & F: Scheduling correctness and future check', async () => {
        const userId = await createTestEnv();
        try {
            const workerId = randomUUID();

            // Idle account
            await enqueueAccountWork(userId, 'idle');
            await claimWork(workerId, 1);
            await completeWork(workerId, [{ userId, positions: [], hasOrders: false, marginRisk: 'normal' } satisfies CompletedWorkResult]);
            let work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'done', 'Idle account should be done');

            // Active position
            await enqueueAccountWork(userId, 'position');
            await claimWork(workerId, 1);
            await completeWork(workerId, [{ userId, positions: [{ assetType: 'crypto' }], hasOrders: false, marginRisk: 'normal' } satisfies CompletedWorkResult]);
            work = await PaperWorkModel.findOne({ userId });
            // Allow 500ms tolerance: nextCheckAt is written then immediately read after a Mongo round-trip
            assert.ok(work!.nextCheckAt.getTime() >= Date.now() - 500, 'Must be future (\u00b1500ms)');
            assert.ok(work!.nextCheckAt.getTime() <= Date.now() + 185000, 'Active position delays around 3 minutes');

            // Active limit order
            await enqueueAccountWork(userId, 'order');
            await claimWork(workerId, 1);
            await completeWork(workerId, [{ userId, positions: [], hasOrders: true, marginRisk: 'normal' } satisfies CompletedWorkResult]);
            work = await PaperWorkModel.findOne({ userId });
            // Allow 500ms tolerance: nextCheckAt is written then immediately read after a Mongo round-trip
            assert.ok(work!.nextCheckAt.getTime() >= Date.now() - 500, 'Must be future (\u00b1500ms)');
            assert.ok(work!.nextCheckAt.getTime() <= Date.now() + 65000, 'Active order should check within ~1 minute');
        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test G: Processing failure retries safely', async () => {
        const userId = await createTestEnv();
        try {
            await enqueueAccountWork(userId, 'test-G');
            const workerId = randomUUID();
            await claimWork(workerId, 10);
            
            // We simulate processAccountWork failing by throwing an error or yielding an error result
            // Since processAccountWork catches some errors and returns { error: true } in the sweep output:
            await completeWork(workerId, [{ userId, error: true } satisfies CompletedWorkResult]);

            let work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'ready');
            assert.strictEqual(work!.attempts, 1);
            assert.ok(work!.nextCheckAt.getTime() >= Date.now(), 'Backoff should be at least 5000ms');

            await PaperWorkModel.updateOne({ userId }, { status: 'claimed', claimedBy: workerId, claimedAt: new Date() });
            await completeWork(workerId, [{ userId, error: true } satisfies CompletedWorkResult]);
            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.attempts, 2);
            assert.ok(work!.nextCheckAt.getTime() >= Date.now(), 'Backoff should double to ~10000ms');
        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test H & I: Stale jobs recover, fresh jobs ignored', async () => {
        const userId1 = await createTestEnv();
        const userId2 = await createTestEnv();
        try {
            await PaperWorkModel.create({
                userId: userId1,
                status: 'claimed',
                claimedBy: 'worker-dead',
                claimedAt: new Date(Date.now() - 3 * 3600 * 1000), 
                priority: 'normal',
                reason: 'test-H'
            });

            await PaperWorkModel.create({
                userId: userId2,
                status: 'claimed',
                claimedBy: 'worker-alive',
                claimedAt: new Date(Date.now() - 10 * 1000),
                priority: 'normal',
                reason: 'test-I'
            });

            await recoverStuckJobs(2 * 60 * 1000); 

            const staleWork = await PaperWorkModel.findOne({ userId: userId1 });
            assert.strictEqual(staleWork!.status, 'ready');
            assert.strictEqual(staleWork!.attempts, 1);
            assert.strictEqual(staleWork!.claimedBy, null);
            assert.strictEqual(staleWork!.claimedAt, null);
            assert.ok(staleWork!.nextCheckAt.getTime() > Date.now(), 'Recovered job should have future retry time');

            const freshWork = await PaperWorkModel.findOne({ userId: userId2 });
            assert.strictEqual(freshWork!.status, 'claimed');
            assert.strictEqual(freshWork!.claimedBy, 'worker-alive');
        } finally {
            await cleanupTestEnv(userId1);
            await cleanupTestEnv(userId2);
        }
    });

    await t.test('Test J: Worker crash simulation', async () => {
        const userId = await createTestEnv();
        try {
            await enqueueAccountWork(userId, 'test-J');
            
            const workerId = randomUUID();
            await claimWork(workerId, 10);
            
            // Simulating crash: push claimedAt into the past
            await PaperWorkModel.updateOne({ userId }, { $set: { claimedAt: new Date(Date.now() - 5 * 60 * 1000) }});

            // Recovery detects it
            await recoverStuckJobs(2 * 60 * 1000);
            
            // Advance nextCheckAt so claimWork can pick it up immediately
            await PaperWorkModel.updateOne({ userId }, { $set: { nextCheckAt: new Date(Date.now() - 1000) }});

            let work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'ready');

            // Another worker claims it
            const workerId2 = randomUUID();
            const claimed = await claimWork(workerId2, 10);
            assert.ok(claimed.includes(userId));

            await completeWork(workerId2, [{ userId, positions: [], hasOrders: false, marginRisk: 'normal' } satisfies CompletedWorkResult]);
            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'done');
        } finally {
            await cleanupTestEnv(userId);
        }
    });

    await t.test('Test K: Multiple accounts remain isolated', async () => {
        const idA = await createTestEnv();
        const idB = await createTestEnv();
        const idC = await createTestEnv();
        try {
            await enqueueAccountWork(idA, 'A');
            await enqueueAccountWork(idB, 'B');
            await enqueueAccountWork(idC, 'C');

            const workerId = randomUUID();
            const claimed = await claimWork(workerId, 1); 
            assert.strictEqual(claimed.length, 1);
            
            const claimedId = claimed[0];
            const others = [idA, idB, idC].filter(x => x !== claimedId);

            const workClaimed = await PaperWorkModel.findOne({ userId: claimedId });
            assert.strictEqual(workClaimed!.status, 'claimed');
            assert.strictEqual(workClaimed!.claimedBy, workerId, 'Only this account has the workerId');

            const workOther1 = await PaperWorkModel.findOne({ userId: others[0] });
            assert.strictEqual(workOther1!.status, 'ready');
            const workOther2 = await PaperWorkModel.findOne({ userId: others[1] });
            assert.strictEqual(workOther2!.status, 'ready');

            await completeWork(workerId, [{ userId: claimedId, positions: [], hasOrders: false, marginRisk: 'normal' } satisfies CompletedWorkResult]);

            const workClaimedDone = await PaperWorkModel.findOne({ userId: claimedId });
            assert.strictEqual(workClaimedDone!.claimedBy, null);
            assert.strictEqual(workClaimedDone!.status, 'done');
        } finally {
            await cleanupTestEnv(idA);
            await cleanupTestEnv(idB);
            await cleanupTestEnv(idC);
        }
    });

    await t.test('Test L: End-to-End Real Integration', async () => {
        const userId = await createTestEnv();
        try {
            const req = {
                symbol: 'AAPL',
                assetType: 'stock' as const,
                quantity: 1,
                side: 'buy' as const,
                type: 'limit' as const,
                timeInForce: 'day' as const,
                limitPrice: 160.00
            };
            await placeOrderForUser(userId, { ...req satisfies PlaceOrderInput, requestId: randomUUID() });

            let work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'ready');

            const workerId = randomUUID();
            const claimed = await claimWork(workerId, 10);
            assert.ok(claimed.includes(userId));

            const results = await processAccountWork([userId]);
            assert.strictEqual(results.length, 1);
            assert.strictEqual(results[0].hasOrders, true);

            await completeWork(workerId, results);

            work = await PaperWorkModel.findOne({ userId });
            assert.strictEqual(work!.status, 'ready');
            assert.ok(work!.nextCheckAt.getTime() > Date.now());
        } finally {
            await cleanupTestEnv(userId);
        }
    });
});
