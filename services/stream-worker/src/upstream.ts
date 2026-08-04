/**
 * The upstream connections: N Finnhub sockets for US equities, one Binance
 * socket for crypto.
 *
 * The shape of this file is dictated by a measured constraint that Finnhub does
 * not document: **one connection per API key**. Opening a second socket on the
 * same key silently closes the first (code 1006, verified with connections
 * staggered 3s apart). That is why browsers cannot talk to Finnhub directly and
 * why this worker exists at all — it holds the one socket per key and fans out.
 *
 * Crypto goes to Binance's public stream instead of spending Finnhub symbol
 * slots on it: no API key, no connection limit, and running it here rather than
 * in the browser avoids the geo-restrictions that would silently break it for
 * some visitors.
 */
import { shardForSymbol, SYMBOLS_PER_SHARD } from '../../../lib/stream/sharding.ts';

export interface Tick {
  /** The upstream symbol, echoed back so the client can match it. */
  symbol: string;
  price: number;
  /** Trade time, epoch ms. */
  timeMs: number;
}

export type TickHandler = (tick: Tick) => void;

const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

/**
 * How long a connection must stay up before its backoff is considered settled.
 *
 * Resetting the attempt counter the instant a socket opens looks right and is
 * not: a connection that is accepted and then immediately dropped — a rejected
 * key, or Binance closing us for exceeding its 5-messages-per-second control
 * limit — would reset the counter on every attempt and reconnect at the floor
 * forever. Binance explicitly warns that repeatedly disconnected IPs may be
 * banned, so the escalation has to survive a socket that opens before it fails.
 */
const STABLE_AFTER_MS = 30_000;

/**
 * Consecutive failed attempts before the log names the likeliest cause. Set
 * above the couple of retries an ordinary upstream blip produces, so it flags a
 * pattern rather than crying wolf on the first hiccup.
 */
const CHURN_WARN_AFTER = 4;

/** Gap between one Finnhub shard's first connection attempt and the next. */
const SHARD_CONNECT_STAGGER_MS = 300;

/**
 * Symbols per Binance SUBSCRIBE frame.
 *
 * Binance caps a connection at 5 incoming messages per second and 1024 streams,
 * and accepts many streams in one frame's `params` array — so the whole symbol
 * set fits in far fewer frames than the limit allows. Chunked rather than sent
 * as one unbounded frame purely to keep a single message a sane size.
 */
const BINANCE_SYMBOLS_PER_FRAME = 200;

/** Binance's documented maximum streams on a single connection. */
const BINANCE_MAX_STREAMS = 1024;

/** Exponential backoff with jitter, so N shards dropped by one outage don't stampede. */
function backoffMs(attempt: number): number {
  const capped = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);
  return capped / 2 + Math.random() * (capped / 2);
}

/**
 * A reconnecting WebSocket that re-establishes its subscriptions on every open.
 *
 * Shared by both feeds because the lifecycle is identical and only the wire
 * format differs; subclasses supply `url`, `subscribeFrame` and `parse`.
 */
abstract class ReconnectingFeed {
  protected socket: WebSocket | null = null;
  protected readonly symbols = new Set<string>();
  protected connected = false;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  /** Cleared if the socket drops first, so only a connection that lasts resets the backoff. */
  private stableTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Symbol changes awaiting the next coalesced flush.
   *
   * A single browser connection asks for up to `MAX_SYMBOLS_PER_CLIENT` symbols,
   * and index.ts subscribes them in one synchronous loop. Sending a frame per
   * symbol there put 25 control messages on the wire at once — five times
   * Binance's documented limit, which disconnects the connection. Buffering the
   * loop's worth of changes and flushing them once collapses that to one frame.
   */
  private readonly pendingSub = new Set<string>();
  private readonly pendingUnsub = new Set<string>();
  private flushQueued = false;

  protected readonly onTick: TickHandler;
  protected readonly label: string;

  /**
   * Fields are assigned explicitly rather than declared as constructor parameter
   * properties: those emit runtime code, which Node's strip-only TypeScript
   * support rejects. Same constraint as lib/route-cache.ts.
   */
  constructor(onTick: TickHandler, label: string) {
    this.onTick = onTick;
    this.label = label;
  }

