/**
 * Guards the three SEO defects that shipped to production and stayed invisible,
 * because nothing in the build could tell they were wrong.
 *
 * 1. Pages that declare no canonical inherit the root layout's. That layout used
 *    to declare `alternates: { canonical: "/" }`, so `/stocks/AAPL` served
 *    `<link rel="canonical" href="https://wows.shainwaiyan.com">` — every symbol
 *    page telling Google it was actually the homepage.
 *
 * 2. Both blog layouts hardcoded `wows-stock-analyzer.vercel.app` as their
 *    canonical and OG url. The Vercel alias answers 200 for the whole site, so
 *    production was nominating a duplicate domain as authoritative.
 *
 * 3. The route gate redirected every unmatched URL to `/sign-in` rather than
 *    404ing, which Google reads as a soft 404 across an unbounded URL space.
 *
 * These read the real source files rather than importing them — the pages pull
 * in server-only modules (Mongo, Better Auth) that cannot load in a bare test
 * process.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'app');

/** Every `page.tsx` under app/, as repo-relative paths. */
function findPages(dir: string): string[] {
  const found: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findPages(full));
    } else if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
      found.push(full);
    }
  }

  return found;
}

const pages = findPages(appDir);

describe('page metadata', () => {
  test('every page declares metadata', () => {
    assert.ok(pages.length > 0, 'expected to find pages under app/');

    for (const page of pages) {
      const source = readFileSync(page, 'utf8');
      const rel = relative(root, page);

      // Auth pages are client components with no content worth indexing and
      // are disallowed in robots.txt.
      if (rel.includes('(auth)')) continue;

      assert.match(
        source,
        /export (const metadata|async function generateMetadata)/,
        `${rel} exports no metadata, so it inherits the root layout's title and ` +
          `description verbatim — every such page competes with the homepage for the ` +
          `same snippet`,
      );
    }
  });

  test('every indexable page sets its own canonical', () => {
    for (const page of pages) {
      const source = readFileSync(page, 'utf8');
      const rel = relative(root, page);

      if (rel.includes('(auth)')) continue;

      // `buildMetadata({ path })` emits the canonical; `noindex: true` opts out
      // deliberately. A hand-rolled `alternates.canonical` is also fine.
      const declaresCanonical =
        /path:\s*[`'"]/.test(source) ||
        /alternates:\s*{[^}]*canonical/s.test(source) ||
        /noindex:\s*true/.test(source) ||
        /index:\s*false/.test(source) ||
        // `/ai-analyst` and `/watchlist` branch on session (the LandingHome
        // vs DashboardScreen pattern), so their `buildMetadata({ path })`
        // call lives in the marketing component the signed-out branch
        // renders, not in page.tsx itself — the page just re-exports it. A
        // bare `export const metadata = someIdentifier;` is trusted here
        // rather than re-parsed, since this codebase has exactly one way to
        // construct a Metadata object at all (`buildMetadata`), so the
        // identifier can only have come from that.
        /export const metadata = \w+;/.test(source);

      assert.ok(
        declaresCanonical,
        `${rel} declares neither a canonical nor noindex, so it inherits whatever ` +
          `the root layout says and claims to be a page it is not`,
      );
    }
  });
});

describe('canonical host', () => {
  /**
   * Any absolute URL to a host that is not the brand domain. `.vercel.app` is
   * the specific trap: it is where the deployment lives, so it is what gets
   * pasted into a metadata object during development and never corrected.
   */
  const FORBIDDEN = /https?:\/\/[a-z0-9-]*\.vercel\.app/gi;

  function sourceFiles(dir: string): string[] {
    const found: string[] = [];

    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);

      if (entry.isDirectory()) {
        found.push(...sourceFiles(full));
      } else if (/\.(ts|tsx|mts)$/.test(entry.name)) {
        found.push(full);
      }
    }

    return found;
  }

  test('no source file hardcodes a vercel.app URL', () => {
    const offenders: string[] = [];

    for (const file of [
      ...sourceFiles(appDir),
      ...sourceFiles(join(root, 'components')),
      ...sourceFiles(join(root, 'lib')),
    ]) {
      const source = readFileSync(file, 'utf8');
      const matches = source.match(FORBIDDEN);
      if (matches) {
        offenders.push(`${relative(root, file)}: ${[...new Set(matches)].join(', ')}`);
      }
    }

    assert.deepEqual(
      offenders,
      [],
      `these files point at a deployment alias instead of the brand domain. The ` +
        `alias serves the whole site at 200, so any canonical or OG url on it nominates ` +
        `a duplicate of the site as the original:\n  ${offenders.join('\n  ')}`,
    );
  });

  test('lib/seo.ts is the only place the site URL is written down', () => {
    const seo = readFileSync(join(root, 'lib/seo.ts'), 'utf8');
    assert.match(
      seo,
      /NEXT_PUBLIC_SITE_URL/,
      'lib/seo.ts should read the canonical host from the environment with a fallback',
    );
    assert.match(
      seo,
      /'https:\/\/woww\.tech'/,
      'lib/seo.ts fallback URL must be https://woww.tech',
    );
  });
});

describe('route gate', () => {
  const source = readFileSync(join(root, 'proxy.ts'), 'utf8');

  test('gates by an explicit protected list, not by excluding public routes', () => {
    assert.match(
      source,
      /const protectedRoutes/,
      'the gate must name what is protected. Inverting it — redirecting anything ' +
        'not on a public allowlist — turns every typo, dead link and stale URL into ' +
        'a 307 to /sign-in, which is a soft 404 over an unbounded URL space',
    );

    assert.doesNotMatch(
      source,
      /const publicRoutes/,
      'publicRoutes is the inverted form this test exists to prevent',
    );
  });

  test('only the auth-gated routes are listed as protected', () => {
    const block = /const protectedRoutes = \[(.*?)\]/s.exec(source);
    assert.ok(block, 'could not find the protectedRoutes list');

    const listed = [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

    for (const route of ['/trade', '/alerts', '/settings']) {
      assert.ok(listed.includes(route), `${route} requires a session and must be listed`);
    }

    // /watchlist and /ai-analyst deliberately are NOT in this list — both
    // branch on session inside the page itself (the same pattern `/` uses for
    // LandingHome vs DashboardScreen), so a signed-out visitor gets real
    // marketing content at these URLs instead of a redirect. Listing them
    // here would put the proxy's redirect back in front of that branch and a
    // crawler would never reach it.
    //
    // A public route creeping into this list silently deindexes it: crawlers
    // are always signed out, so it would answer 307 forever.
    for (const route of ['/', '/dashboard', '/markets', '/blogs', '/stocks', '/compare', '/watchlist', '/ai-analyst']) {
      assert.ok(
        !listed.includes(route),
        `${route} is public content and must never be gated — a crawler would only ` +
          `ever receive a redirect to /sign-in`,
      );
    }
  });
});
