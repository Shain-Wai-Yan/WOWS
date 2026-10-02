/**
 * CcxtVenueRuntime: Unified CCXT Pro WebSocket execution engine for WOWS.
 *
 * Encapsulates all exchange WebSocket protocols, connection lifecycle,
 * capability probing, and data normalization.
 *
 * CRITICAL RULE:
 * Exchange and CCXT quirks terminate here.
 * Only normalized WOWS types (Trade, Ticker, OrderBook, Candle) exit this layer.
 */

import type {
  CryptoVenue,
  CryptoMarketAdapter,
  Trade,
  Ticker,
  OrderBook,
  Candle,
  MarketCapabilities,
  ConnectionState,
  Unsubscribe,
} from './types.ts';
import type { Exchange, Market, OrderBook as CcxtOrderBook, OHLCV, Ticker as CcxtTicker, Trade as CcxtTrade } from 'ccxt';
import { CRYPTO_VENUES, isBrowserMarketDataRestricted, isCryptoVenue } from './types.ts';
import { SubscriptionManager } from './subscription-manager.ts';
import { ConnectionStateMachine } from './connection-state.ts';
import { resolveMarket, synthesizeMarketSeed } from './market-resolver.ts';
import { ReconnectSupervisor } from './reconnect-supervisor.ts';
import { installCcxtBrowserWebSocketCompat } from './ccxt-browser-compat.ts';

/** Bounded deduplication buffer size per trade subscription */
const RECENT_TRADE_IDS_LIMIT = 500;

/** Grace period before closing an idle exchange instance when 0 subscribers remain */
const EXCHANGE_IDLE_GRACE_MS = 30_000;

/** Avoid repeated venue-wide socket resets when several streams fail together. */
const MIN_SOCKET_RESET_INTERVAL_MS = 15_000;

/** Geo blocks should not hammer an endpoint that has already rejected this region. */
const GEO_BLOCK_RETRY_MS = 5 * 60_000;

/** Re-probe unavailable markets occasionally so newly listed coins can recover. */
const UNSUPPORTED_PAIR_RETRY_MS = 15 * 60_000;

export function isGeoRestrictionMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('451') ||
    normalized.includes('legal reasons') ||
    /restricted (?:location|country|jurisdiction|region)/.test(normalized) ||
    /(?:location|country|jurisdiction|region).{0,30}(?:blocked|restricted|unavailable)/.test(normalized)
  );
}

/**
 * Some public exchange endpoints return only a generic firewall response for
 * region/IP restrictions. Keep that interpretation venue-scoped so an auth
 * failure or ordinary HTTP 403 elsewhere is not mislabeled as a geo block.
 */
export function isVenueAccessRestriction(venue: CryptoVenue, message: string): boolean {
  if (isGeoRestrictionMessage(message)) return true;
  if (venue !== 'cryptocom') return false;

  const normalized = message.toLowerCase();
  return (
    normalized.includes('cloudflare ray id') &&
    normalized.includes('you have been blocked')
  );
}

function isNetworkConnectionError(error: unknown): boolean {
  const name = (error as Error | undefined)?.name ?? '';
  const message = error instanceof Error ? error.message : String(error);
  return (
    name === 'NetworkError' ||
    /(?:websocket|network|connection).{0,40}(?:failed|closed|refused|error)/i.test(message) ||
    /unexpected server response/i.test(message)
  );
}

export function isUnsupportedPairError(error: unknown): boolean {
  const name = (error as Error | undefined)?.name ?? '';
  const message = error instanceof Error ? error.message : String(error);
  return (
    name === 'BadSymbol' ||
    /does not have market symbol/i.test(message) ||
    /(?:invalid|unknown|unsupported) (?:market )?symbol/i.test(message) ||
    /(?:symbol|instrument|market).{0,40}(?:not found|does not exist|doesn't exist)/i.test(message)
  );
}

/** Timeframe to milliseconds mapping for candle aggregation */
export function timeframeToMs(timeframe: string): number {
  const match = timeframe.match(/^(\d+)([smhdwM])$/);
  if (!match) return 60_000; // default 1m
  const val = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 's': return val * 1000;
    case 'm': return val * 60_000;
    case 'h': return val * 3600_000;
    case 'd': return val * 86400_000;
    case 'w': return val * 604800_000;
    case 'M': return val * 2592000_000;
    default: return 60_000;
  }
}

export function buildCandleChannelKey(venue: CryptoVenue, symbol: string, timeframe: string): string {
  return `candles:${venue}:${symbol}:${timeframe}`;
}

/**
 * Recognizes cancellations, unwatch rejections, or our own idle teardown closures.
 * These are expected lifecycle events and must not trigger error transitions or backoffs.
 */
function isSelfInflictedRejection(err: unknown): boolean {
  if (!err) return false;
  const name = (err as Error).name || (err as Record<string, unknown>).constructor?.name || '';
  const msg = (err as Error).message || String(err);
  return (
    name === 'ExchangeClosedByUser' ||
    name === 'UnsubscribeError' ||
    msg.includes('closedByUser') ||
    msg.includes('closed by user') ||
    msg.includes('ExchangeClosedByUser') ||
    msg.includes('UnsubscribeError') ||
    /(?:^|\s)(?:unwatch|unsubscribe)\b/i.test(msg) ||
    /^(?:ticker|trades|orderbook|candles):[a-z0-9_-]+:[^\s]+/i.test(msg)
  );
}

/**
 * TradeCandleAggregator: Synthesizes real-time forming candles from trade ticks
 * for venues lacking native watchOHLCV (such as Coinbase).
 */
export class TradeCandleAggregator {
  private widthMs: number;
  private currentBar: Candle | null = null;

  constructor(timeframe: string) {
    this.widthMs = timeframeToMs(timeframe);
  }

  public updateTimeframe(timeframe: string) {
    this.widthMs = timeframeToMs(timeframe);
    this.currentBar = null;
  }

