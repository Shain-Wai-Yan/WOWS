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
  protected abstract subscribeFrame(symbol: string): string;
  protected abstract unsubscribeFrame(symbol: string): string;
  /** Returns the ticks in a raw message, or an empty array if it carries none. */
  protected abstract parse(raw: string): Tick[];

  connect(): void {
    if (this.closed || this.socket) return;

    const ws = new WebSocket(this.url());
    this.socket = ws;

    ws.addEventListener('open', () => {
      this.connected = true;
      this.attempt = 0;
      console.log(`[${this.label}] connected (${this.symbols.size} symbols)`);
      // Re-subscribe everything: the far end remembers nothing across a reconnect.
      for (const s of this.symbols) ws.send(this.subscribeFrame(s));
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
      if (this.closed) return;
      const wait = backoffMs(this.attempt++);
      console.warn(`[${this.label}] disconnected; retrying in ${Math.round(wait)}ms`);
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

  subscribe(symbol: string): void {
    if (this.symbols.has(symbol)) return;
    this.symbols.add(symbol);
    this.send(this.subscribeFrame(symbol));
  }

  unsubscribe(symbol: string): void {
    if (!this.symbols.delete(symbol)) return;
    this.send(this.unsubscribeFrame(symbol));
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try { this.socket?.close(); } catch { /* already gone */ }
    this.socket = null;
    this.connected = false;
  }

  get isConnected(): boolean { return this.connected; }
  get symbolCount(): number { return this.symbols.size; }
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

  protected subscribeFrame(symbol: string): string {
    return JSON.stringify({ type: 'subscribe', symbol });
  }

  protected unsubscribeFrame(symbol: string): string {
    return JSON.stringify({ type: 'unsubscribe', symbol });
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

  protected subscribeFrame(symbol: string): string {
    return JSON.stringify({
      method: 'SUBSCRIBE',
      params: [`${symbol.toLowerCase()}@trade`],
      id: this.frameId++,
    });
  }

  protected unsubscribeFrame(symbol: string): string {
    return JSON.stringify({
      method: 'UNSUBSCRIBE',
      params: [`${symbol.toLowerCase()}@trade`],
      id: this.frameId++,
    });
  }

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
  binance: { connected: boolean; symbols: number };
  capacity: { equitySlotsTotal: number; equitySlotsUsed: number };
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

  constructor(apiKeys: string[], onTick: TickHandler) {
    this.shards = apiKeys.map((key, i) => new FinnhubShard(key, i, onTick));
    this.binance = new BinanceFeed(onTick);
  }

  start(): void {
    for (const s of this.shards) s.connect();
    this.binance.connect();
  }

  stop(): void {
    for (const s of this.shards) s.close();
    this.binance.close();
  }

  /** @returns false when there is no capacity for this symbol. */
  subscribe(symbol: string, feed: 'finnhub' | 'binance'): boolean {
    if (feed === 'binance') {
      this.binance.subscribe(symbol);
      return true;
    }

    const shard = this.shardFor(symbol);
    if (!shard || !shard.hasCapacity) return false;
    shard.subscribe(symbol);
    return true;
  }

  unsubscribe(symbol: string, feed: 'finnhub' | 'binance'): void {
    if (feed === 'binance') return this.binance.unsubscribe(symbol);
    this.shardFor(symbol)?.unsubscribe(symbol);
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
      binance: { connected: this.binance.isConnected, symbols: this.binance.symbolCount },
      capacity: {
        equitySlotsTotal: this.shards.length * SYMBOLS_PER_SHARD,
        equitySlotsUsed: used,
      },
    };
  }
}
