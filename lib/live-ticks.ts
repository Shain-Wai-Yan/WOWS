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
/**
 * Backoff for a worker confirmed down — `readyState === CLOSED`, meaning the
 * browser itself gave up rather than merely being mid-retry. The first retry is
 * fast because the common case reaching this path is one bad handshake, not a
 * truly dead worker; the ramp exists to protect a genuinely down worker from
 * being hammered by repeated *consecutive* failures, not to punish the first one.
 */
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 60_000;

function streamUrl(): string {
  return (process.env.NEXT_PUBLIC_STREAM_URL ?? '').replace(/\/$/, '');
}

function streamToken(): string {
  return process.env.NEXT_PUBLIC_STREAM_TOKEN ?? '';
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
  /**
   * Upstream symbols the worker actually gave a connection slot, as of the
   * last `ready` event.
   *
   * `streaming` above answers "is the shared connection carrying *anything*
   * live" — true the moment one symbol on the whole page is accepted, which a
   * crypto pane satisfies forever. A grid mixing AAPL and BTCUSD would show
   * the header badge as permanently "Live" on that flag alone, including for
   * the AAPL pane specifically, which is not what the badge claims to say.
   * This tracks acceptance per symbol so a caller can ask about the one it
   * actually has on screen.
   */
  private readonly acceptedSymbols = new Set<string>();
  private readonly acceptedChangeListeners = new Set<() => void>();

  /** True while a connection is open and carrying at least one accepted symbol. */
  get isStreaming(): boolean { return this.streaming; }

  /** Whether this specific upstream symbol currently has a connection slot.
   *  Not a guarantee a tick has arrived recently — see the note on
   *  `hooks/useLiveSymbolStatus.ts` for why that distinction matters. */
  isSymbolAccepted(upstreamSymbol: string): boolean {
    return this.acceptedSymbols.has(upstreamSymbol);
  }

  /** Fires whenever the accepted set changes — a (re)connect settling, or the
   *  connection dropping. Callers re-derive their own symbol's membership
   *  rather than being told what changed, since the set is rarely large. */
  onAcceptedChange(listener: () => void): () => void {
    this.acceptedChangeListeners.add(listener);
    return () => { this.acceptedChangeListeners.delete(listener); };
  }

  private setAccepted(symbols: string[]): void {
    this.acceptedSymbols.clear();
    for (const s of symbols) this.acceptedSymbols.add(s);
    for (const l of this.acceptedChangeListeners) l();
  }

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

    const params = new URLSearchParams({ symbols: wanted });
    const token = streamToken();
    if (token) params.set('access_token', token);
    const url = `${streamUrl()}/stream?${params.toString()}`;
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

    source.addEventListener('open', () => {
      // A successful (re)connection, whether the browser's own native retry
      // got us here or our manual one did. Reset here rather than only on
      // `ready` so a connection that opens but is slow to get its first server
      // frame doesn't sit on a stale, escalated backoff in the meantime.
      this.attempt = 0;
    });

    source.addEventListener('ready', (event) => {
      try {
        const { accepted } = JSON.parse((event as MessageEvent).data);
        const list: string[] = Array.isArray(accepted) ? accepted : [];
        // Accepted-but-empty means every symbol was unsupported or the worker
        // is out of slots. The connection is up but nothing will arrive, and
        // the badge must not claim otherwise.
        this.setStreaming(list.length > 0);
        this.setAccepted(list);
      } catch { /* keep the connection; ticks are what matter */ }
    });

    source.addEventListener('ticks', (event) => {
      // The worker sends one frame per flush cycle per connection, carrying
      // every symbol that changed — not one frame per symbol. It cost nothing
      // when this connection only ever held one chart's symbol, and it stops
      // a busy watchlist from turning into a frame (and a dispatch) per symbol
      // per flush. See services/stream-worker/src/index.ts's `flush`.
      let ticks: LiveTick[];
      try {
        ticks = JSON.parse((event as MessageEvent).data);
        if (!Array.isArray(ticks)) return;
      } catch {
        return;
      }
      for (const tick of ticks) {
        const set = this.listeners.get(tick.symbol);
        if (!set) continue;
        for (const listener of set) {
          // One misbehaving chart must not stop the others being updated.
          try { listener(tick); } catch { /* ignore */ }
        }
      }
    });

    source.addEventListener('error', () => {
      if (this.source !== source) return;
      this.setStreaming(false);

      // `readyState === CONNECTING` means the browser is already retrying this
      // exact connection on its own — natively, typically within a few
      // seconds, with no application code involved. Stepping in here would
      // only make things slower: it would tear down a connection already on
      // its way back up and replace a fast native retry with our much more
      // conservative backoff. This was the actual cause of the 45-second wait
      // reported in production — every transient hiccup, including the first
      // connection to a container that had not taken a request in a while, hit
      // this handler and got the full manual treatment.
      //
      // The browser only reaches `CLOSED` on its own for a *fatal* response —
      // a non-2xx status or the wrong content type — which it will never
      // retry itself. That, and that alone, is when manual reconnection is
      // actually needed.
      if (source.readyState !== EventSource.CLOSED) return;

      this.disconnect();

      // First retry is fast: the common path reaching here is one bad
      // handshake, not a genuinely dead worker. The ramp exists to protect a
      // truly down worker from being hammered by repeated *consecutive*
      // failures — `open` resets `attempt`, so a single blip never inherits
      // yesterday's backoff either.
      const wait = Math.min(RETRY_FIRST_MS * 2 ** this.attempt++, RETRY_MAX_MS);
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
    // Nothing is accepted by a connection that no longer exists — a symbol
    // must not keep reading as "live" while the worker is unreachable.
    if (this.acceptedSymbols.size > 0) this.setAccepted([]);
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
    this.acceptedChangeListeners.clear();
  }
}

/** The one instance every chart on the page shares. */
export const liveTicks = new LiveTickSource();