  public pushTrade(trade: { price: number; size: number; timestamp: number }): { forming: Candle; closed: Candle | null } | null {
    if (!Number.isFinite(trade.price) || trade.price <= 0 || !Number.isFinite(trade.timestamp)) {
      return null;
    }
    const bucket = Math.floor(trade.timestamp / this.widthMs) * this.widthMs;
    let closed: Candle | null = null;

    if (this.currentBar !== null && bucket > this.currentBar.ts) {
      // Completed the previous bar
      closed = { ...this.currentBar };
      this.currentBar = null;
    }

    if (this.currentBar === null) {
      this.currentBar = {
        ts: bucket,
        open: trade.price,
        high: trade.price,
        low: trade.price,
        close: trade.price,
        volume: trade.size > 0 ? trade.size : 0,
      };
    } else {
      if (trade.price > this.currentBar.high) this.currentBar.high = trade.price;
      if (trade.price < this.currentBar.low) this.currentBar.low = trade.price;
      this.currentBar.close = trade.price;
      this.currentBar.volume += trade.size > 0 ? trade.size : 0;
    }

    return { forming: { ...this.currentBar }, closed };
  }

  public getCurrentBar(): Candle | null {
    return this.currentBar ? { ...this.currentBar } : null;
  }
}

/**
 * Internal state maintained per active CCXT venue instance
 */
interface VenueContext {
  venue: CryptoVenue;
  instance: Exchange | null;
  capabilities: MarketCapabilities;
  connectionMachine: ConnectionStateMachine;
  subManager: SubscriptionManager;
  recentTradeIds: Map<string, Set<string>>;
  recentTradeIdOrder: Map<string, string[]>;
  syntheticAggregators: Map<string, {
    symbol: string;
    channelKey: string;
    aggregator: TradeCandleAggregator;
  }>;
  retrySleeps: Map<string, () => void>;
  reconnectSupervisor: ReconnectSupervisor;
  unsupportedSymbolsUntil: Map<string, number>;
  hasEverReceivedData: boolean;
  resetPromise: Promise<void> | null;
  lastResetAt: number;
  idleTimeout: ReturnType<typeof setTimeout> | null;
  marketsPromise: Promise<Record<string, Market>> | null;
  isShuttingDown: boolean;
}

export class CcxtVenueRuntime implements CryptoMarketAdapter {
  private venues = new Map<CryptoVenue, VenueContext>();
  private venueCreations = new Map<CryptoVenue, Promise<VenueContext>>();

  /**
   * Concurrency-safe market dictionary loader.
   * Multiple simultaneous calls share one promise; resets on error for subsequent retries.
   */
  public async ensureMarketsLoaded(ctx: VenueContext): Promise<Record<string, Market> | null> {
    const instance = ctx.instance;
    if (!instance) return null;
    if (instance.markets && Object.keys(instance.markets).length > 0) {
      return instance.markets;
    }
    if (!ctx.marketsPromise) {
      ctx.marketsPromise = (async () => {
        try {
          return await instance.loadMarkets();
        } catch (err: unknown) {
          ctx.marketsPromise = null;
          const msg = this.errorMessage(err);
          if (isVenueAccessRestriction(ctx.venue, msg)) {
            ctx.connectionMachine.markGeoBlocked(msg);
          } else {
            ctx.connectionMachine.markError(this.asError(err));
          }
          throw err;
        }
      })();
    }
    return await ctx.marketsPromise;
  }

  /**
   * Prime exchange with a synthetic market entry
   * so WebSocket subscriptions can start immediately without awaiting REST loadMarkets().
   */
  public primeMarket(ctx: VenueContext, symbol: string): string {
    const instance = ctx.instance;
    if (!instance) return symbol;
    const resolved = resolveMarket(instance.markets, ctx.venue, symbol);
    const targetSymbol = resolved.venueSymbol || symbol;
    const seed = synthesizeMarketSeed(ctx.venue, targetSymbol);
    if (!seed) return targetSymbol;
    if (!instance.markets || !instance.markets[targetSymbol]) {
      const existing = instance.markets ? Object.values(instance.markets) : [];
      instance.setMarkets([...existing, seed]);
    }
    return targetSymbol;
  }

  /**
   * Lazily initializes and configures a CCXT Pro exchange instance.
   */
  private async getOrCreateVenueContext(venue: CryptoVenue): Promise<VenueContext> {
    if (!isCryptoVenue(venue)) {
      throw new Error(`[CcxtVenueRuntime] Unsupported crypto venue: "${venue}"`);
    }

    const existing = this.venues.get(venue);
    if (existing && !existing.isShuttingDown) {
      if (existing.idleTimeout) {
        clearTimeout(existing.idleTimeout);
        existing.idleTimeout = null;
      }
      return existing;
    }

    const pending = this.venueCreations.get(venue);
    if (pending) return pending;

    const creation = this.createVenueContext(venue);
    this.venueCreations.set(venue, creation);
    try {
      return await creation;
    } finally {
      if (this.venueCreations.get(venue) === creation) {
        this.venueCreations.delete(venue);
      }
    }
  }

