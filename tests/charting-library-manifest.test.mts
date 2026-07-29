/**
 * Guards the preload hint against a charting-library upgrade.
 *
 * The bundle filename carries a content hash, so it changes on every upgrade.
 * If TradingView ever changes the naming scheme the resolver stops matching and
 * the preload silently disappears — the page still works, just slower, which is
 * exactly the kind of regression nobody notices. The last test here reads the
 * real directory so that failure is loud instead.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BUNDLES_DIR, findLibraryBundle, matchesLibraryBundle } from '../lib/charting-library-manifest.ts';

describe('matchesLibraryBundle', () => {
  test('matches the hashed main bundle', () => {
    assert.equal(matchesLibraryBundle('library.9fddf5dccfe2adbfb2cf.js'), true);
  });

  test('does not match the other bundles in the same directory', () => {
    // Preloading the wrong 600KB file would be worse than preloading nothing.
    for (const f of [
      'chartapi-local-backend.worker.960f87ec2597e24c516d.js',
      'chartapi-local-transport-direct.6cd6de4fd2375602d81b.js',
      'lt-stickers-atlas.73b46fd40224419c7336.js',
      'library.9fddf5dccfe2adbfb2cf.js.map',
      'library.css',
    ]) {
      assert.equal(matchesLibraryBundle(f), false, `${f} must not match`);
    }
  });
});

describe('findLibraryBundle', () => {
  test('returns a root-relative URL', () => {
    assert.equal(
      findLibraryBundle(['other.js', 'library.abc123.js']),
      '/charting_library/bundles/library.abc123.js',
    );
  });

  test('returns empty when the library is not checked out', () => {
    // A fresh clone without the private repo must still build; the preload is
    // simply skipped rather than pointing at a 404.
    assert.equal(findLibraryBundle([]), '');
    assert.equal(findLibraryBundle(['readme.md']), '');
  });
});

describe('the real bundles directory', () => {
  test('still contains exactly one file the resolver matches', () => {
    let files: string[];
    try {
      files = readdirSync(join(process.cwd(), ...BUNDLES_DIR));
    } catch {
      // Private repo not checked out — nothing to assert against.
      return;
    }
    const matches = files.filter(matchesLibraryBundle);
    assert.equal(matches.length, 1,
      `expected one library.<hash>.js, found ${matches.length}: ${matches.join(', ') || '(none)'}. ` +
      'If the charting library was upgraded and the naming scheme changed, update ' +
      'LIBRARY_BUNDLE_PATTERN in lib/charting-library-manifest.ts — otherwise the ' +
      'preload silently stops working.');
  });
});
