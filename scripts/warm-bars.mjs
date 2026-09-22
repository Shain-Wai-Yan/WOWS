#!/usr/bin/env node
/**
 * Fills the warm bar cache by hand.
 *
 * The nightly `warm-daily-bars` Inngest job does this on a schedule, but a
 * fresh database should not have to wait until 23:00 UTC on a weekday to become
 * useful — and when something is wrong, watching 400 symbols go past with their
 * bar counts tells you far more than a single run summary in a dashboard.
 *
 * It calls the same `refreshBatch` the job calls. That matters: a script with
 * its own copy of the fetch-and-store logic is a script that drifts from the
 * thing it is supposed to be standing in for, and the drift shows up as a
 * database that looks filled but is subtly not what the reader expects.
 *
 *   npm run warm:bars              # everything in the curated directory
 *   npm run warm:bars -- AAPL MSFT # just these, for a quick check
 *   npm run warm:commodities       # every supported commodity future
 *
 * Reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from .env via --env-file.
 */
import { SYMBOL_UNIVERSE } from '../lib/seo/symbol-universe.ts';
import { COMMODITY_SYMBOLS } from '../lib/markets/commodity-futures.ts';
import { refreshBatch, WARM_RESOLUTION } from '../lib/warm-cache/refresh.ts';
import { warmStoreEnabled } from '../lib/warm-cache/store.ts';

/** Symbols per progress line. Matches the job's step size so the pacing matches too. */
const CHUNK = 25;

function fail(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

if (!warmStoreEnabled()) {
  fail(
    'TURSO_DATABASE_URL is not set.\n' +
    '  Add it to .env (with TURSO_AUTH_TOKEN), or point it at a local file\n' +
    '  for a dry run:  TURSO_DATABASE_URL=file:./warm.db',
  );
}

const args = process.argv.slice(2);
const commodityOnly = args.includes('--commodities');
const requested = args.filter((s) => !s.startsWith('--')).map((s) => s.toUpperCase());
const defaultUniverse = Array.from(new Set([...SYMBOL_UNIVERSE, ...COMMODITY_SYMBOLS]));
const symbols = requested.length > 0
  ? requested
  : commodityOnly
    ? [...COMMODITY_SYMBOLS]
    : defaultUniverse;

console.log(`\nWarming ${symbols.length} symbols at ${WARM_RESOLUTION} resolution.`);
console.log('Two years of daily bars each, straight from Yahoo, five at a time.\n');

const started = Date.now();
let refreshed = 0;
let bars = 0;
const failures = [];

for (let i = 0; i < symbols.length; i += CHUNK) {
  const chunk = symbols.slice(i, i + CHUNK);
  const outcomes = await refreshBatch(chunk);

  for (const outcome of outcomes) {
    if (outcome.ok) {
      refreshed += 1;
      bars += outcome.bars;
    } else {
      failures.push(outcome);
    }
  }

  const done = Math.min(i + CHUNK, symbols.length);
  const elapsed = (Date.now() - started) / 1000;
  const rate = done / elapsed;
  const eta = rate > 0 ? Math.round((symbols.length - done) / rate) : 0;
  const pct = String(Math.round((done / symbols.length) * 100)).padStart(3);

  console.log(
    `  ${pct}%  ${String(done).padStart(4)}/${symbols.length}` +
    `  ok=${refreshed}  failed=${failures.length}` +
    `  ${Math.round(bars / 1000)}k bars` +
    (done < symbols.length ? `  ~${eta}s left` : ''),
  );
}

const seconds = Math.round((Date.now() - started) / 1000);
console.log(`\nDone in ${seconds}s — ${refreshed} symbols stored, ${bars.toLocaleString()} bars total.`);

if (failures.length > 0) {
  // Expected in small numbers: tickers that have been renamed or delisted since
  // the directory was last verified. A large number means something systemic —
  // credentials, network, or the provider refusing this IP.
  console.log(`\n${failures.length} symbol(s) did not store:`);
  for (const f of failures.slice(0, 30)) console.log(`  ${f.symbol.padEnd(12)} ${f.error}`);
  if (failures.length > 30) console.log(`  …and ${failures.length - 30} more`);
  console.log(
    failures.length > symbols.length * 0.1
      ? '\n⚠ That is a lot. Check credentials and network before trusting this run.\n'
      : '\nA handful is normal — renamed or delisted tickers.\n',
  );
}

process.exit(0);