  private async createVenueContext(venue: CryptoVenue): Promise<VenueContext> {
    const existing = this.venues.get(venue);
    if (existing && !existing.isShuttingDown) return existing;

    // Some venues cannot expose their CCXT Pro endpoints safely/reliably to a
    // browser. Keep them in the unified adapter contract, but report the true
    // platform state until WOWS has a desktop shell or authenticated relay.
    const isBrowser = typeof window !== 'undefined';
    if (isBrowserMarketDataRestricted(venue) && isBrowser) {
      const connectionMachine = new ConnectionStateMachine(venue, {
        silenceTimeoutMs: 45_000,
      });
      connectionMachine.markPlatformRestricted(
        `${CRYPTO_VENUES[venue].name} requires a desktop environment or relay in browser builds`,
      );

      const capabilities: MarketCapabilities = {
        trades: false,
        ticker: false,
        orderBook: false,
        candles: false,
        unwatchTrades: false,
        unwatchTicker: false,
        unwatchOrderBook: false,
        unwatchCandles: false,
      };

      const ctx: VenueContext = {
        venue,
        instance: null,
        capabilities,
        connectionMachine,
        subManager: new SubscriptionManager(),
        recentTradeIds: new Map(),
        recentTradeIdOrder: new Map(),
        syntheticAggregators: new Map(),
        retrySleeps: new Map(),
        reconnectSupervisor: new ReconnectSupervisor(),
        unsupportedSymbolsUntil: new Map(),
        hasEverReceivedData: false,
        resetPromise: null,
        lastResetAt: 0,
        idleTimeout: null,
        marketsPromise: null,
        isShuttingDown: false,
      };
      this.venues.set(venue, ctx);
      return ctx;
    }

    // Must run before a CCXT client binds Client.prototype.onMessage. HTX
    // streams gzip ArrayBuffers in browsers; CCXT 4.5.84 otherwise treats
    // those frames like Node Buffers and reconnects after every failed decode.
    await installCcxtBrowserWebSocketCompat();

    let exchangeInstance: Exchange;

    const baseOptions = {
      enableRateLimit: true,
      rateLimit: 10,
      has: { fetchCurrencies: false },
    };

    if (venue === 'binance') {
      // CCXT's public root eagerly references every supported exchange. The
      // package is pinned, so load generated Pro adapters directly
      // and keep dozens of unrelated venues out of the browser chunks.
      const { default: Binance } = await import('../../node_modules/ccxt/js/src/pro/binance.js');
      exchangeInstance = new Binance({
        ...baseOptions,
        options: {
          defaultType: 'spot',
          fetchMarkets: ['spot'],
          watchTicker: { name: 'ticker' },
          watchTickers: { name: 'ticker' },
        },
      });
      // Point REST to data-api.binance.vision mirror for unrestricted market loading & CORS
      if (exchangeInstance.urls?.api) {
        exchangeInstance.urls.api.public = 'https://data-api.binance.vision/api/v3';
        exchangeInstance.urls.api.private = 'https://data-api.binance.vision/api/v3';
        exchangeInstance.urls.api.v1 = 'https://data-api.binance.vision/api/v1';
      }
      // Point spot WS to unrestricted Binance Vision stream to prevent 451 geo-restrictions
      if (exchangeInstance.urls?.api?.ws) {
        exchangeInstance.urls.api.ws.spot = 'wss://data-stream.binance.vision/ws';
        exchangeInstance.urls.api.ws.margin = 'wss://data-stream.binance.vision/ws';
      }
    } else if (venue === 'okx') {
      const { default: Okx } = await import('../../node_modules/ccxt/js/src/pro/okx.js');
      exchangeInstance = new Okx({ ...baseOptions, options: { defaultType: 'spot' } });
    } else if (venue === 'bybit') {
      const { default: Bybit } = await import('../../node_modules/ccxt/js/src/pro/bybit.js');
      exchangeInstance = new Bybit({ ...baseOptions, options: { defaultType: 'spot' } });
    } else if (venue === 'bitget') {
      const { default: Bitget } = await import('../../node_modules/ccxt/js/src/pro/bitget.js');
      exchangeInstance = new Bitget({ ...baseOptions, options: { defaultType: 'spot' } });
    } else if (venue === 'kraken') {
      const { default: Kraken } = await import('../../node_modules/ccxt/js/src/pro/kraken.js');
      exchangeInstance = new Kraken({ ...baseOptions, options: { defaultType: 'spot' } });
    } else if (venue === 'htx') {
      // HTX Workaround:
      // 1. streaming: { keepAlive: 0 } (App-level ping kills socket in browser; HTX pings ride in gzipped frames)
      // 2. watchTicker: 'market.{marketId}.ticker' (Carries bid/ask top-of-book, unlike default detail)
      const { default: Htx } = await import('../../node_modules/ccxt/js/src/pro/htx.js');
      exchangeInstance = new Htx({
        ...baseOptions,
        streaming: { keepAlive: 0 },
        options: {
          defaultType: 'spot',
          fetchMarkets: { types: { spot: true, linear: false, inverse: false } },
          watchTicker: { name: 'market.{marketId}.ticker' },
        },
      });
    } else if (venue === 'cryptocom') {
      // streaming: { keepAlive: 0 } (Heartbeat is server-initiated and answered in handleMessage)
      const { default: Cryptocom } = await import('../../node_modules/ccxt/js/src/pro/cryptocom.js');
      exchangeInstance = new Cryptocom({
        ...baseOptions,
        streaming: { keepAlive: 0 },
        options: { defaultType: 'spot' },
      });
    } else if (venue === 'bitvavo') {
      //Bitvavo Workaround:
      // CORS-open European exchange, full book streamed natively
      const { default: Bitvavo } = await import('../../node_modules/ccxt/js/src/pro/bitvavo.js');
      exchangeInstance = new Bitvavo({
        ...baseOptions,
        streaming: { keepAlive: 0 },
        options: { defaultType: 'spot' },
      });
    } else if (venue === 'upbit') {
      // Singapore regional host has CORS open; quote-first market format, streaming keepAlive 0, candles derived from trades
      const { default: Upbit } = await import('../../node_modules/ccxt/js/src/pro/upbit.js');
      exchangeInstance = new Upbit({
        ...baseOptions,
        streaming: { keepAlive: 0 },
        options: { defaultType: 'spot' },
      });
      exchangeInstance.hostname = 'sg-api.upbit.com';
    } else {
      throw new Error(`[CcxtVenueRuntime] Unsupported crypto venue: "${venue}"`);
    }

    // Dynamically probe exchange capabilities
    const capabilities: MarketCapabilities = {
      trades: Boolean(exchangeInstance.has?.watchTrades),
      ticker: Boolean(exchangeInstance.has?.watchTicker),
      orderBook: Boolean(exchangeInstance.has?.watchOrderBook),
      candles: Boolean(exchangeInstance.has?.watchOHLCV),
      unwatchTrades: Boolean(exchangeInstance.has?.unWatchTrades),
      unwatchTicker: Boolean(exchangeInstance.has?.unWatchTicker),
      unwatchOrderBook: Boolean(exchangeInstance.has?.unWatchOrderBook),
      unwatchCandles: Boolean(exchangeInstance.has?.unWatchOHLCV),
    };

    // CCXT's transport heartbeat is the primary dead-socket detector. Market
    // events can legitimately be quiet for minutes on thin coins, so this
    // application-level watchdog is intentionally only a final safety net.
    const silenceTimeoutMs =
      venue === 'htx' ? 60_000 :
      venue === 'cryptocom' ? 90_000 :
      venue === 'bitvavo' || venue === 'upbit' ? 15 * 60_000 : 10 * 60_000;

    let ctx: VenueContext | null = null;
    const connectionMachine = new ConnectionStateMachine(venue, {
      silenceTimeoutMs,
      onSilenceTimeout: () => {
        if (ctx) void this.resetVenueSocket(ctx, 'silence-timeout');
      },
      onWakeResume: () => {
        if (ctx) void this.resetVenueSocket(ctx, 'browser-resume');
      },
    });

    // Track raw inbound frames, including HTX's server ping. Market updates
    // can legitimately be quiet, so only watching delivered tickers/trades can
    // mistake a healthy socket for a dead one.
    const exchangeWithMessageHandler = exchangeInstance as unknown as {
      handleMessage: (client: unknown, message: unknown) => unknown;
    };
    const originalHandleMessage = exchangeWithMessageHandler.handleMessage.bind(exchangeInstance);
    exchangeWithMessageHandler.handleMessage = (client, message) => {
      connectionMachine.recordActivity();
      return originalHandleMessage(client, message);
    };

    const subManager = new SubscriptionManager();

    ctx = {
      venue,
      instance: exchangeInstance,
      capabilities,
      connectionMachine,
      subManager,
      recentTradeIds: new Map(),
      recentTradeIdOrder: new Map(),
      syntheticAggregators: new Map(),
      retrySleeps: new Map(),
      reconnectSupervisor: new ReconnectSupervisor(),
      unsupportedSymbolsUntil: new Map(),
      hasEverReceivedData: false,
      resetPromise: null,
      lastResetAt: 0,
      idleTimeout: null,
      marketsPromise: null,
      isShuttingDown: false,
    };

    this.venues.set(venue, ctx);
    return ctx;
  }

