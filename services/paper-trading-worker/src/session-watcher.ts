import { getMarketStatus } from '../../../lib/exchange-metadata.ts';
import { PaperWorkModel } from '../../../database/models/paperWork.model.ts';
import { PaperPositionModel, PaperAccountModel } from '../../../database/models/paperTrading.model.ts';

const SESSION_POLL_MS = 5 * 60 * 1000;  // check every 5 minutes
let wasMarketOpen = false;
let sessionWatcherStarted = false;

export async function startSessionWatcher() {
    if (sessionWatcherStarted) return;
    sessionWatcherStarted = true;

    const open = getMarketStatus('NYSE')?.isOpen ?? false;
    wasMarketOpen = open;

    // Edge case: worker was offline overnight and restarts while market is open.
    // Without this, wasMarketOpen starts true, no transition is ever detected,
    // and accounts that went DONE at Friday close never wake up.
    if (open) {
        console.log('[session-watcher] market already open on startup — waking accounts');
        await wakeStockPositionAccounts();
    }

    setInterval(checkSession, SESSION_POLL_MS);
}

async function checkSession() {
    const isOpen = getMarketStatus('NYSE')?.isOpen ?? false;

    if (isOpen && !wasMarketOpen) {
        // Market just opened — wake stock-position accounts that went idle
        console.log('[session-watcher] NYSE opened — waking stock-position accounts');
        await wakeStockPositionAccounts();
    }

    wasMarketOpen = isOpen;
}

async function wakeStockPositionAccounts() {
    // Find users who have stock positions but are currently DONE (went idle at close)
    const stockUserIds = await PaperPositionModel.distinct('userId', {
        assetType: { $ne: 'crypto' },  // stocks and ETFs only — crypto trades 24/7
    });

    if (stockUserIds.length === 0) return;

    // Only wake accounts that are currently idle (done), not ones already queued
    const result = await PaperWorkModel.updateMany(
        { userId: { $in: stockUserIds }, status: 'done' },
        {
            $set: {
                status: 'ready',
                reason: 'market_open',
                nextCheckAt: new Date(),
                updatedAt: new Date(),
            },
        },
    );

    if (result.modifiedCount > 0) {
        // Also set needsWork flag so any other readers know (diagnostic only)
        await PaperAccountModel.updateMany(
            { userId: { $in: stockUserIds } },
            { $set: { needsWork: true } },
        );
        console.log(`[session-watcher] woke ${result.modifiedCount} stock-position accounts`);
    }
}
