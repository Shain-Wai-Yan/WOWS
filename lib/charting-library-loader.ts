'use client';

/**
 * Single source of truth for loading the self-hosted TradingView Advanced Charts
 * library (`charting_library.standalone.js`). Injects the script at most once per
 * page session and exposes `window.TradingView`. Multiple chart components can call
 * this concurrently and share the same in-flight promise.
 */

const LIBRARY_SRC = '/charting_library/charting_library.standalone.js';
const LOAD_TIMEOUT_MS = 20_000;

let isLoaded = false;
let loadingPromise: Promise<void> | null = null;

export function loadChartingLibrary(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Charting library can only load in the browser'));
  }

  // Already available (loaded earlier, or script present from a prior mount).
  if (isLoaded || (window as { TradingView?: { widget?: unknown } }).TradingView?.widget) {
    isLoaded = true;
    return Promise.resolve();
  }

  if (loadingPromise) return loadingPromise;

  loadingPromise = new Promise<void>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${LIBRARY_SRC}"]`
    );

    // A prior failed/invalid load must not be reused: load/error events do not
    // fire a second time when listeners are attached to an already-settled tag.
    if (
      script
      && (script.dataset.wowsChartLoad === 'failed' || script.dataset.wowsChartLoad === 'loaded')
    ) {
      script.remove();
      script = null;
    }

    const target = script ?? document.createElement('script');
    let timeout = 0;

    const cleanup = () => {
      window.clearTimeout(timeout);
      target.removeEventListener('load', onLoad);
      target.removeEventListener('error', onError);
    };

    const onLoad = () => {
      cleanup();
      if (!(window as { TradingView?: { widget?: unknown } }).TradingView?.widget) {
        target.dataset.wowsChartLoad = 'failed';
        target.remove();
        loadingPromise = null;
        reject(new Error('TradingView loaded without exposing its widget API'));
        return;
      }
      target.dataset.wowsChartLoad = 'loaded';
      isLoaded = true;
      resolve();
    };
    const onError = () => {
      cleanup();
      target.dataset.wowsChartLoad = 'failed';
      target.remove();
      // Allow a later retry by clearing the cached promise.
      loadingPromise = null;
      reject(new Error('Failed to load TradingView charting library'));
    };

    target.addEventListener('load', onLoad, { once: true });
    target.addEventListener('error', onError, { once: true });
    timeout = window.setTimeout(() => {
      cleanup();
      target.dataset.wowsChartLoad = 'failed';
      target.remove();
      loadingPromise = null;
      reject(new Error('Timed out loading TradingView charting library'));
    }, LOAD_TIMEOUT_MS);

    if (!script) {
      target.src = LIBRARY_SRC;
      target.type = 'text/javascript';
      target.async = true;
      target.dataset.wowsChartLoad = 'loading';
      document.head.appendChild(target);
    }
  });

  return loadingPromise;
}
