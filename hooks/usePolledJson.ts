'use client';

import { useEffect, useState } from 'react';
import { createJsonPoller } from '@/lib/json-poller';

interface PolledJson<T> {
  data: T | null;
  /** True until the first request settles, either way. */
  loading: boolean;
  error: string | null;
}

/** Pauses while disabled/backgrounded, catches up on visibility, and never overlaps requests. */
export function usePolledJson<T>(url: string, intervalMs: number, enabled = true): PolledJson<T> {
  // Tag payloads with their URL: switching instruments must never show the previous one's data.
  const [state, setState] = useState<PolledJson<T> & { url: string }>({ url, data: null, loading: true, error: null });
  const delay = Number.isFinite(intervalMs) ? Math.max(1000, intervalMs) : 60_000;
  useEffect(() => {
    if (!enabled) return;
    const poller = createJsonPoller<T>({
      url, intervalMs: delay, hidden: () => document.hidden,
      onData: (data) => setState({ url, data, loading: false, error: null }),
      onError: (error) => setState((previous) => ({ url, data: previous.url === url ? previous.data : null, loading: false, error })),
    });
    void poller.run();
    const timer = window.setInterval(() => { void poller.run(); }, delay);
    const onVisibility = () => { if (!document.hidden) void poller.run(true); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      poller.dispose();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [url, delay, enabled]);
  if (state.url !== url) return { data: null, loading: enabled, error: null };
  return { data: state.data, loading: state.loading && enabled, error: state.error };
}