  /**
   * Schedule exchange shutdown if no subscriptions remain
   */
  private scheduleIdleTeardown(venue: CryptoVenue) {
    const ctx = this.venues.get(venue);
    if (!ctx) return;

    if (ctx.subManager.hasActiveSubscriptions()) {
      return;
    }

    if (ctx.idleTimeout) {
      clearTimeout(ctx.idleTimeout);
    }

    ctx.idleTimeout = setTimeout(() => {
      if (!ctx.subManager.hasActiveSubscriptions()) {
        ctx.isShuttingDown = true;
        for (const cancel of ctx.retrySleeps.values()) cancel();
        ctx.retrySleeps.clear();
        ctx.reconnectSupervisor.clearAll();
        ctx.unsupportedSymbolsUntil.clear();
        ctx.connectionMachine.dispose();
        const instance = ctx.instance;
        this.venues.delete(venue);
        if (instance) {
          try {
            void Promise.race([
              Promise.resolve().then(() => instance.close(true)),
              new Promise((resolve) => setTimeout(resolve, 2000)),
            ]).catch(() => {});
          } catch {
            // Ignore synchronous close exceptions
          }
        }
      }
    }, EXCHANGE_IDLE_GRACE_MS);
    ctx.idleTimeout.unref?.();
  }

  private cancelRetrySleep(ctx: VenueContext, channelKey: string): void {
    ctx.retrySleeps.get(channelKey)?.();
  }

