/**
 * Drop only the disposable MongoDB sample_mflix database.
 *
 * Dry-run is the default. The exact database name is hard-coded as a safety
 * rail so this command cannot be pointed at signalist or wows by accident.
 */
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const databaseName = process.argv.find((arg) => arg.startsWith('--database='))?.slice(11) || 'sample_mflix';
const commit = process.argv.includes('--commit');

if (!uri) throw new Error('MONGODB_URI is not set');
if (databaseName !== 'sample_mflix') throw new Error('This command only supports --database=sample_mflix');

async function run() {
  const client = new MongoClient(uri!);
  await client.connect();
  try {
    const db = client.db(databaseName);
    const collections = await db.listCollections({}, { nameOnly: true }).toArray();
    console.log(`Database: ${databaseName}`);
    console.log(`Collections: ${collections.map((c) => c.name).join(', ') || '(none)'}`);
    console.log(commit ? 'Mode: COMMIT (this drops sample_mflix only)' : 'Mode: DRY RUN (no database writes)');
    if (!commit) return;

    const dropped = await db.dropDatabase();
    console.log(`sample_mflix dropped: ${dropped}`);
  } finally {
    await client.close();
  }
}

run().catch((error) => { console.error('Sample database cleanup failed:', error); process.exitCode = 1; });
