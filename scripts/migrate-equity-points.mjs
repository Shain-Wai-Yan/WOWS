/**
 * One-shot migration for the two-tier equity series.
 *
 * Run once, after deploying the model change: `node scripts/migrate-equity-points.mjs`.
 * Idempotent — running it twice is harmless.
 *
 * Background: equity points used to be one undifferentiated series capped at
 * 500 rows per user, which at a one-minute sample is about eight hours. That is
 * why max drawdown could not be computed and why "Today's P&L" was reporting
 * lifetime return. Points are now split into dense `intraday` rows (swept after
 * a week) and one `daily` close per user per UTC day (kept indefinitely).
 *
 * The order below matters:
 *
 *   1. Tag every existing row `intraday`. Without this the read paths, which
 *      filter on `kind`, would silently see an empty history.
 *   2. Derive one daily close per user per day from what is there.
 *   3. Only then build the partial unique index. Built before step 2 it would
 *      fail on the duplicates step 2 is about to resolve.
 *
 * Step 2 recovers very little — the existing history is under nine hours, so
 * roughly one daily row per user — but it is what makes the index safe to
 * build, and it costs a few lines.
 */

import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) {
    console.error('MONGODB_URI is not set. Load your env before running this.');
    process.exit(1);
}

await mongoose.connect(uri);
const db = mongoose.connection.db;
const points = db.collection('paperequitypoints');

const total = await points.countDocuments();
console.log(`paperequitypoints: ${total} rows`);

// ── 1. Tag untagged rows ─────────────────────────────────────────────────────
const tagged = await points.updateMany({ kind: { $exists: false } }, { $set: { kind: 'intraday' } });
console.log(`  tagged ${tagged.modifiedCount} rows as intraday`);

// ── 2. Derive daily closes ───────────────────────────────────────────────────
// The last intraday sample of each UTC day is that day's close. Sorting
// ascending and taking $last is what makes "last" mean last.
const closes = await points
    .aggregate([
        { $match: { kind: 'intraday' } },
        { $sort: { timestamp: 1 } },
        {
            $group: {
                _id: {
                    userId: '$userId',
                    day: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: 'UTC' } },
                },
                equity: { $last: '$equity' },
                cash: { $last: '$cash' },
                timestamp: { $last: '$timestamp' },
            },
        },
    ])
    .toArray();

console.log(`  derived ${closes.length} daily closes`);

if (closes.length > 0) {
    const result = await points.bulkWrite(
        closes.map((c) => ({
            updateOne: {
                filter: { userId: c._id.userId, day: c._id.day, kind: 'daily' },
                update: {
                    $set: { equity: c.equity, cash: c.cash, timestamp: c.timestamp },
                    $setOnInsert: { userId: c._id.userId, day: c._id.day, kind: 'daily' },
                },
                upsert: true,
            },
        })),
        { ordered: false },
    );
    console.log(`  upserted ${result.upsertedCount}, updated ${result.modifiedCount}`);
}

// ── 3. Build the index, now that duplicates cannot exist ─────────────────────
// No explicit name. Mongoose builds these itself on first connect from the
// schema, under the names Mongo derives from the key pattern — and asking for
// the same keys under a different name is an error, not a no-op. Letting Mongo
// derive the name makes this idempotent whichever got there first.
await points.createIndex({ userId: 1, day: 1 }, { unique: true, partialFilterExpression: { kind: 'daily' } });
await points.createIndex({ kind: 1, timestamp: 1 });
console.log('  indexes verified');

const intraday = await points.countDocuments({ kind: 'intraday' });
const daily = await points.countDocuments({ kind: 'daily' });
console.log(`done: ${intraday} intraday, ${daily} daily`);

await mongoose.disconnect();
