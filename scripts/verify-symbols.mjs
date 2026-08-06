#!/usr/bin/env node
/**
 * Verifies every symbol in `lib/seo/symbol-universe.ts` against the two
 * upstreams a `/stocks/[symbol]` page actually depends on, and reports what
 * has rotted.
 *
 * WHY THE DIRECTORY IS A CHECKED-IN FILE AND NOT AN API CALL
 * ---------------------------------------------------------
 * Finnhub's `/stock/symbol?exchange=US` will hand you ~25,000 tickers, and it
 * is tempting to just build the directory from it. Three reasons not to:
 *
 *   1. Google treats "pages generated automatically ... with no manual
 *      review" as scaled content abuse when the pages don't carry enough
 *      unique value each. 25,000 auto-generated symbol pages is the textbook
 *      shape of that. The curated set is the whole defence, and it only works
 *      if a human chose what's in it.
 *   2. A sitemap whose contents change on every build teaches Google the site
 *      is unstable: URLs appear, vanish, and get re-crawled at a discount.
 *      A file in git changes when someone decides it should.
 *   3. Sector and company name aren't in the cheap bulk endpoints. Filling
 *      them needs one profile request per symbol, and the free tier is
 *      60/minute — roughly seven hours per full refresh, every build.
 *
 * So the *list* is editorial and the *checking* is automated. This script is
 * that half. It cannot invent a symbol, but it will tell you when one dies,
 * gets renamed, moves exchange, or drifts away from its upstream name — which
 * is every failure mode the hand-written file actually has.
 *
 * WHAT IT CHECKS, per symbol:
 *   - Yahoo chart endpoint resolves and returns a price. This is the
 *     server-rendered panel; without it the page has no numbers.
 *   - Yahoo's `longName` still matches the checked-in `name`.
 *   - TradingView's symbol search resolves `formatForTVWidgets(symbol)`.
 *     This is the five embedded widgets, and it fails independently of Yahoo:
 *     Yahoo says `0700.HK`, TradingView says `HKEX:700`, and getting that
 *     wrong ships a correct price above five "invalid symbol" boxes.
 *   - The declared `exchange` agrees with `exchangeCodeFor(symbol)`.
 *
 * Usage:
 *   node scripts/verify-symbols.mjs              # check everything
 *   node scripts/verify-symbols.mjs AAPL VOD.L   # check just these
 *   node scripts/verify-symbols.mjs --names      # also report name drift
 *
 * Read-only GETs with bounded concurrency. Spawns nothing, writes nothing.
 * Exit code 0 if every symbol passes, 1 otherwise — safe to wire into CI,
 * though note it depends on two third-party APIs being up, so it belongs on a
 * schedule rather than blocking a deploy.
 */

import { SYMBOL_DIRECTORY, directoryEntry } from '../lib/seo/symbol-universe.ts';
import { exchangeCodeFor, formatForTVWidgets } from '../lib/seo/symbol-format.ts';

const args = process.argv.slice(2);
const REPORT_NAMES = args.includes('--names');
const only = args.filter((a) => !a.startsWith('--')).map((s) => s.toUpperCase());

/** Low enough to stay well inside anything either provider would consider a
 *  burst, high enough to get through 400 symbols in about a minute. */
const CONCURRENCY = 5;
const REQUEST_TIMEOUT_MS = 15_000;

async function getJson(url, headers = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', ...headers },
      signal: controller.signal,
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    return { data: await res.json() };
  } catch (error) {
    return { error: error.name === 'AbortError' ? 'timed out' : error.message };
  } finally {
    clearTimeout(timeout);
  }
}

async function checkYahoo(symbol) {
  const { data, error } = await getJson(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`,
  );
  if (error) return { ok: false, why: `yahoo ${error}` };

  const meta = data?.chart?.result?.[0]?.meta;
  if (!meta) return { ok: false, why: 'yahoo returned no result' };
  if (!meta.regularMarketPrice) return { ok: false, why: 'yahoo has no price' };

  return { ok: true, name: meta.longName || meta.shortName || '', currency: meta.currency };
}

async function checkTradingView(widgetSymbol) {
  const [exchange, ticker] = widgetSymbol.includes(':')
    ? widgetSymbol.split(':')
    : [null, widgetSymbol];

  const url =
    `https://symbol-search.tradingview.com/symbol_search/?text=${encodeURIComponent(ticker)}` +
    (exchange ? `&exchange=${encodeURIComponent(exchange)}` : '');

  const { data, error } = await getJson(url, { Origin: 'https://www.tradingview.com' });
  if (error) return { ok: false, why: `tradingview ${error}` };

  // The API marks matched substrings with <em> tags inside the values.
  const strip = (s) => String(s).replace(/<[^>]*>/g, '');
  const hit = (Array.isArray(data) ? data : []).find(
    (row) => strip(row.symbol).toUpperCase() === ticker.toUpperCase(),
  );

  return hit ? { ok: true, name: strip(hit.description) } : { ok: false, why: 'no exact match' };
}

async function verify(entry) {
  const widgetSymbol = formatForTVWidgets(entry.symbol);
  const problems = [];

  const derived = exchangeCodeFor(entry.symbol);
  // `exchangeCodeFor` reads the suffix, so for a bare US ticker it has nothing
  // to go on and returns its documented NASDAQ fallback. Only suffixed
  // symbols carry a derivable venue.
  if (entry.symbol.includes('.') && derived !== entry.exchange) {
    problems.push(`declared ${entry.exchange} but the suffix derives ${derived}`);
  }

  const [yahoo, tv] = await Promise.all([
    checkYahoo(entry.symbol),
    checkTradingView(widgetSymbol),
  ]);

  if (!yahoo.ok) problems.push(yahoo.why);
  if (!tv.ok) problems.push(`${widgetSymbol}: ${tv.why}`);

  if (REPORT_NAMES && yahoo.ok && yahoo.name && yahoo.name !== entry.name) {
    problems.push(`name drift — file says "${entry.name}", Yahoo says "${yahoo.name}"`);
  }

  return { entry, widgetSymbol, problems, currency: yahoo.currency };
}

async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function main() {
  let targets = SYMBOL_DIRECTORY;

  if (only.length > 0) {
    targets = only.map((symbol) => directoryEntry(symbol) ?? { symbol, name: '', exchange: null });
  }

  console.log(
    `Verifying ${targets.length} symbol${targets.length === 1 ? '' : 's'} against Yahoo + TradingView` +
      `${REPORT_NAMES ? ' (including name drift)' : ''}...\n`,
  );

  let done = 0;
  const results = await pool(targets, CONCURRENCY, async (entry) => {
    const result = await verify(entry);
    done += 1;
    if (done % 25 === 0 || done === targets.length) {
      process.stdout.write(`  ${done}/${targets.length}\r`);
    }
    return result;
  });
  console.log(`  ${targets.length}/${targets.length} done\n`);

  const failed = results.filter((r) => r.problems.length > 0);

  if (failed.length === 0) {
    console.log(`All ${targets.length} symbols resolve on both providers.`);
    return;
  }

  console.log(`${failed.length} of ${targets.length} have problems:\n`);
  for (const { entry, widgetSymbol, problems } of failed) {
    console.log(`${entry.symbol}  (${widgetSymbol})`);
    for (const problem of problems) console.log(`  - ${problem}`);
  }
  console.log(
    '\nA symbol that fails here is in the sitemap pointing at a page that cannot ' +
      'fully render. Remove it from lib/seo/symbol-universe.ts, or fix the mapping ' +
      'in lib/seo/symbol-format.ts if a whole exchange is failing at once.',
  );

  process.exitCode = 1;
}

main();
