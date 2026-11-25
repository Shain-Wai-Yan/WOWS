/** Checks the deployed Next matcher against public files and route entry points. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const require = createRequire(import.meta.url);
const { unstable_doesMiddlewareMatch } = require('next/experimental/testing/server') as typeof import('next/experimental/testing/server');

function readMatcher(): string[] {
  const source = readFileSync(join(root, 'proxy.ts'), 'utf8');
  const match = /matcher:\s*\[([^\]]+)\]/.exec(source);
  assert.ok(match, 'could not find proxy matchers');
  return [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
}

const isGated = (matcher: string[], url: string) => unstable_doesMiddlewareMatch({ config: { matcher }, url });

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

  test('runs only for protected areas and request-specific redirects', () => {
    for (const path of ['/trade', '/trade/history', '/alerts', '/settings', '/compare', '/compare/MSFT-vs-AAPL', '/markets', '/verify-email']) {
      assert.equal(isGated(pattern, path), true, `${path} must reach the proxy`);
    }
  });

  test('keeps public pages and the trader leaderboard off the Node proxy', () => {
    for (const path of ['/', '/dashboard', '/markets/gainers', '/stocks/AAPL', '/trade/leaderboard', '/trader/example', '/watchlist', '/ai-analyst']) {
      assert.equal(isGated(pattern, path), false, `${path} must bypass the proxy`);
    }
  });
});
