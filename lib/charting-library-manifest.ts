/**
 * Locating the charting library's main bundle by its content hash.
 *
 * The chart cannot request this file until `charting_library.standalone.js` has
 * downloaded and parsed, so the browser's preload scanner never sees the largest
 * asset on the page (2.1MB) until late. Knowing the filename lets the layout
 * preload it alongside the HTML.
 *
 * The hash must never be hard-coded: it changes on every library upgrade, and a
 * stale one would silently stop matching, leaving a preload that fetches nothing
 * useful. Resolving it from the directory keeps it correct across upgrades — and
 * `matchesLibraryBundle` is exported so a test can fail loudly if TradingView
 * ever changes the naming scheme, rather than the preload quietly disappearing.
 *
 * No Next.js imports here: next.config.ts consumes it at build time, and so does
 * the test runner.
 */

const LIBRARY_BUNDLE_PATTERN = /^library\.[a-f0-9]+\.js$/;

export const BUNDLES_DIR = ['public', 'charting_library', 'bundles'];

export function matchesLibraryBundle(filename: string): boolean {
  return LIBRARY_BUNDLE_PATTERN.test(filename);
}

/**
 * Picks the bundle out of a directory listing, or '' when there is no match.
 *
 * Returning '' rather than throwing is deliberate: a fresh clone without the
 * private charting-library repo should still build, just without the preload.
 */
export function findLibraryBundle(filenames: string[]): string {
  const match = filenames.find(matchesLibraryBundle);
  return match ? `/charting_library/bundles/${match}` : '';
}
