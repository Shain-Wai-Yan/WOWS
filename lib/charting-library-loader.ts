'use client';

/**
 * Single source of truth for loading the self-hosted TradingView Advanced Charts
 * library (`charting_library.standalone.js`). Shares one script request at a time
 * and checks `window.TradingView.widget` for readiness. Concurrent chart panes
 * share the same promise, including one fresh request after a failed attempt.
 */

const LIBRARY_SRC = '/charting_library/charting_library.standalone.js';
const LOAD_TIMEOUT_MS = 20_000;

let loadingPromise: Promise<void> | null = null;

function widgetAvailable(): boolean {
  return typeof (window as { TradingView?: { widget?: unknown } }).TradingView?.widget === 'function';
}

function loadAttempt(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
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
    let readinessPoll = 0;
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timeout);
      window.clearInterval(readinessPoll);
      target.removeEventListener('load', onLoad);
      target.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      target.dataset.wowsChartLoad = 'loaded';
      resolve();
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      target.dataset.wowsChartLoad = 'failed';
      target.remove();
      reject(new Error(message));
    };

    const onLoad = () => {
      if (widgetAvailable()) succeed();
      else fail('TradingView loaded without exposing its widget API');
    };
    const onError = () => {
      if (widgetAvailable()) succeed();
      else fail('Failed to load TradingView charting library');
    };
    const armTimeout = () => {
      window.clearTimeout(timeout);
      if (document.visibilityState === 'hidden') return;
      timeout = window.setTimeout(() => {
        // A settled script's event may have fired before we adopted it (for
        // example after HMR). The API is the source of truth, not the event.
        if (widgetAvailable()) succeed();
        else if (document.visibilityState === 'hidden') armTimeout();
        else fail('Timed out loading TradingView charting library');
      }, LOAD_TIMEOUT_MS);
    };
    const onVisibilityChange = () => {
      if (widgetAvailable()) succeed();
      else armTimeout();
    };

    target.addEventListener('load', onLoad, { once: true });
    target.addEventListener('error', onError, { once: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    // Handles a missed load event without waiting for the full deadline.
    readinessPoll = window.setInterval(() => {
      if (widgetAvailable()) succeed();
    }, 250);
    armTimeout();

    if (!script) {
      target.src = LIBRARY_SRC;
      target.type = 'text/javascript';
      target.async = true;
      target.dataset.wowsChartLoad = 'loading';
      document.head.appendChild(target);
    }
  });
}

export function loadChartingLibrary(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Charting library can only load in the browser'));
  }

  if (widgetAvailable()) return Promise.resolve();
  if (loadingPromise) return loadingPromise;

  // Clear successful promises too: HMR or another integration can replace the
  // global later, so a historical success must not bypass the API check.
  const pending = loadAttempt().catch(() => {
    if (widgetAvailable()) return;
    return loadAttempt();
  });
  loadingPromise = pending;
  void pending.then(
    () => { if (loadingPromise === pending) loadingPromise = null; },
    () => { if (loadingPromise === pending) loadingPromise = null; },
  );

  return pending;
}