  protected abstract url(): string;
  /**
   * The frames needed to (un)subscribe this whole set at once.
   *
   * Plural because the two upstreams differ in exactly this respect: Binance
   * takes many streams in one frame's `params` array, Finnhub takes one symbol
   * per frame. Returning a list lets each feed say how few messages it can do
   * the job in, rather than the caller assuming one message per symbol.
   */
  protected abstract subscribeFrames(symbols: string[]): string[];
  protected abstract unsubscribeFrames(symbols: string[]): string[];
  /** Returns the ticks in a raw message, or an empty array if it carries none. */
  protected abstract parse(raw: string): Tick[];

  connect(): void {
    if (this.closed || this.socket) return;

    const ws = new WebSocket(this.url());
    this.socket = ws;

    ws.addEventListener('open', () => {
      this.connected = true;
      console.log(`[${this.label}] connected (${this.symbols.size} symbols)`);

      // Only a connection that *lasts* clears the backoff. Doing it here would
      // mean a socket that opens and is dropped a moment later — the shape of
      // both a rejected key and a rate-limit disconnect — reconnects at the
      // floor indefinitely instead of backing off. See STABLE_AFTER_MS.
      this.stableTimer = setTimeout(() => {
        this.stableTimer = null;
        this.attempt = 0;
      }, STABLE_AFTER_MS);
      this.stableTimer.unref?.();

      // The far end remembers nothing across a reconnect, so the full set is
      // replayed — batched, because replaying it one frame per symbol is the
      // very burst that gets a connection dropped in the first place.
      this.pendingSub.clear();
      this.pendingUnsub.clear();
      this.flushQueued = false;
      for (const frame of this.subscribeFrames(Array.from(this.symbols))) ws.send(frame);
    });

    ws.addEventListener('message', (event) => {
      try {
        for (const tick of this.parse(String(event.data))) this.onTick(tick);
      } catch {
        /* a malformed frame is not worth tearing the connection down for */
      }
    });

    ws.addEventListener('error', () => {
      // 'close' always follows; reconnect is handled there so it happens once.
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      this.socket = null;
      // Dropped before it ever proved itself, so this attempt does not count as
      // a success and the backoff keeps climbing.
      if (this.stableTimer) { clearTimeout(this.stableTimer); this.stableTimer = null; }
      if (this.closed) return;
      const wait = backoffMs(this.attempt++);
      console.warn(`[${this.label}] disconnected; retrying in ${Math.round(wait)}ms`);

      // Repeated drops with no connection ever reaching STABLE_AFTER_MS is the
      // exact signature of the same credential being used twice — a second
      // worker instance, a local process run against the production key, or a
      // replica count above one. Finnhub allows a single connection per key and
      // silently closes the older one, so the two fight indefinitely and each
      // looks, from its own side, like an ordinary upstream outage. Naming the
      // likely cause here turns an afternoon of confusion into one log line.
      if (this.attempt === CHURN_WARN_AFTER) {
        console.warn(
          `[${this.label}] ${CHURN_WARN_AFTER} disconnects with no stable connection — ` +
          'is another process using this API key? Finnhub allows one connection per key, ' +
          'so a second worker (or more than one replica) will close this one repeatedly.',
        );
      }
      this.timer = setTimeout(() => { this.timer = null; this.connect(); }, wait);
    });
  }

  protected send(frame: string): void {
    if (this.connected && this.socket) {
      try { this.socket.send(frame); } catch { /* the close handler will reconnect */ }
    }
    // When disconnected there is nothing to do: `symbols` is the source of
    // truth and the next 'open' replays all of it.
  }

