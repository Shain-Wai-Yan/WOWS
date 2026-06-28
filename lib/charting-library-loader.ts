'use client';

/**
 * Single source of truth for loading the self-hosted TradingView Advanced Charts
 * library (`charting_library.standalone.js`). Injects the script at most once per
 * page session and exposes `window.TradingView`. Multiple chart components can call
 * this concurrently and share the same in-flight promise.
 */

const LIBRARY_SRC = '/charting_library/charting_library.standalone.js';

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
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${LIBRARY_SRC}"]`
    );

    const onLoad = () => {
      isLoaded = true;
      resolve();
    };
    const onError = () => {
      // Allow a later retry by clearing the cached promise.
      loadingPromise = null;
      reject(new Error('Failed to load TradingView charting library'));
    };

    if (existing) {
      existing.addEventListener('load', onLoad, { once: true });
      existing.addEventListener('error', onError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = LIBRARY_SRC;
    script.type = 'text/javascript';
    script.async = true;
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.head.appendChild(script);
  });

  return loadingPromise;
}
