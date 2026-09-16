/** Backfill random public trader IDs for eligible paper-trading accounts. Dry-run by default. */
import { connectToDatabase } from '../database/mongoose.ts';
import { PaperPositionModel, PaperTradeModel } from '../database/models/paperTrading.model.ts';
import { TraderProfileModel } from '../database/models/traderProfile.model.ts';
import { withWritePermit } from '../database/backup-gate.ts';
import { createPublicTraderId } from '../lib/trader-profile/identity.ts';
import { TRADER_PROFILE_RULES_VERSION } from '../lib/trader-profile/constants.ts';

const commit = process.argv.includes('--commit');

async function run() {
  await connectToDatabase();
  const [traded, positioned, existing] = await Promise.all([
    PaperTradeModel.distinct('userId'), PaperPositionModel.distinct('userId'), TraderProfileModel.distinct('userId'),
  ]);
  const existingIds = new Set(existing.map(String));
  const missing = [...new Set([...traded, ...positioned].map(String))].filter((userId) => !existingIds.has(userId));
  console.log(`${missing.length} eligible trader profiles require backfill.`);
  if (!commit) {
    console.log('Dry run only. Re-run with --commit to create profiles.');
    return;
  }
  await withWritePermit('migration.trader-profiles', async () => {
    for (const userId of missing) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await TraderProfileModel.create({ userId, publicId: createPublicTraderId(), isPublic: true, insignia: 'cyber-shield', theme: 'emerald', rulesVersion: TRADER_PROFILE_RULES_VERSION });
          break;
        } catch (error) {
          if ((error as { code?: number }).code !== 11000 || attempt === 4) throw error;
        }
      }
    }
  });
  console.log(`Created ${missing.length} trader profiles.`);
}

run().catch((error) => { console.error('Trader profile migration failed:', error); process.exitCode = 1; });