  /**
   * Sends everything buffered since the last flush, as few frames as the feed
   * allows.
   *
   * Deferred by a microtask rather than sent inline, so a caller subscribing a
   * whole client's symbol list in one synchronous loop produces one batch
   * instead of one frame per symbol. A symbol subscribed and unsubscribed
   * before the flush cancels out and costs no frame at all.
   */
  private flushPending(): void {
    this.flushQueued = false;
    const subs = Array.from(this.pendingSub);
    const unsubs = Array.from(this.pendingUnsub);
    this.pendingSub.clear();
    this.pendingUnsub.clear();

    if (!this.connected || !this.socket) return; // the next 'open' replays from `symbols`
    for (const frame of this.subscribeFrames(subs)) this.send(frame);
    for (const frame of this.unsubscribeFrames(unsubs)) this.send(frame);
  }

  private scheduleFlush(): void {
    if (this.flushQueued) return;
    this.flushQueued = true;
    queueMicrotask(() => this.flushPending());
  }

  subscribe(symbol: string): void {
    if (this.symbols.has(symbol)) return;
    this.symbols.add(symbol);
    // An unsubscribe still sitting in the buffer never reached the far end, so
    // it still holds this symbol: cancelling that is the whole job, and sending
    // a subscribe as well would duplicate a stream it already has.
    if (this.pendingUnsub.delete(symbol)) return;
    this.pendingSub.add(symbol);
    this.scheduleFlush();
  }

  unsubscribe(symbol: string): void {
    if (!this.symbols.delete(symbol)) return;
    // Mirror image: a subscribe that has not gone out yet is simply dropped.
    // Letting it through and then chasing it with an unsubscribe would spend
    // two of Binance's five messages per second to accomplish nothing.
    if (this.pendingSub.delete(symbol)) return;
    this.pendingUnsub.add(symbol);
    this.scheduleFlush();
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.stableTimer) clearTimeout(this.stableTimer);
    this.stableTimer = null;
    this.pendingSub.clear();
    this.pendingUnsub.clear();
    this.flushQueued = false;
    try { this.socket?.close(); } catch { /* already gone */ }
    this.socket = null;
    this.connected = false;
  }

  get isConnected(): boolean { return this.connected; }
  get symbolCount(): number { return this.symbols.size; }
  holds(symbol: string): boolean { return this.symbols.has(symbol); }
}

/** One Finnhub socket, owning one API key and up to 50 symbols. */
class FinnhubShard extends ReconnectingFeed {
  private readonly apiKey: string;

  constructor(apiKey: string, index: number, onTick: TickHandler) {
    super(onTick, `finnhub#${index}`);
    this.apiKey = apiKey;
  }

  protected url(): string {
    return `wss://ws.finnhub.io?token=${encodeURIComponent(this.apiKey)}`;
  }

  // Finnhub's protocol carries exactly one symbol per frame, so batching is not
  // available here. It publishes no per-second control-message limit — only the
  // 50-symbol cap this shard already enforces — so the full set goes at once.
  protected subscribeFrames(symbols: string[]): string[] {
    return symbols.map((symbol) => JSON.stringify({ type: 'subscribe', symbol }));
  }

  protected unsubscribeFrames(symbols: string[]): string[] {
    return symbols.map((symbol) => JSON.stringify({ type: 'unsubscribe', symbol }));
  }

  protected parse(raw: string): Tick[] {
    const msg = JSON.parse(raw);
    if (msg?.type !== 'trade' || !Array.isArray(msg.data)) return [];
    return msg.data.map((t: { s: string; p: number; t: number }) => ({
      symbol: t.s,
      price: t.p,
      timeMs: t.t,
    }));
  }

  get hasCapacity(): boolean { return this.symbols.size < SYMBOLS_PER_SHARD; }
  get freeSlots(): number { return Math.max(0, SYMBOLS_PER_SHARD - this.symbols.size); }
}

/**
 * Binance's public combined stream. No key, no connection cap, and
 * subscriptions are changed in place rather than by reconnecting.
 */
class BinanceFeed extends ReconnectingFeed {
  private frameId = 1;

  constructor(onTick: TickHandler) {
    super(onTick, 'binance');
  }

  protected url(): string { return 'wss://stream.binance.com:9443/ws'; }

