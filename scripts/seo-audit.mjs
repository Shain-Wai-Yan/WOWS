#!/usr/bin/env node
/**
 * Crawls the sitemap of a running build and asserts the basics Google
 * actually checks: every indexable page has a unique title, a unique
 * description, a self-referential canonical, exactly one `<h1>`, and any
 * JSON-LD on the page is valid, parseable JSON.
 *
 * This is a black-box check against real HTTP responses, not a unit test —
 * it's the only way to catch what `tests/seo-metadata.test.mts`'s source-text
 * scanning structurally cannot: two different pages accidentally sharing one
 * title, a canonical that resolves to the wrong URL, a `<script
 * type="application/ld+json">` block containing a JS syntax error that would
 * make Google silently discard the whole block.
 *
 * Usage:
 *   npm run build && npm start &          # start a production server
 *   node scripts/seo-audit.mjs            # defaults to http://localhost:3000
 *   node scripts/seo-audit.mjs http://localhost:3111
 *
 * This script does not manage the server's lifecycle — start and stop it
 * yourself. It only ever issues GET requests and never spawns a process,
 * so there is nothing here that can be left running.
 *
 * Exit code 0 if every page passes, 1 otherwise — safe to wire into CI.
 */

const BASE_URL = (process.argv[2] || process.env.SEO_AUDIT_URL || 'http://localhost:3000').replace(/\/$/, '');

/** How many pages to check concurrently. High enough to get through ~180
 *  URLs in a reasonable time, low enough not to look like a burst of abuse
 *  against the server's own upstream (Yahoo/Finnhub) calls. */
const CONCURRENCY = 6;

const REQUEST_TIMEOUT_MS = 15_000;

const USER_AGENT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html) SEOAudit/1.0';

async function fetchText(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'manual',
      signal: controller.signal,
    });
    const body = res.status >= 200 && res.status < 300 ? await res.text() : '';
    return { status: res.status, body, location: res.headers.get('location') };
  } finally {
    clearTimeout(timeout);
  }
}

function extractAll(html, regex) {
  return [...html.matchAll(regex)].map((m) => m[1]);
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * Checks a single page. `url` is the canonical, production, absolute URL as
 * it appears in the sitemap — that's what a self-referential canonical tag
 * is compared against, since `absoluteUrl()` always emits the real
 * production origin regardless of which host actually served the request.
 * `fetchUrl` is the same path against the server actually under test.
 *
 * The two are different on purpose. Every URL in sitemap.xml is already
 * absolute (`https://wows.shainwaiyan.com/...`), because that's what a
 * sitemap is for. Fetching those literally would silently re-audit whatever
 * is *already live* in production instead of the local build this script is
 * meant to check before it ships — which is exactly what happened the first
 * time this ran without the rewrite: every failure it reported was real, but
 * every one of them was a bug already fixed on this branch and simply not
 * deployed yet, not a regression in the code being tested.
 */
async function auditPage(url, fetchUrl) {
  const issues = [];
  let res;
  try {
    res = await fetchText(fetchUrl);
  } catch (error) {
    return { url, issues: [`request failed: ${error.message}`], skip: true };
  }

  if (res.status !== 200) {
    return { url, issues: [`expected 200, got ${res.status}`], skip: true };
  }

  const html = res.body;

  const titles = extractAll(html, /<title>([^<]*)<\/title>/g);
  if (titles.length === 0) issues.push('no <title> tag');
  else if (titles.length > 1) issues.push(`${titles.length} <title> tags, expected 1`);
  const title = titles[0] ? decodeEntities(titles[0]) : null;
  if (title !== null && title.trim().length === 0) issues.push('<title> is empty');

  const descriptions = extractAll(html, /<meta name="description" content="([^"]*)"/g);
  if (descriptions.length === 0) issues.push('no meta description');
  else if (descriptions.length > 1) issues.push(`${descriptions.length} meta descriptions, expected 1`);
  const description = descriptions[0] ? decodeEntities(descriptions[0]) : null;
  if (description !== null && description.trim().length === 0) issues.push('meta description is empty');

  const canonicals = extractAll(html, /<link rel="canonical" href="([^"]*)"/g);
  if (canonicals.length === 0) {
    issues.push('no canonical link (unless this page is intentionally noindex, it needs one)');
  } else if (canonicals.length > 1) {
    issues.push(`${canonicals.length} canonical links, expected 1`);
  } else {
    const canonical = decodeEntities(canonicals[0]).replace(/\/$/, '');
    const expected = url.replace(/\/$/, '');
    if (canonical !== expected) {
      issues.push(`canonical is "${canonical}", expected self-referential "${expected}"`);
    }
  }

  const h1s = extractAll(html, /<h1[^>]*>/g);
  if (h1s.length === 0) issues.push('no <h1>');
  else if (h1s.length > 1) issues.push(`${h1s.length} <h1> tags, expected 1`);

  const ldJsonBlocks = extractAll(html, /<script type="application\/ld\+json">(.*?)<\/script>/gs);
  ldJsonBlocks.forEach((block, i) => {
    try {
      JSON.parse(block);
    } catch (error) {
      issues.push(`ld+json block ${i + 1} is not valid JSON: ${error.message}`);
    }
  });

  return { url, issues, title, description };
}

