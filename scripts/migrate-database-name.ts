/* eslint-disable @typescript-eslint/no-explicit-any -- MongoDB collection metadata is driver-shaped */
/**
 * Copy an application database to a new MongoDB database name.
 *
 * MongoDB has no in-place database rename. Dry-run is the default. The commit
 * path copies documents by _id (safe to rerun) and recreates common indexes.
 * It never drops the source database.
 */
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const from = process.argv.find((arg) => arg.startsWith('--from='))?.slice(7) || 'signalist';
const to = process.argv.find((arg) => arg.startsWith('--to='))?.slice(5) || 'wows';
const commit = process.argv.includes('--commit');

if (!uri) throw new Error('MONGODB_URI is not set');
if (from !== 'signalist' || to !== 'wows') {
  throw new Error('This safety-scoped command only supports --from=signalist --to=wows');
}

const INDEX_OPTION_KEYS = [
  'unique', 'sparse', 'expireAfterSeconds', 'partialFilterExpression',
  'collation', 'hidden', 'wildcardProjection',
] as const;

async function run() {
  const client = new MongoClient(uri!);
  await client.connect();

  try {
    const source = client.db(from);
    const target = client.db(to);
    const collections = await source.listCollections({}, { nameOnly: false }).toArray();
    const targetCollections = await target.listCollections({}, { nameOnly: true }).toArray();

    console.log(`Source database: ${from}`);
    console.log(`Target database: ${to}`);
    console.log(commit ? 'Mode: COMMIT (source is never deleted)' : 'Mode: DRY RUN (no database writes)');

    for (const info of collections) {
      if (info.name.startsWith('system.')) continue;
      const count = await source.collection(info.name).countDocuments();
      console.log(`- ${info.name}: ${count} documents`);
    }
    if (targetCollections.length > 0) {
      console.log(`Target currently has ${targetCollections.length} collection(s); documents will be upserted by _id.`);
    }
    if (!commit) return;

    for (const info of collections) {
      if (info.name.startsWith('system.')) continue;
      const sourceCollection = source.collection(info.name);
      const targetCollection = target.collection(info.name);
      const operations: any[] = [];

      for await (const document of sourceCollection.find({}).batchSize(500)) {
        operations.push({ replaceOne: { filter: { _id: document._id }, replacement: document, upsert: true } });
        if (operations.length === 500) {
          await targetCollection.bulkWrite(operations, { ordered: false });
          operations.length = 0;
        }
      }
      if (operations.length > 0) await targetCollection.bulkWrite(operations, { ordered: false });

      const indexes = await sourceCollection.listIndexes().toArray();
      for (const index of indexes) {
        if (index.name === '_id_') continue;
        const options: Record<string, unknown> = { name: index.name };
        for (const key of INDEX_OPTION_KEYS) {
          if (index[key] !== undefined) options[key] = index[key];
        }
        await targetCollection.createIndex(index.key, options);
      }
      console.log(`Copied ${info.name}`);
    }

    console.log(`Database copy complete: ${from} → ${to}. Verify ${to} in Atlas before changing .env.`);
  } finally {
    await client.close();
  }
}

run().catch((error) => { console.error('Database copy failed:', error); process.exitCode = 1; });