  /**
   * One frame per chunk of symbols, not one per symbol.
   *
   * Binance allows 5 incoming messages per second and disconnects a connection
   * that exceeds it — and warns that repeatedly disconnected IPs may be banned.
   * A single client watching a handful of crypto symbols used to blow straight
   * through that on connect, and every reconnect replayed the same burst.
   */
  private frames(method: 'SUBSCRIBE' | 'UNSUBSCRIBE', symbols: string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < symbols.length; i += BINANCE_SYMBOLS_PER_FRAME) {
      out.push(JSON.stringify({
        method,
        params: symbols.slice(i, i + BINANCE_SYMBOLS_PER_FRAME)
          .map((s) => `${s.toLowerCase()}@trade`),
        id: this.frameId++,
      }));
    }
    return out;
  }

  protected subscribeFrames(symbols: string[]): string[] {
    return this.frames('SUBSCRIBE', symbols);
  }

  protected unsubscribeFrames(symbols: string[]): string[] {
    return this.frames('UNSUBSCRIBE', symbols);
  }

  get hasCapacity(): boolean { return this.symbols.size < BINANCE_MAX_STREAMS; }

  protected parse(raw: string): Tick[] {
    const msg = JSON.parse(raw);
    // Acks to SUBSCRIBE/UNSUBSCRIBE carry `result`, not `e`.
    if (msg?.e !== 'trade' || !msg.s) return [];
    const price = Number(msg.p);
    if (!Number.isFinite(price)) return [];
    // Upper-cased on the way out so it matches what `routeSymbol` produced.
    return [{ symbol: String(msg.s).toUpperCase(), price, timeMs: Number(msg.T) }];
  }
}

export interface PoolHealth {
  finnhub: { shard: number; connected: boolean; symbols: number; freeSlots: number }[];
  binance: { connected: boolean; symbols: number; freeSlots: number };
  capacity: {
    equitySlotsTotal: number;
    equitySlotsUsed: number;
    /**
     * Slots on shards that are actually connected — the figure that reflects
     * what can really be streamed. `equitySlotsTotal` only counts configured
     * keys, which overstates capacity whenever a shard is down.
     */
    equitySlotsLive: number;
  };
}

/**
 * Routes symbols to the right feed and shard, and reports capacity.
 *
 * `subscribe` returning false is a normal outcome, not an error: it means every
 * shard that could hold this symbol is full. The caller tells the client, which
 * stays on its 60-second poll.
 */
export class UpstreamPool {
  private readonly shards: FinnhubShard[];
  private readonly binance: BinanceFeed;
  /**
   * Which shard each equity symbol actually landed on.
   *
   * Required because a symbol may not be on its hashed shard: when that one is
   * full it overflows to any shard with room (see `subscribe`). Re-deriving the
   * shard from the hash on the way out would then unsubscribe from a connection
   * that never held the symbol, leaking the real slot for the process's
   * lifetime — the hash tells you where a symbol *prefers* to sit, not where it
   * is.
   */
  private readonly placement = new Map<string, FinnhubShard>();
  /** Pending staggered first-connects, so `stop()` can cancel ones not yet fired. */
  private readonly startupTimers: ReturnType<typeof setTimeout>[] = [];

  constructor(apiKeys: string[], onTick: TickHandler) {
    this.shards = apiKeys.map((key, i) => new FinnhubShard(key, i, onTick));
    this.binance = new BinanceFeed(onTick);
  }

  /**
   * Finnhub shards connect staggered, not in the same synchronous loop.
   *
   * Observed running this with 3 keys: on repeated restarts, exactly one shard
   * would fail to establish while the other two connected cleanly — but *which*
   * shard varied between restarts. A key that is wrong fails at the same index
   * every time; a key that only sometimes loses a race does not. Three
   * WebSocket handshakes launched to the same upstream in the same instant,
   * from the same container IP, is exactly the kind of burst a gateway might
   * quietly drop one of — so launching them a beat apart removes the burst
   * regardless of whether that guess is the actual cause. Each shard's own
   * reconnect/backoff still applies afterward either way.
   */
  start(): void {
    this.shards.forEach((shard, i) => {
      if (i === 0) { shard.connect(); return; }
      const timer = setTimeout(() => shard.connect(), i * SHARD_CONNECT_STAGGER_MS);
      timer.unref?.();
      this.startupTimers.push(timer);
    });
    this.binance.connect();
  }

