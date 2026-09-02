import { exchangeForSymbol, exchangeSessions, getMarketStatus } from '../../../lib/exchange-metadata.ts';
import { PaperWorkModel } from '../../../database/models/paperWork.model.ts';
import { PaperPositionModel, PaperAccountModel } from '../../../database/models/paperTrading.model.ts';
import { withWritePermit } from '../../../database/backup-gate.ts';

const SESSION_POLL_MS = 5 * 60 * 1000;  // check every 5 minutes
let openStockExchanges = new Set<string>();
let sessionWatcherStarted = false;

function currentOpenStockExchanges(): Set<string> {
    return new Set(
        Object.keys(exchangeSessions).filter((exchange) =>
            exchange !== 'DEFAULT' && !exchangeSessions[exchange].startsWith('24x7') &&
            (getMarketStatus(exchange)?.isOpen ?? false),
        ),
    );
}

export async function startSessionWatcher() {
    if (sessionWatcherStarted) return;
    sessionWatcherStarted = true;

    openStockExchanges = currentOpenStockExchanges();

    // Edge case: worker was offline overnight and restarts while market is open.
    // Without this, wasMarketOpen starts true, no transition is ever detected,
    // and accounts that went DONE at Friday close never wake up.
    if (openStockExchanges.size > 0) {
        console.log('[session-watcher] market already open on startup — waking accounts');
        try {
            await withWritePermit('paper-worker.startup-wake', wakeStockPositionAccounts);
        } catch (error) {
            console.error('[session-watcher] startup wake failed', error);
        }
    }

    setInterval(checkSession, SESSION_POLL_MS);
}

async function checkSession() {
    const currentlyOpen = currentOpenStockExchanges();
    const newlyOpen = [...currentlyOpen].filter((exchange) => !openStockExchanges.has(exchange));

    if (newlyOpen.length > 0) {
        // A venue just opened — wake stock-position accounts that went idle.
        console.log(`[session-watcher] ${newlyOpen.join(', ')} opened — waking stock-position accounts`);
        try {
            await withWritePermit('paper-worker.market-open-wake', wakeStockPositionAccounts);
        } catch (error) {
            console.error('[session-watcher] market-open wake failed', error);
        }
    }

    openStockExchanges = currentlyOpen;
}

async function wakeStockPositionAccounts() {
    // Find users whose specific listing venue is currently open. This avoids
    // waking London/Tokyo accounts at the wrong time and handles mixed-venue
    // portfolios without assuming every stock trades on NYSE.
    const positions = await PaperPositionModel.find({ assetType: { $ne: 'crypto' } })
        .select('userId symbol assetType')
        .lean();
    const stockUserIds = [...new Set(positions
        .filter((position) => getMarketStatus(exchangeForSymbol(position.symbol, position.assetType))?.isOpen ?? false)
        .map((position) => String(position.userId)))];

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
