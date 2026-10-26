import { DEFAULT_REFRESH_FLOOR_MS, shouldPoll } from "./poll-schedule.ts";

/** One polling lifecycle owns its own abort controller and completion guards. */
export function createJsonPoller<T>({ url, intervalMs, onData, onError, hidden, now = Date.now, fetcher = fetch }: {
  url: string;
  intervalMs: number;
  onData: (data: T) => void;
  onError: (error: string) => void;
  hidden: () => boolean;
  now?: () => number;
  fetcher?: typeof fetch;
}) {
  let disposed = false;
  let controller: AbortController | null = null;
  let lastPollAt = 0;
  return {
    async run(fromVisibility = false) {
      if (disposed || controller || !shouldPoll({ hidden: hidden(), now: now(), lastPollAt, fromVisibility, refreshFloorMs: Math.min(DEFAULT_REFRESH_FLOOR_MS, intervalMs) })) return;
      const request = new AbortController();
      controller = request;
      lastPollAt = now();
      try {
        const response = await fetcher(url, { signal: request.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json() as T;
        if (!disposed) onData(data);
      } catch (error) {
        if (!disposed && !request.signal.aborted) onError(error instanceof Error ? error.message : "request failed");
      } finally {
        if (controller === request) controller = null;
      }
    },
    dispose() { disposed = true; controller?.abort(); controller = null; },
  };
}