/** Runs `worker` over `items` with at most `limit` in flight at once. */
async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i], i);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function main() {
  console.log(`SEO audit: ${BASE_URL}\n`);

  let sitemapXml;
  try {
    const res = await fetchText(`${BASE_URL}/sitemap.xml`);
    if (res.status !== 200) throw new Error(`sitemap.xml returned ${res.status}`);
    sitemapXml = res.body;
  } catch (error) {
    console.error(`Could not fetch sitemap.xml: ${error.message}`);
    console.error('Is a production server running at this URL? See the usage note at the top of this file.');
    process.exitCode = 1;
    return;
  }

  const urls = extractAll(sitemapXml, /<loc>([^<]*)<\/loc>/g).map(decodeEntities);
  if (urls.length === 0) {
    console.error('sitemap.xml contained no <loc> entries.');
    process.exitCode = 1;
    return;
  }

  console.log(`Checking ${urls.length} URLs against ${BASE_URL} (concurrency ${CONCURRENCY})...\n`);

  let done = 0;
  const results = await pool(urls, CONCURRENCY, async (url) => {
    const { pathname, search } = new URL(url);
    const fetchUrl = `${BASE_URL}${pathname}${search}`;
    const result = await auditPage(url, fetchUrl);
    done += 1;
    if (done % 20 === 0 || done === urls.length) {
      process.stdout.write(`  ${done}/${urls.length}\r`);
    }
    return result;
  });
  console.log(`  ${urls.length}/${urls.length} done\n`);

  // Duplicate titles/descriptions across pages — the thing a single-page
  // check structurally cannot catch on its own.
  const titleOwners = new Map();
  const descriptionOwners = new Map();
  for (const r of results) {
    if (r.skip) continue;
    if (r.title) {
      if (!titleOwners.has(r.title)) titleOwners.set(r.title, []);
      titleOwners.get(r.title).push(r.url);
    }
    if (r.description) {
      if (!descriptionOwners.has(r.description)) descriptionOwners.set(r.description, []);
      descriptionOwners.get(r.description).push(r.url);
    }
  }
  for (const [title, owners] of titleOwners) {
    if (owners.length > 1) {
      for (const url of owners) {
        const r = results.find((x) => x.url === url);
        r.issues.push(`title "${title}" is shared with ${owners.length - 1} other page(s)`);
      }
    }
  }
  for (const owners of descriptionOwners.values()) {
    if (owners.length > 1) {
      for (const url of owners) {
        const r = results.find((x) => x.url === url);
        r.issues.push(`description shared with ${owners.length - 1} other page(s)`);
      }
    }
  }

  const failed = results.filter((r) => r.issues.length > 0);

  if (failed.length === 0) {
    console.log(`All ${urls.length} pages passed.`);
    return;
  }

  console.log(`${failed.length} of ${urls.length} pages have issues:\n`);
  for (const r of failed) {
    console.log(r.url);
    for (const issue of r.issues) console.log(`  - ${issue}`);
  }

  process.exitCode = 1;
}

main();
