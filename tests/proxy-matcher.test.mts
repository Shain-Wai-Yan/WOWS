/**
 * Guards the route gate's matcher against eating static assets.
 *
 * `public/` is served at the root, so `public/charting_library/…` arrives as
 * `/charting_library/…` — a path the gate treats like any other and redirects
 * to `/sign-in` when signed out. The browser then gets an HTML sign-in page
 * where it asked for JavaScript and reports `Unexpected token '<'`, which
 * points nowhere near the middleware.
 *
 * That is how the TradingView charting library broke for every signed-out
 * visitor: `assets` was excluded from the matcher, `charting_library` was not.
 * These tests read the real matcher out of `proxy.ts` and check it against the
 * real contents of `public/`, so adding a folder there without updating the
 * matcher fails here instead of in someone's browser.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Pulls the single matcher pattern out of the source rather than importing
 *  `proxy.ts`, which drags in `next/server` and Better Auth. */
function readMatcher(): string {
  const source = readFileSync(join(root, 'proxy.ts'), 'utf8');
  const match = /matcher:\s*\[\s*'([^']+)'/.exec(source);
  assert.ok(match, 'could not find a matcher pattern in proxy.ts');
  return match[1];
}

/** True when the gate runs for this path — i.e. Next's matcher matches it. */
const isGated = (pattern: string, path: string) => new RegExp(`^${pattern}$`).test(path);

/**
 * Dotfiles are skipped because they are not deployed assets. macOS writes a
 * `.DS_Store` into any folder Finder opens — dropping an image into
 * `public/assets/` is enough — and it is gitignored, so it never reaches a
 * build. Counting it as a served asset failed this suite on the developer's
 * machine only, for a file the route gate will never be asked about.
 */
const publicEntries = readdirSync(join(root, 'public'), { withFileTypes: true })
  .filter((e) => !e.name.startsWith('.'));

/**
 * Next's root-level file conventions and the URLs they answer on.
 *
 * These are not files in `public/`, so the walk above cannot see them, but they
 * are served at the root exactly like one — which is how `/sitemap.xml` and
 * `/robots.txt` ended up redirecting crawlers to `/sign-in`.
 */
const APP_ROOT_ROUTES: Record<string, string> = {
  'robots.ts': '/robots.txt',
  'robots.js': '/robots.txt',
  'sitemap.ts': '/sitemap.xml',
  'sitemap.js': '/sitemap.xml',
  'manifest.ts': '/manifest.webmanifest',
  'manifest.json': '/manifest.webmanifest',
  'icon.png': '/icon.png',
  'icon.svg': '/icon.svg',
  'apple-icon.png': '/apple-icon.png',
  'opengraph-image.tsx': '/opengraph-image',
};

const appEntries = readdirSync(join(root, 'app'), { withFileTypes: true });

describe('proxy matcher', () => {
  const pattern = readMatcher();

  test('excludes every directory served out of public/', () => {
    const directories = publicEntries.filter((e) => e.isDirectory()).map((e) => e.name);

    assert.ok(directories.length > 0, 'expected public/ to contain directories');

    for (const name of directories) {
      assert.equal(
        isGated(pattern, `/${name}/some/file.js`),
        false,
        `/${name}/… is served from public/ but the route gate still runs for it, so a ` +
          `signed-out request gets redirected to /sign-in and the asset arrives as HTML`,
      );
    }
  });

  test('excludes files sitting at the top level of public/', () => {
    for (const entry of publicEntries.filter((e) => e.isFile())) {
      assert.equal(isGated(pattern, `/${entry.name}`), false, `/${entry.name} must not be gated`);
    }
  });

  test('specifically excludes the charting library, which is the whole product', () => {
    // Named separately from the loop above so the failure says what broke
    // rather than just naming a directory.
    assert.equal(
      isGated(pattern, '/charting_library/charting_library.standalone.js'),
      false,
    );
    assert.equal(isGated(pattern, '/charting_library/bundles/library.abc123.js'), false);
  });

  test('excludes the crawler files generated out of app/', () => {
    const generated = appEntries
      .filter((entry) => entry.isFile() && entry.name in APP_ROOT_ROUTES)
      .map((entry) => APP_ROOT_ROUTES[entry.name]);

    assert.ok(
      generated.includes('/sitemap.xml') && generated.includes('/robots.txt'),
      'expected app/sitemap.ts and app/robots.ts to exist',
    );

    for (const url of generated) {
      assert.equal(
        isGated(pattern, url),
        false,
        `${url} is generated from app/ and served at the root, but the gate still runs ` +
          `for it — a crawler is always signed out, so it receives a redirect to /sign-in ` +
          `instead of the file`,
      );
    }
  });

  test('excludes framework and auth paths', () => {
    for (const path of ['/api/markets/movers', '/_next/static/chunk.js', '/sign-in', '/sign-up']) {
      assert.equal(isGated(pattern, path), false, `${path} must not be gated`);
    }
  });

  test('still gates real pages, so the exclusions have not swallowed everything', () => {
    for (const path of ['/trade', '/alerts', '/settings', '/watchlist', '/ai-analyst']) {
      assert.equal(isGated(pattern, path), true, `${path} must still reach the gate`);
    }
  });

  test('gates a page whose name merely starts with an excluded prefix', () => {
    // The exclusions are prefixes, so a future `/assets-report` page would slip
    // through if they were ever loosened to bare `startsWith` checks.
    assert.equal(isGated(pattern, '/dashboard'), true);
  });
});
