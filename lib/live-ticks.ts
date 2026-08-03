/**
 * The browser's single connection to the live-tick worker.
 *
 * A **module singleton**, and that is the whole point. Every chart builds its
 * own `UDFDatafeed` (three call sites: AdvancedChart, AdvancedStockChart and
 * useTradingViewWidget), and /stocks/[symbol] renders two charts of the same
 * symbol side by side. A per-datafeed connection would therefore open two
 * streams for one ticker on a single page load and spend two of the worker's
 * symbol slots on it. Refcounting here collapses all of that into one
 * EventSource carrying the union of what is on screen.
 *
 * The feature is entirely optional: with NEXT_PUBLIC_STREAM_URL unset nothing
 * here ever connects, and every chart behaves exactly as it did before — the
 * 60-second poll in lib/udf-datafeed.ts remains the baseline in all cases.
 */
import { routeSymbol } from './stream/symbols.ts';

export interface LiveTick {
  /** Upstream symbol spelling, matching what `routeSymbol` produces. */
  symbol: string;
  price: number;
  timeMs: number;
}

export type TickListener = (tick: LiveTick) => void;

/**
 * Symbol-set changes reconnect the EventSource, so they are coalesced: switching
 * charts fires several subscribe/unsubscribe pairs in a single tick of work and
 * only the settled result is worth a connection.
 */
const RECONNECT_DEBOUNCE_MS = 250;
/** Backoff bounds for a worker that is down, asleep, or cold-starting. */
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 60_000;

function streamUrl(): string {
  return (process.env.NEXT_PUBLIC_STREAM_URL ?? '').replace(/\/$/, '');
}

export class LiveTickSource {
  /** upstream symbol → listeners. Its keys are exactly what we subscribe to. */
  private readonly listeners = new Map<string, Set<TickListener>>();
  private source: EventSource | null = null;
  /** The symbol set the open connection was built for, to detect no-op rebuilds. */
  private connectedFor = '';
  private debounce: ReturnType<typeof setTimeout> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private streaming = false;
  private readonly statusListeners = new Set<(streaming: boolean) => void>();

  /** True while a connection is open and carrying at least one accepted symbol. */
  get isStreaming(): boolean { return this.streaming; }

  /** Whether the feature is configured at all. */
  get isEnabled(): boolean {
    return typeof window !== 'undefined' && streamUrl() !== '';
  }

  /**
   * Subscribes to a chart symbol.
   *
   * @returns an unsubscribe function. Safe to call for a symbol with no live
   *   feed (an international listing, an index) — it simply never fires, and
   *   costs no connection.
   */
  subscribe(chartSymbol: string, listener: TickListener): () => void {
    const route = routeSymbol(chartSymbol);
    if (route.feed === 'none' || !this.isEnabled) return () => {};

    const key = route.upstream;
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    this.scheduleReconnect();

    let released = false;
    return () => {
      // Guard against a double call: the datafeed's own teardown can race
      // React's, and the second release must not free someone else's slot.
      if (released) return;
      released = true;

      const current = this.listeners.get(key);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) this.listeners.delete(key);
      this.scheduleReconnect();
    };
  }

  /** Notifies when the stream starts or stops carrying data, for the Live badge. */
  onStatusChange(listener: (streaming: boolean) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.streaming);
    return () => { this.statusListeners.delete(listener); };
  }

  private setStreaming(next: boolean): void {
    if (this.streaming === next) return;
    this.streaming = next;
    for (const l of this.statusListeners) l(next);
  }

  private scheduleReconnect(): void {
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.debounce = null;
      this.connect();
    }, RECONNECT_DEBOUNCE_MS);
  }

  private connect(): void {
    const symbols = Array.from(this.listeners.keys()).sort();
    const wanted = symbols.join(',');

    // Nothing on screen wants ticks — drop the connection rather than holding
    // the worker's slots for charts that have gone.
    if (symbols.length === 0) {
      this.disconnect();
      return;
    }

    // The open connection already covers exactly this set.
    if (this.source && this.connectedFor === wanted) return;

    this.disconnect();
    this.connectedFor = wanted;

    const url = `${streamUrl()}/stream?symbols=${encodeURIComponent(wanted)}`;
    let source: EventSource;
    try {
      source = new EventSource(url);
    } catch {
      // A malformed NEXT_PUBLIC_STREAM_URL should degrade to poll-only, not
      // throw inside a chart's subscribeBars.
      this.connectedFor = '';
      return;
    }
    this.source = source;

    source.addEventListener('ready', (event) => {
      try {
        const { accepted } = JSON.parse((event as MessageEvent).data);
        // Accepted-but-empty means every symbol was unsupported or the worker
        // is out of slots. The connection is up but nothing will arrive, and
        // the badge must not claim otherwise.
        this.setStreaming(Array.isArray(accepted) && accepted.length > 0);
        this.attempt = 0;
      } catch { /* keep the connection; ticks are what matter */ }
    });

    source.addEventListener('tick', (event) => {
      let tick: LiveTick;
      try {
        tick = JSON.parse((event as MessageEvent).data);
      } catch {
        return;
      }
      const set = this.listeners.get(tick.symbol);
      if (!set) return;
      for (const listener of set) {
        // One misbehaving chart must not stop the others being updated.
        try { listener(tick); } catch { /* ignore */ }
      }
    });

    source.addEventListener('error', () => {
      // EventSource retries by itself, but not when the server is unreachable
      // outright — and on a free tier that is the common case (a cold start can
      // take the better part of a minute). Back off and rebuild explicitly.
      this.setStreaming(false);
      if (this.source !== source) return;
      this.disconnect();

      const wait = Math.min(RETRY_BASE_MS * 2 ** this.attempt++, RETRY_MAX_MS);
      if (this.retry) clearTimeout(this.retry);
      this.retry = setTimeout(() => {
        this.retry = null;
        if (this.listeners.size > 0) this.connect();
      }, wait);
    });
  }

  private disconnect(): void {
    if (this.source) {
      try { this.source.close(); } catch { /* already closed */ }
      this.source = null;
    }
    this.connectedFor = '';
    this.setStreaming(false);
  }

  /** Tears everything down. Exists for tests; the singleton lives for the page's lifetime. */
  destroy(): void {
    if (this.debounce) clearTimeout(this.debounce);
    if (this.retry) clearTimeout(this.retry);
    this.debounce = null;
    this.retry = null;
    this.attempt = 0;
    this.listeners.clear();
    this.disconnect();
    this.statusListeners.clear();
  }
}

/** The one instance every chart on the page shares. */
export const liveTicks = new LiveTickSource();