  private waitForRetry(ctx: VenueContext, channelKey: string, delayMs: number): Promise<void> {
    this.cancelRetrySleep(ctx, channelKey);
    const browserPaused =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      (typeof document !== 'undefined' && document.visibilityState === 'hidden');
    const boundedDelayMs = browserPaused ? Math.max(delayMs, 60_000) : delayMs;
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ctx.retrySleeps.get(channelKey) === finish) ctx.retrySleeps.delete(channelKey);
        resolve();
      };
      const timer = setTimeout(finish, boundedDelayMs);
      timer.unref?.();
      ctx.retrySleeps.set(channelKey, finish);
    });
  }

  private markChannelHealthy(ctx: VenueContext, channelKey: string, ccxtSymbol: string): void {
    ctx.hasEverReceivedData = true;
    ctx.reconnectSupervisor.recordSuccess(channelKey);
    ctx.unsupportedSymbolsUntil.delete(ccxtSymbol);
    ctx.connectionMachine.markDataReceived();
  }

  private async recoverStreamError(
    ctx: VenueContext,
    channelKey: string,
    ccxtSymbol: string,
    error: unknown,
  ): Promise<void> {
    if (isSelfInflictedRejection(error)) {
      // A watchdog reset deliberately closes the shared CCXT client. Active
      // generations must re-enter watch*; unsubscribed generations are checked
      // by each loop before this method is reached.
      await this.waitForRetry(ctx, channelKey, 250);
      return;
    }

    const message = this.errorMessage(error);

    if (isUnsupportedPairError(error)) {
      const wasUnsupported = (ctx.unsupportedSymbolsUntil.get(ccxtSymbol) ?? 0) > Date.now();
      ctx.unsupportedSymbolsUntil.set(ccxtSymbol, Date.now() + UNSUPPORTED_PAIR_RETRY_MS);
      ctx.connectionMachine.markError(this.asError(error));
      if (!wasUnsupported) {
        console.warn(`[CcxtVenueRuntime:${ctx.venue}] Unsupported pair ${ccxtSymbol}; retrying later.`);
      }
      await this.waitForRetry(ctx, channelKey, UNSUPPORTED_PAIR_RETRY_MS);
      return;
    }

    if (isVenueAccessRestriction(ctx.venue, message)) {
      ctx.connectionMachine.markGeoBlocked(message);
      await this.waitForRetry(ctx, channelKey, GEO_BLOCK_RETRY_MS);
      return;
    }

    ctx.connectionMachine.markError(this.asError(error));
    const retry = ctx.reconnectSupervisor.recordFailure(channelKey);

    // Browsers intentionally hide a failed WebSocket upgrade's HTTP status.
    // Crypto.com's public endpoint therefore surfaces its regional 403 as an
    // opaque NetworkError. After three clean-start handshake failures while
    // online, stop the reconnect loop and expose the honest availability state.
    const browserOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (
      ctx.venue === 'cryptocom' &&
      !ctx.hasEverReceivedData &&
      browserOnline &&
      retry.failures >= 3 &&
      isNetworkConnectionError(error)
    ) {
      ctx.connectionMachine.markGeoBlocked('Crypto.com public WebSocket access was rejected from this network');
      await this.waitForRetry(ctx, channelKey, GEO_BLOCK_RETRY_MS);
      return;
    }

    if (retry.failures === 1 || retry.failures === 3 || retry.failures === 6) {
      console.warn(
        `[CcxtVenueRuntime:${ctx.venue}] ${channelKey} retry ${retry.failures}` +
        `${retry.circuitOpen ? ' (circuit cooling down)' : ''}: ${message}`,
      );
    }
    await this.waitForRetry(ctx, channelKey, retry.delayMs);
  }

  private async resetVenueSocket(ctx: VenueContext, reason: string): Promise<void> {
    if (ctx.isShuttingDown || !ctx.instance || !ctx.subManager.hasActiveSubscriptions()) return;
    if (ctx.resetPromise) return ctx.resetPromise;

    const now = Date.now();
    if (now - ctx.lastResetAt < MIN_SOCKET_RESET_INTERVAL_MS) return;
    ctx.lastResetAt = now;

    const instance = ctx.instance;
    ctx.resetPromise = (async () => {
      try {
        await instance.close(false);
      } catch (error) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn(`[CcxtVenueRuntime:${ctx.venue}] Socket reset failed (${reason}):`, this.errorMessage(error));
        }
      } finally {
        ctx.resetPromise = null;
      }
    })();
    return ctx.resetPromise;
  }


  /**
   * Deduplicates trade batches arriving from CCXT's watchTrades
   */
  private deduplicateTrades(ctx: VenueContext, channelKey: string, rawTrades: CcxtTrade[]): Trade[] {
    let idSet = ctx.recentTradeIds.get(channelKey);
    let idOrder = ctx.recentTradeIdOrder.get(channelKey);

    if (!idSet || !idOrder) {
      idSet = new Set<string>();
      idOrder = [];
      ctx.recentTradeIds.set(channelKey, idSet);
      ctx.recentTradeIdOrder.set(channelKey, idOrder);
    }

    const result: Trade[] = [];

    for (const raw of rawTrades) {
      if (!raw || raw.id === undefined || raw.id === null || raw.id === '') continue;
      const id = String(raw.id);

      if (idSet.has(id)) {
        continue;
      }

      idSet.add(id);
      idOrder.push(id);
      if (idOrder.length > RECENT_TRADE_IDS_LIMIT) {
        const evicted = idOrder.shift();
        if (evicted) idSet.delete(evicted);
      }

      const price = typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : Number(raw.price);
      const size = typeof raw.amount === 'number' && Number.isFinite(raw.amount) ? raw.amount : Number(raw.amount);
      if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size <= 0) continue;

      // Extract symbol parts (e.g., BTC/USDT)
      const symbol = raw.symbol || '';
      const [base = '', quote = ''] = symbol.split('/');

      // Normalization rule: CCXT already normalizes taker aggressor to buy or sell
      const side: 'buy' | 'sell' | 'unknown' =
        raw.side === 'buy' || raw.side === 'sell' ? raw.side : 'unknown';

      // Timestamp normalizer
      let ts = typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp) ? raw.timestamp : Date.now();
      if (ts < 1_000_000_000_000) ts = Math.round(ts * 1000);

      const notional = price * size;
      const notionalCurrency = quote || 'USD';

      result.push({
        id,
        venue: ctx.venue,
        symbol,
        base,
        quote,
        price,
        size,
        notional,
        notionalCurrency,
        side,
        timestamp: ts,
      });
    }

    return result;
  }

  // ── Public CryptoMarketAdapter Implementation ──────────────────────────

  public subscribeTrades(
    venue: CryptoVenue,
    symbol: string,
    cb: (trade: Trade) => void,
  ): Unsubscribe {
    let active = true;
    let unsubFromMgr: Unsubscribe | null = null;

    void this.getOrCreateVenueContext(venue).then(async (ctx) => {
      if (!active) {
        this.scheduleIdleTeardown(venue);
        return;
      }
      const instance = ctx.instance;
      if (!instance) return;

      // Seed synthetic market synchronously so the stream connects immediately
      this.primeMarket(ctx, symbol);
      void this.ensureMarketsLoaded(ctx).catch(() => {});

      const resolved = resolveMarket(instance.markets, venue, symbol);
      const ccxtSymbol = resolved.venueSymbol;
      const channelKey = `trades:${venue}:${ccxtSymbol}`;

      unsubFromMgr = ctx.subManager.subscribe(
        channelKey,
        (trade) => cb(trade as Trade),
        // On first subscriber for this stream: launch the async loop
        (generation) => {
          this.runTradesLoop(ctx, ccxtSymbol, channelKey, generation);
        },
        // On last subscriber leaving: execute wire unwatch if supported and schedule idle teardown
        () => {
          this.cancelRetrySleep(ctx, channelKey);
          ctx.reconnectSupervisor.clear(channelKey);
          if (ctx.capabilities.unwatchTrades && ctx.instance && typeof (ctx.instance as unknown as Record<string, unknown>).unWatchTrades === 'function') {
            void ((ctx.instance as unknown as Record<string, (s: string) => Promise<unknown>>).unWatchTrades(ccxtSymbol)).catch(() => {});
          }
          ctx.recentTradeIds.delete(channelKey);
          ctx.recentTradeIdOrder.delete(channelKey);
          this.scheduleIdleTeardown(venue);
        },
      );
    }).catch((error: unknown) => {
      if (active) console.error(`[CcxtVenueRuntime:${venue}] Failed to initialize trades:`, this.errorMessage(error));
    });

    return () => {
      active = false;
      if (unsubFromMgr) {
        unsubFromMgr();
      }
    };
  }

  /**
   * Async polling/push loop for watchTrades
   */
  private async runTradesLoop(
    ctx: VenueContext,
    ccxtSymbol: string,
    channelKey: string,
    generation: number,
  ) {
    if (!ctx.instance) return;
    ctx.connectionMachine.transition('connecting');

    while (ctx.subManager.isCurrentGeneration(channelKey, generation) && !ctx.isShuttingDown) {
      try {
        const rawBatch = await ctx.instance.watchTrades(ccxtSymbol) as CcxtTrade[];

        // Discard frames from obsolete generations
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) {
          break;
        }

        this.markChannelHealthy(ctx, channelKey, ccxtSymbol);
        const trades = this.deduplicateTrades(ctx, channelKey, rawBatch);

        for (const trade of trades) {
          ctx.subManager.dispatch(channelKey, trade);

          // If there are synthetic candle aggregators listening for this symbol, feed them
          for (const synthetic of ctx.syntheticAggregators.values()) {
            if (synthetic.symbol !== ccxtSymbol) continue;
            const candleResult = synthetic.aggregator.pushTrade({
              price: trade.price,
              size: trade.size,
              timestamp: trade.timestamp,
            });
            if (candleResult?.forming) {
              ctx.subManager.dispatch(synthetic.channelKey, candleResult.forming);
            }
          }
        }
      } catch (err: unknown) {
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) {
          break;
        }

        await this.recoverStreamError(ctx, channelKey, ccxtSymbol, err);
      }
    }
  }

  public subscribeTicker(
    venue: CryptoVenue,
    symbol: string,
    cb: (ticker: Ticker) => void,
  ): Unsubscribe {
    let active = true;
    let unsubFromMgr: Unsubscribe | null = null;

    void this.getOrCreateVenueContext(venue).then(async (ctx) => {
      if (!active) {
        this.scheduleIdleTeardown(venue);
        return;
      }
      const instance = ctx.instance;
      if (!instance) return;

      // Seed synthetic market synchronously so the stream connects immediately
      this.primeMarket(ctx, symbol);
      void this.ensureMarketsLoaded(ctx).catch(() => {});

      const resolved = resolveMarket(instance.markets, venue, symbol);
      const ccxtSymbol = resolved.venueSymbol;
      const channelKey = `ticker:${venue}:${ccxtSymbol}`;

      unsubFromMgr = ctx.subManager.subscribe(
        channelKey,
        (ticker) => cb(ticker as Ticker),
        (generation) => {
          this.runTickerLoop(ctx, ccxtSymbol, channelKey, generation);
        },
        // On last subscriber leaving: execute wire unwatch if supported and schedule idle teardown
        () => {
          this.cancelRetrySleep(ctx, channelKey);
          ctx.reconnectSupervisor.clear(channelKey);
          if (ctx.capabilities.unwatchTicker && ctx.instance && typeof (ctx.instance as unknown as Record<string, unknown>).unWatchTicker === 'function') {
            void ((ctx.instance as unknown as Record<string, (s: string) => Promise<unknown>>).unWatchTicker(ccxtSymbol)).catch(() => {});
          }
          this.scheduleIdleTeardown(venue);
        },
      );
    }).catch((error: unknown) => {
      if (active) console.error(`[CcxtVenueRuntime:${venue}] Failed to initialize ticker:`, this.errorMessage(error));
    });

    return () => {
      active = false;
      if (unsubFromMgr) unsubFromMgr();
    };
  }

  private async runTickerLoop(
    ctx: VenueContext,
    ccxtSymbol: string,
    channelKey: string,
    generation: number,
  ) {
    if (!ctx.instance) return;
    ctx.connectionMachine.transition('connecting');

    while (ctx.subManager.isCurrentGeneration(channelKey, generation) && !ctx.isShuttingDown) {
      try {
        const raw = await ctx.instance.watchTicker(ccxtSymbol) as CcxtTicker;
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) break;

        this.markChannelHealthy(ctx, channelKey, ccxtSymbol);

        const last = Number(raw.last ?? raw.close ?? 0);
        if (!Number.isFinite(last) || last <= 0) {
          continue;
        }

        let bid = Number(raw.bid || raw.last || raw.close || 0);
        let ask = Number(raw.ask || raw.last || raw.close || 0);
        if (!Number.isFinite(bid) || bid <= 0) bid = last;
        if (!Number.isFinite(ask) || ask <= 0) ask = last;
        if (ask < bid) ask = bid;
        const spread = ask > bid ? ask - bid : 0;

        let percentage = raw.percentage !== undefined ? Number(raw.percentage) : undefined;
        if (percentage !== undefined && (ctx.venue === 'upbit' || ctx.venue === 'cryptocom')) {
          if (Math.abs(percentage) < 1) {
            percentage = percentage * 100;
          }
        }

        const normalizedTicker: Ticker = {
          venue: ctx.venue,
          symbol: raw.symbol || ccxtSymbol,
          last,
          bid,
          ask,
          spread,
          high24h: raw.high ? Number(raw.high) : undefined,
          low24h: raw.low ? Number(raw.low) : undefined,
          volume24h: raw.baseVolume ? Number(raw.baseVolume) : undefined,
          timestamp: raw.timestamp || Date.now(),
        };

        ctx.subManager.dispatch(channelKey, normalizedTicker);
      } catch (err: unknown) {
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) break;
        await this.recoverStreamError(ctx, channelKey, ccxtSymbol, err);
      }
    }
  }

  public subscribeOrderBook(
    venue: CryptoVenue,
    symbol: string,
    cb: (book: OrderBook) => void,
  ): Unsubscribe {
    let active = true;
    let unsubFromMgr: Unsubscribe | null = null;

    void this.getOrCreateVenueContext(venue).then(async (ctx) => {
      if (!active) {
        this.scheduleIdleTeardown(venue);
        return;
      }
      const instance = ctx.instance;
      if (!instance) return;

      // Seed synthetic market synchronously so the stream connects immediately
      this.primeMarket(ctx, symbol);
      void this.ensureMarketsLoaded(ctx).catch(() => {});

      const resolved = resolveMarket(instance.markets, venue, symbol);
      const ccxtSymbol = resolved.venueSymbol;
      const channelKey = `orderbook:${venue}:${ccxtSymbol}`;

      unsubFromMgr = ctx.subManager.subscribe(
        channelKey,
        (book) => cb(book as OrderBook),
        (generation) => {
          this.runOrderBookLoop(ctx, ccxtSymbol, channelKey, generation);
        },
        // On last subscriber leaving: execute wire unwatch if supported and schedule idle teardown
        () => {
          this.cancelRetrySleep(ctx, channelKey);
          ctx.reconnectSupervisor.clear(channelKey);
          if (ctx.capabilities.unwatchOrderBook && ctx.instance && typeof (ctx.instance as unknown as Record<string, unknown>).unWatchOrderBook === 'function') {
            void ((ctx.instance as unknown as Record<string, (s: string) => Promise<unknown>>).unWatchOrderBook(ccxtSymbol)).catch(() => {});
          }
          this.scheduleIdleTeardown(venue);
        },
      );
    }).catch((error: unknown) => {
      if (active) console.error(`[CcxtVenueRuntime:${venue}] Failed to initialize order book:`, this.errorMessage(error));
    });

    return () => {
      active = false;
      if (unsubFromMgr) unsubFromMgr();
    };
  }

  private async runOrderBookLoop(
    ctx: VenueContext,
    ccxtSymbol: string,
    channelKey: string,
    generation: number,
  ) {
    if (!ctx.instance) return;
    let chosenDepth: number | string | undefined = 20;
    if (ctx.venue === 'okx') chosenDepth = 'books';
    else if (ctx.venue === 'bybit') chosenDepth = 50;
    else if (ctx.venue === 'kraken') chosenDepth = 100;
    else if (ctx.venue === 'htx') chosenDepth = 150;
    else if (ctx.venue === 'cryptocom') chosenDepth = 50;
    else if (ctx.venue === 'bitvavo' || ctx.venue === 'upbit') chosenDepth = undefined;

    if (process.env.NODE_ENV !== 'production') {
      console.info(`[CcxtVenueRuntime:${ctx.venue}] OrderBook stream starting:`, {
        resolvedCcxtSymbol: ccxtSymbol,
        chosenDepth,
        hasWatchOrderBook: ctx.capabilities.orderBook,
        generation,
        subscribers: ctx.subManager.getSubscriberCount(channelKey),
      });
    }

    let firstSnapshotReceived = false;

    // Fast-paint: seed initial order book snapshot via REST concurrently so UI mounts instantly
    if (ctx.capabilities.orderBook && ctx.instance.has.fetchOrderBook) {
      void ctx.instance.fetchOrderBook(ccxtSymbol, 20).then((snapshot) => {
        if (!firstSnapshotReceived && ctx.subManager.isCurrentGeneration(channelKey, generation) && !ctx.isShuttingDown) {
          const bids: [number, number][] = (snapshot.bids || [])
            .map((b) => [Number(b[0]), Number(b[1])] as [number, number])
            .filter(([price, size]) => Number.isFinite(price) && price > 0 && Number.isFinite(size) && size > 0);
          const asks: [number, number][] = (snapshot.asks || [])
            .map((a) => [Number(a[0]), Number(a[1])] as [number, number])
            .filter(([price, size]) => Number.isFinite(price) && price > 0 && Number.isFinite(size) && size > 0);
          if (bids.length > 0 && asks.length > 0 && asks[0][0] >= bids[0][0]) {
            const seedBook: OrderBook = {
              venue: ctx.venue,
              symbol: snapshot.symbol || ccxtSymbol,
              bids,
              asks,
              timestamp: snapshot.timestamp || Date.now(),
            };
            ctx.subManager.dispatch(channelKey, seedBook);
          }
        }
      }).catch(() => {
        // Fast-paint seed is opportunistic
      });
    }

    while (ctx.subManager.isCurrentGeneration(channelKey, generation) && !ctx.isShuttingDown) {
      try {
        let raw: CcxtOrderBook;
        if (ctx.venue === 'okx') {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol, undefined, { depth: 'books' })) as CcxtOrderBook;
        } else if (ctx.venue === 'bybit') {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol, 50)) as CcxtOrderBook;
        } else if (ctx.venue === 'kraken') {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol, 100)) as CcxtOrderBook;
        } else if (ctx.venue === 'htx') {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol, 150)) as CcxtOrderBook;
        } else if (ctx.venue === 'cryptocom') {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol, 50)) as CcxtOrderBook;
        } else if (ctx.venue === 'bitvavo' || ctx.venue === 'upbit') {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol)) as CcxtOrderBook;
        } else {
          raw = (await ctx.instance.watchOrderBook(ccxtSymbol, 20)) as CcxtOrderBook;
        }

        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) break;

        this.markChannelHealthy(ctx, channelKey, ccxtSymbol);

        const bids: [number, number][] = (raw.bids || [])
          .map((b) => [Number(b[0]), Number(b[1])] as [number, number])
          .filter(([price, size]) => Number.isFinite(price) && price > 0 && Number.isFinite(size) && size > 0);
        const asks: [number, number][] = (raw.asks || [])
          .map((a) => [Number(a[0]), Number(a[1])] as [number, number])
          .filter(([price, size]) => Number.isFinite(price) && price > 0 && Number.isFinite(size) && size > 0);
        if (bids.length === 0 || asks.length === 0 || asks[0][0] < bids[0][0]) continue;

        if (!firstSnapshotReceived) {
          firstSnapshotReceived = true;
          if (process.env.NODE_ENV !== 'production') {
            console.info(`[CcxtVenueRuntime:${ctx.venue}] First OrderBook snapshot received:`, {
              symbol: raw.symbol || ccxtSymbol,
              timestamp: raw.timestamp || Date.now(),
              bidsLength: bids.length,
              asksLength: asks.length,
              topBid: bids[0],
              topAsk: asks[0],
              generation,
            });
          }
        }

        const normalizedBook: OrderBook = {
          venue: ctx.venue,
          symbol: raw.symbol || ccxtSymbol,
          bids,
          asks,
          timestamp: raw.timestamp || Date.now(),
        };

        ctx.subManager.dispatch(channelKey, normalizedBook);
      } catch (err: unknown) {
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) break;
        await this.recoverStreamError(ctx, channelKey, ccxtSymbol, err);
      }
    }
  }

  public subscribeCandles(
    venue: CryptoVenue,
    symbol: string,
    timeframe: string,
    cb: (candle: Candle) => void,
  ): Unsubscribe {
    let active = true;
    let unsubFromMgr: Unsubscribe | null = null;
    let tradeSubUnsub: Unsubscribe | null = null;

    void this.getOrCreateVenueContext(venue).then(async (ctx) => {
      if (!active) {
        this.scheduleIdleTeardown(venue);
        return;
      }
      const instance = ctx.instance;
      if (!instance) return;
      // Synthesize market seed immediately so we never block on REST loadMarkets()
      this.primeMarket(ctx, symbol);
      void this.ensureMarketsLoaded(ctx).catch(() => {});
      if (!active) return;

      const resolved = resolveMarket(instance.markets, venue, symbol);
      const ccxtSymbol = resolved.venueSymbol;
      if (instance.markets && !instance.markets[ccxtSymbol]) {
        console.warn(`[CcxtVenueRuntime:${venue}] Unsupported pair for candles: "${symbol}" (${ccxtSymbol})`);
        return;
      }
      const channelKey = buildCandleChannelKey(venue, ccxtSymbol, timeframe);

      // Check if native watchOHLCV is supported (Upbit watchOHLCV only supports 1s; fall back to trades)
      if (ctx.capabilities.candles && typeof instance.watchOHLCV === 'function' && venue !== 'upbit') {
        unsubFromMgr = ctx.subManager.subscribe(
          channelKey,
          (candle) => cb(candle as Candle),
          (generation) => {
            this.runCandlesLoop(ctx, ccxtSymbol, timeframe, channelKey, generation);
          },
          // On last subscriber leaving: execute wire unwatch if supported and schedule idle teardown
          () => {
            this.cancelRetrySleep(ctx, channelKey);
            ctx.reconnectSupervisor.clear(channelKey);
            if (ctx.capabilities.unwatchCandles && ctx.instance && typeof (ctx.instance as unknown as Record<string, unknown>).unWatchOHLCV === 'function') {
              void ((ctx.instance as unknown as Record<string, (s: string, tf: string) => Promise<unknown>>).unWatchOHLCV(ccxtSymbol, timeframe)).catch(() => {});
            }
            this.scheduleIdleTeardown(venue);
          },
        );
      } else {
        // Fallback: Synthesize candles from live trade stream (Coinbase, etc.)
        const aggregatorKey = `${ccxtSymbol}:${timeframe}`;
        if (!ctx.syntheticAggregators.has(aggregatorKey)) {
          ctx.syntheticAggregators.set(aggregatorKey, {
            symbol: ccxtSymbol,
            channelKey,
            aggregator: new TradeCandleAggregator(timeframe),
          });
        }

        unsubFromMgr = ctx.subManager.subscribe(
          channelKey,
          (candle) => cb(candle as Candle),
          () => {},
          () => {
            ctx.syntheticAggregators.delete(aggregatorKey);
            this.scheduleIdleTeardown(venue);
          },
        );

        // Also ensure trade subscription is running to feed the aggregator
        tradeSubUnsub = this.subscribeTrades(venue, symbol, () => {});
      }
    }).catch((error: unknown) => {
      if (active) console.error(`[CcxtVenueRuntime:${venue}] Failed to initialize candles:`, this.errorMessage(error));
    });

    return () => {
      active = false;
      if (unsubFromMgr) unsubFromMgr();
      if (tradeSubUnsub) tradeSubUnsub();
    };
  }

  private async runCandlesLoop(
    ctx: VenueContext,
    ccxtSymbol: string,
    timeframe: string,
    channelKey: string,
    generation: number,
  ) {
    const instance = ctx.instance;
    if (!instance) return;
    ctx.connectionMachine.transition('connecting');

    while (ctx.subManager.isCurrentGeneration(channelKey, generation) && !ctx.isShuttingDown) {
      try {
        const rawOhlcv = await instance.watchOHLCV(ccxtSymbol, timeframe) as OHLCV[];
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) break;

        this.markChannelHealthy(ctx, channelKey, ccxtSymbol);

        if (Array.isArray(rawOhlcv) && rawOhlcv.length > 0) {
          const latest = rawOhlcv[rawOhlcv.length - 1];
          if (latest && latest.length >= 6) {
            const candle: Candle = {
              ts: Number(latest[0]),
              open: Number(latest[1]),
              high: Number(latest[2]),
              low: Number(latest[3]),
              close: Number(latest[4]),
              volume: Number(latest[5]),
            };
            if (
              !Number.isFinite(candle.ts) || candle.ts <= 0 ||
              !Number.isFinite(candle.open) || candle.open <= 0 ||
              !Number.isFinite(candle.high) || candle.high <= 0 ||
              !Number.isFinite(candle.low) || candle.low <= 0 ||
              !Number.isFinite(candle.close) || candle.close <= 0 ||
              !Number.isFinite(candle.volume) || candle.volume < 0 ||
              candle.high < Math.max(candle.open, candle.close) ||
              candle.low > Math.min(candle.open, candle.close)
            ) continue;
            ctx.subManager.dispatch(channelKey, candle);
          }
        }
      } catch (err: unknown) {
        if (!ctx.subManager.isCurrentGeneration(channelKey, generation) || ctx.isShuttingDown) break;
        await this.recoverStreamError(ctx, channelKey, ccxtSymbol, err);
      }
    }
  }

  public getCapabilities(venue: CryptoVenue): MarketCapabilities {
    const ctx = this.venues.get(venue);
    if (ctx) return ctx.capabilities;

    // Default static capability estimates before initialization
    return {
      trades: true,
      ticker: true,
      orderBook: true,
      candles: true,
      unwatchTrades: venue !== 'okx',
      unwatchTicker: venue !== 'okx',
      unwatchOrderBook: venue !== 'okx',
      unwatchCandles: venue !== 'okx',
    };
  }

  public getConnectionState(venue: CryptoVenue): ConnectionState {
    const ctx = this.venues.get(venue);
    return ctx ? ctx.connectionMachine.getState() : 'disconnected';
  }

  public onConnectionStateChange(
    venue: CryptoVenue,
    cb: (state: ConnectionState) => void,
  ): Unsubscribe {
    let active = true;
    let machineUnsub: Unsubscribe | null = null;

    void this.getOrCreateVenueContext(venue).then((ctx) => {
      if (!active) {
        this.scheduleIdleTeardown(venue);
        return;
      }
      machineUnsub = ctx.connectionMachine.onStateChange(cb);
    }).catch((error: unknown) => {
      if (active) console.error(`[CcxtVenueRuntime:${venue}] Failed to observe connection state:`, this.errorMessage(error));
    });

    return () => {
      active = false;
      if (machineUnsub) machineUnsub();
      this.scheduleIdleTeardown(venue);
    };
  }

  public isPairSupported(venue: CryptoVenue, symbol: string): boolean | null {
    const ctx = this.venues.get(venue);
    if (!ctx?.instance?.markets || Object.keys(ctx.instance.markets).length === 0) {
      return null;
    }
    const resolved = resolveMarket(ctx.instance.markets, venue, symbol);
    const unsupportedUntil = ctx.unsupportedSymbolsUntil.get(resolved.venueSymbol) ?? 0;
    if (unsupportedUntil > Date.now()) return false;
    if (unsupportedUntil > 0) ctx.unsupportedSymbolsUntil.delete(resolved.venueSymbol);
    return Boolean(ctx.instance.markets[resolved.venueSymbol]);
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private asError(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
  }
}

/** Singleton instance exported for application-wide use */
export const cryptoMarketAdapter = new CcxtVenueRuntime();
