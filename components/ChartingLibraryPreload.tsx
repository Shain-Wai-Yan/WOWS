import ReactDOM from 'react-dom';

/**
 * Starts the charting library downloading with the page rather than after it.
 *
 * The library is injected by `loadChartingLibrary()` once a chart component
 * mounts, and its 2.1MB main bundle is only discovered after the 62KB shim has
 * parsed. Nothing in the HTML references either file, so the browser's preload
 * scanner cannot find them and the largest asset on the page starts last.
 *
 * These hints put both on the wire immediately, in parallel with hydration.
 * Preload rather than a real `<script>` tag: the library must still be loaded
 * and initialised by the existing loader, which owns the single-load promise
 * that several chart components share. This only warms the HTTP cache.
 *
 * `ReactDOM.preload` rather than rendering `<link>` elements — React hoists a
 * rendered `<link rel="preload">` into the head *and* leaves the original in
 * place, emitting each hint twice.
 *
 * The hashed filename comes from next.config.ts, resolved at build time. If the
 * charting library is not checked out the value is empty and the hint is
 * skipped, rather than preloading a 404.
 */
const LIBRARY_BUNDLE = process.env.NEXT_PUBLIC_CL_LIBRARY_BUNDLE;
const LOADER = '/charting_library/charting_library.standalone.js';

const ChartingLibraryPreload = ({ preloadBundle = true }: { preloadBundle?: boolean }) => {
  ReactDOM.preload(LOADER, { as: 'script' });
  if (preloadBundle && LIBRARY_BUNDLE) ReactDOM.preload(LIBRARY_BUNDLE, { as: 'script' });
  return null;
};

export default ChartingLibraryPreload;
