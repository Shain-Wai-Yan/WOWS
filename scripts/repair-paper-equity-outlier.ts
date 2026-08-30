/* eslint-disable @typescript-eslint/no-explicit-any -- Mongoose lean documents */
/**
 * Find and optionally remove one isolated paper-equity history outlier.
 *
 * Dry-run is the default. A point id is required for commit, so this cannot
 * silently delete legitimate market volatility. It only touches one
 * PaperEquityPoint document and never changes the financial ledger.
 */
import { connectToDatabase } from '../database/mongoose.ts';
import { PaperEquityPointModel } from '../database/models/paperTrading.model.ts';

const userId = process.argv.find((arg) => arg.startsWith('--userId='))?.slice(9);
const pointId = process.argv.find((arg) => arg.startsWith('--pointId='))?.slice(10);
const commit = process.argv.includes('--commit');
const MAX_NEIGHBOR_GAP_MS = 30 * 60 * 1000;
const OUTLIER_RATIO = 0.5;

if (!userId) throw new Error('Pass the exact account with --userId=...');
if (commit && !pointId) throw new Error('Pass --pointId=... with --commit');

async function run() {
  await connectToDatabase();
  const points = await PaperEquityPointModel.find({ userId })
    .sort({ timestamp: 1 })
    .select('_id equity cash timestamp kind')
    .lean();

  const candidates: any[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1] as any;
    const current = points[i] as any;
    const next = points[i + 1] as any;
    const currentTime = new Date(current.timestamp).getTime();
    const previousTime = new Date(previous.timestamp).getTime();
    const nextTime = new Date(next.timestamp).getTime();
    const neighborsClose = currentTime - previousTime <= MAX_NEIGHBOR_GAP_MS && nextTime - currentTime <= MAX_NEIGHBOR_GAP_MS;
    const neighborFloor = Math.min(Number(previous.equity), Number(next.equity));
    const neighborCeiling = Math.max(Number(previous.equity), Number(next.equity));
    const isolatedDip = neighborsClose && Number(current.equity) < neighborFloor * OUTLIER_RATIO;
    const isolatedSpike = neighborsClose && Number(current.equity) > neighborCeiling / OUTLIER_RATIO;
    if (isolatedDip || isolatedSpike) candidates.push(current);
  }

  console.log(`Account: ${userId}`);
  console.log(`Equity points: ${points.length}`);
  console.log(commit ? 'Mode: COMMIT (one selected history point may be deleted)' : 'Mode: DRY RUN (no database writes)');

  if (pointId) {
    const selected = points.find((point) => String((point as any)._id) === pointId) as any;
    if (!selected) throw new Error('The supplied pointId was not found for this user');
    console.log(
      `${selected._id} | ${new Date(selected.timestamp).toISOString()} | ${selected.kind} | ` +
      `equity ${Number(selected.equity).toFixed(2)} | cash ${Number(selected.cash).toFixed(2)}`,
    );
    if (!commit) {
      console.log('Review this exact point, then add --commit to delete only this history row.');
      return;
    }
    const result = await PaperEquityPointModel.deleteOne({ _id: pointId, userId });
    if (result.deletedCount !== 1) throw new Error('Selected equity point was not deleted');
    console.log(`Deleted equity-history point ${pointId}. Trades, positions, and account cash were not changed.`);
    return;
  }

  if (candidates.length === 0) {
    console.log('No isolated equity outliers found.');
    console.log('Lowest stored points for manual review:');
    for (const point of [...(points as any[])].sort((a, b) => Number(a.equity) - Number(b.equity)).slice(0, 20)) {
      console.log(
        `${point._id} | ${new Date(point.timestamp).toISOString()} | ${point.kind} | ` +
        `equity ${Number(point.equity).toFixed(2)} | cash ${Number(point.cash).toFixed(2)}`,
      );
    }
    console.log('If the bad chart value is listed, rerun with --pointId=... to inspect it exactly.');
    return;
  }

  for (const point of candidates) {
    console.log(
      `${point._id} | ${new Date(point.timestamp).toISOString()} | ${point.kind} | ` +
      `equity ${Number(point.equity).toFixed(2)} | cash ${Number(point.cash).toFixed(2)}`,
    );
  }
  console.log('Choose the incorrect point id, then rerun with --pointId=... to inspect it exactly.');
}

run().catch((error) => { console.error('Equity repair failed:', error); process.exitCode = 1; });