  stop(): void {
    for (const timer of this.startupTimers) clearTimeout(timer);
    this.startupTimers.length = 0;
    for (const s of this.shards) s.close();
    this.binance.close();
  }

  /** @returns false when there is no capacity for this symbol. */
  subscribe(symbol: string, feed: 'finnhub' | 'binance'): boolean {
    if (feed === 'binance') {
      // Already held: idempotent, and must not be refused at the cap or an
      // existing subscription would start reporting itself as rejected.
      if (!this.binance.holds(symbol) && !this.binance.hasCapacity) return false;
      this.binance.subscribe(symbol);
      return true;
    }

    // Already placed: idempotent, and it must keep whichever shard it is on.
    const held = this.placement.get(symbol);
    if (held) {
      held.subscribe(symbol);
      return true;
    }

    const preferred = this.shardFor(symbol);
    if (!preferred) return false; // no keys configured at all

    // A shard that is not connected cannot deliver a tick, however many free
    // slots it reports. Measured in production: Finnhub accepts only a couple
    // of simultaneous connections from one host regardless of how many keys are
    // configured, so with 5 keys three shards sit permanently down — and
    // placing a symbol on one of those is a chart that silently never updates,
    // which is worse than an honest rejection the client can fall back from.
    // Connected shards are therefore tried first, in preference order.
    if (preferred.isConnected && preferred.hasCapacity) {
      preferred.subscribe(symbol);
      this.placement.set(symbol, preferred);
      return true;
    }
    const live = this.shards.find((s) => s.isConnected && s.hasCapacity);
    if (live) {
      live.subscribe(symbol);
      this.placement.set(symbol, live);
      return true;
    }
    // Nothing live has room. Fall through to the capacity-only placement below,
    // which keeps a symbol assigned to a shard that is merely reconnecting — it
    // replays its subscriptions on the next open, so this is a delay, not a
    // silent drop.

    // Hashing spreads symbols evenly *on average*, not exactly, so with several
    // keys one shard fills while others still have room, and refusing there —
    // what re-deriving the hash and stopping did — strands slots that were paid
    // for. The effect is modest, not catastrophic: measured across 3 shards, one
    // 150-symbol set lands [52, 49, 49], so the hash alone places 148 and
    // refuses the last 2. The size of the shortfall is luck of the draw with the
    // particular symbols; this makes reaching the full capacity deterministic
    // instead. The hash stays the preference, since a stable home costs nothing
    // when there is no pressure; the fallback only engages once there is.
    const shard = preferred.hasCapacity
      ? preferred
      : this.shards.find((s) => s.hasCapacity);
    if (!shard) return false; // genuinely out of equity slots everywhere

    shard.subscribe(symbol);
    this.placement.set(symbol, shard);
    return true;
  }

  unsubscribe(symbol: string, feed: 'finnhub' | 'binance'): void {
    if (feed === 'binance') return this.binance.unsubscribe(symbol);

    const shard = this.placement.get(symbol);
    if (!shard) return;
    shard.unsubscribe(symbol);
    this.placement.delete(symbol);
  }

  private shardFor(symbol: string): FinnhubShard | null {
    const index = shardForSymbol(symbol, this.shards.length);
    return index < 0 ? null : this.shards[index];
  }

  health(): PoolHealth {
    const used = this.shards.reduce((n, s) => n + s.symbolCount, 0);
    return {
      finnhub: this.shards.map((s, i) => ({
        shard: i,
        connected: s.isConnected,
        symbols: s.symbolCount,
        freeSlots: s.freeSlots,
      })),
      binance: {
        connected: this.binance.isConnected,
        symbols: this.binance.symbolCount,
        freeSlots: Math.max(0, BINANCE_MAX_STREAMS - this.binance.symbolCount),
      },
      capacity: {
        equitySlotsTotal: this.shards.length * SYMBOLS_PER_SHARD,
        equitySlotsUsed: used,
        equitySlotsLive: this.shards.filter((s) => s.isConnected).length * SYMBOLS_PER_SHARD,
      },
    };
  }
}
