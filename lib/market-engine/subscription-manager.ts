/**
 * Reference-Counted Subscription Manager with Generation Guards.
 *
 * Prevents multiple panes (e.g. Chart 1, Chart 2, Trade Tape, Order Book)
 * from opening duplicate WebSocket streams for the same symbol on the same venue.
 *
 * Generation counters guarantee that rapid symbol switching (BTC -> ETH -> BTC)
 * invalidates and terminates stale async CCXT watch loops immediately.
 */

import type { CryptoVenue, Unsubscribe } from './types.ts';

export interface StreamSubscription<T = unknown> {
  key: string;
  venue?: CryptoVenue;
  channel?: string;
  symbol?: string;
  param?: string;
  listeners: Set<(event: T) => void>;
  refCount: number;
  running: boolean;
  generation: number;
  onStart?: (generation: number) => void;
  onStop?: () => void;
}

export interface SubscriptionManagerOptions {
  onStartStream?: (sub: StreamSubscription) => void | Promise<void>;
  onStopStream?: (sub: StreamSubscription) => void | Promise<void>;
}

export class SubscriptionManager {
  private subscriptions = new Map<string, StreamSubscription>();
  private generationSequence = 0;
  private readonly options?: SubscriptionManagerOptions;

  constructor(options?: SubscriptionManagerOptions) {
    this.options = options;
  }

  static buildKey(
    venue: CryptoVenue,
    channel: 'trades' | 'ticker' | 'orderbook' | 'candles',
    symbol: string,
    param?: string,
  ): string {
    return param ? `${venue}:${channel}:${symbol}:${param}` : `${venue}:${channel}:${symbol}`;
  }

  /**
   * Subscribes a listener to a stream by string key with lifecycle hooks.
   */
  subscribe<T>(
    key: string,
    cb: (event: T) => void,
    onStart?: (generation: number) => void,
    onStop?: () => void,
  ): Unsubscribe {
    const listener = (event: unknown) => cb(event as T);
    let sub = this.subscriptions.get(key);

    if (sub) {
      sub.listeners.add(listener);
      sub.refCount += 1;
    } else {
      sub = {
        key,
        listeners: new Set([listener]),
        refCount: 1,
        running: true,
        generation: ++this.generationSequence,
        onStart,
        onStop,
      };
      this.subscriptions.set(key, sub);

      try {
        if (onStart) {
          onStart(sub.generation);
        } else if (this.options?.onStartStream) {
          this.options.onStartStream(sub);
        }
      } catch (err) {
        console.error(`[SubscriptionManager] Failed to start stream for ${key}:`, err);
      }
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const current = this.subscriptions.get(key);
      if (!current) return;

      current.listeners.delete(listener);
      current.refCount -= 1;

      if (current.refCount <= 0) {
        current.running = false;
        current.generation = ++this.generationSequence;
        this.subscriptions.delete(key);

        try {
          if (current.onStop) {
            current.onStop();
          } else if (this.options?.onStopStream) {
            this.options.onStopStream(current);
          }
        } catch (err) {
          console.error(`[SubscriptionManager] Failed to stop stream for ${key}:`, err);
        }
      }
    };
  }

  dispatch<T>(key: string, event: T): void {
    const sub = this.subscriptions.get(key);
    if (!sub || !sub.running) return;

    for (const listener of sub.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error(`[SubscriptionManager] Listener error on ${key}:`, err);
      }
    }
  }

  getSubscriberCount(key: string): number {
    return this.subscriptions.get(key)?.refCount ?? 0;
  }

  isCurrentGeneration(key: string, generation: number): boolean {
    const sub = this.subscriptions.get(key);
    return sub !== undefined && sub.running && sub.generation === generation;
  }

  advanceGeneration(key: string): number {
    const sub = this.subscriptions.get(key);
    if (!sub) return ++this.generationSequence;
    sub.generation = ++this.generationSequence;
    return sub.generation;
  }

  hasActiveSubscriptions(): boolean {
    return this.subscriptions.size > 0;
  }

  clear(): void {
    for (const sub of this.subscriptions.values()) {
      sub.running = false;
      sub.generation = ++this.generationSequence;
      try {
        if (sub.onStop) sub.onStop();
        else if (this.options?.onStopStream) this.options.onStopStream(sub);
      } catch {
        // ignore
      }
    }
    this.subscriptions.clear();
  }
}
