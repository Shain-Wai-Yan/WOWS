'use client';

import { useEffect, useRef, useState } from 'react';
import { shouldPoll, DEFAULT_REFRESH_FLOOR_MS } from '@/lib/poll-schedule';

interface PolledJson<T> {
  data: T | null;
  /** True until the first request settles, either way. */
  loading: boolean;
  error: string | null;
}

/**
 * Fetches JSON on an interval, with the same discipline as the chart datafeed.
 *
 * - Pauses entirely while the tab is hidden, so a backgrounded tab stops spending
 *   upstream quota. These endpoints are backed by free-tier APIs.
 * - Catches up once when the tab regains focus, rather than leaving stale figures
 *   on screen for the remainder of the interval.
 * - Aborts the in-flight request on unmount, and never sets state afterwards.
 * - Skips a tick while a request is still open instead of cancelling it, so a slow
 *   connection still completes rather than restarting forever.
 *
 * @param url Endpoint to poll. Changing it restarts the cycle.
 * @param intervalMs Delay between scheduled polls.
 * @param enabled Set false to hold off entirely.
 */
export function usePolledJson<T>(
  url: string,
  intervalMs: number,
  enabled = true,
): PolledJson<T> {
  const [state, setState] = useState<PolledJson<T>>({ data: null, loading: true, error: null });

  const controllerRef = useRef<AbortController | null>(null);
  const lastPollAtRef = useRef(0);
  const aliveRef = useRef(true);

  useEffect(() => {
    if (!enabled) return;

    aliveRef.current = true;

    const run = (fromVisibility: boolean) => {
      if (!aliveRef.current) return;

      const hidden = typeof document !== 'undefined' && document.hidden;
      if (!shouldPoll({
        hidden,
        lastPollAt: lastPollAtRef.current,
        now: Date.now(),
        fromVisibility,
        refreshFloorMs: Math.min(DEFAULT_REFRESH_FLOOR_MS, intervalMs),
      })) return;

      // A request is still open — let it finish rather than restarting it.
      if (controllerRef.current) return;

      lastPollAtRef.current = Date.now();
      const controller = new AbortController();
      controllerRef.current = controller;

      const release = () => {
        if (controllerRef.current === controller) controllerRef.current = null;
      };

      fetch(url, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((json) => {
          release();
          if (!aliveRef.current) return;
          setState({ data: json as T, loading: false, error: null });
        })
        .catch((e: unknown) => {
          release();
          if (!aliveRef.current || (e instanceof Error && e.name === 'AbortError')) return;
          // Keep the last good payload on screen; a transient failure should not
          // blank the widget.
          setState((prev) => ({
            data: prev.data,
            loading: false,
            error: e instanceof Error ? e.message : 'request failed',
          }));
        });
    };

    run(false);
    const interval = setInterval(() => run(false), intervalMs);

    const onVisibility = () => { if (!document.hidden) run(true); };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      aliveRef.current = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [url, intervalMs, enabled]);

  return state;
}
