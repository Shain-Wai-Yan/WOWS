/**
 * Connection Lifecycle State Machine with Jittered Exponential Backoff,
 * Silence Watchdog, and OS Sleep/Wake Recovery.
 */

import type { ConnectionState, CryptoVenue } from './types.ts';

export interface ConnectionStateOptions {
  venue: CryptoVenue;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  maxExponent?: number;
  silenceTimeoutMs?: number;
  onStateChange?: (state: ConnectionState) => void;
  onSilenceTimeout?: () => void;
  onWakeResume?: () => void;
}

type ClockListener = (now: number, resumed: boolean) => void;

export const VISIBILITY_RECONNECT_THRESHOLD_MS = 15_000;

export function shouldReconnectAfterVisibilityResume(
  hiddenSince: number | null,
  now: number,
): boolean {
  return hiddenSince !== null && now - hiddenSince >= VISIBILITY_RECONNECT_THRESHOLD_MS;
}

class SharedConnectionClock {
  private listeners = new Set<ClockListener>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = Date.now();
  private hiddenSince: number | null = null;

  subscribe(listener: ClockListener): () => void {
    this.listeners.add(listener);
    if (!this.timer) {
      this.lastTickAt = Date.now();
      this.hiddenSince = globalThis.document?.visibilityState === 'hidden'
        ? this.lastTickAt
        : null;
      this.timer = setInterval(() => {
        const now = Date.now();
        const pageHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        // Background tabs throttle timers. Do not treat that expected browser
        // behavior as a dead exchange socket or repeatedly reconnect while hidden.
        if (pageHidden) {
          this.lastTickAt = now;
          this.hiddenSince ??= now;
          return;
        }
        const resumed =
          now - this.lastTickAt > 20_000 ||
          shouldReconnectAfterVisibilityResume(this.hiddenSince, now);
        this.lastTickAt = now;
        this.hiddenSince = null;
        for (const current of [...this.listeners]) current(now, resumed);
      }, 1_000);
      this.timer?.unref?.();
      globalThis.addEventListener?.('online', this.handleOnline);
      globalThis.document?.addEventListener?.('visibilitychange', this.handleVisibilityChange);
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  private handleOnline = (): void => {
    const now = Date.now();
    if (globalThis.document?.visibilityState === 'hidden') {
      this.lastTickAt = now;
      this.hiddenSince ??= now;
      return;
    }
    this.hiddenSince = null;
    for (const current of [...this.listeners]) current(now, true);
  };

  private handleVisibilityChange = (): void => {
    const now = Date.now();
    this.lastTickAt = now;
    if (globalThis.document?.visibilityState === 'hidden') {
      this.hiddenSince ??= now;
      return;
    }

    const resumed = shouldReconnectAfterVisibilityResume(this.hiddenSince, now);
    this.hiddenSince = null;
    for (const current of [...this.listeners]) current(now, resumed);
  };

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.hiddenSince = null;
    globalThis.removeEventListener?.('online', this.handleOnline);
    globalThis.document?.removeEventListener?.('visibilitychange', this.handleVisibilityChange);
  }
}

const sharedConnectionClock = new SharedConnectionClock();

export class ConnectionStateMachine {
  readonly venue: CryptoVenue;
  private state: ConnectionState = 'disconnected';
  private attempt = 0;
  private lastActivityTs = Date.now();
  private releaseClock: (() => void) | null = null;
  private stateListeners = new Set<(state: ConnectionState) => void>();

  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly maxExponent: number;
  private readonly silenceTimeoutMs: number;
  private readonly onSilenceTimeout?: () => void;
  private readonly onWakeResume?: () => void;

  constructor(
    venueOrOptions: CryptoVenue | ConnectionStateOptions,
    extraOptions?: Partial<ConnectionStateOptions>,
  ) {
    const options: ConnectionStateOptions =
      typeof venueOrOptions === 'string'
        ? { venue: venueOrOptions, ...extraOptions }
        : venueOrOptions;

    this.venue = options.venue;
    this.baseBackoffMs = options.baseBackoffMs ?? 1000;
    this.maxBackoffMs = options.maxBackoffMs ?? 30000;
    this.maxExponent = options.maxExponent ?? 5;
    this.silenceTimeoutMs = options.silenceTimeoutMs ?? 45000;
    this.onSilenceTimeout = options.onSilenceTimeout;
    this.onWakeResume = options.onWakeResume;

    if (options.onStateChange) {
      this.stateListeners.add(options.onStateChange);
    }

    this.startWatchdogs();
  }

  getState(): ConnectionState {
    return this.state;
  }

  onStateChange(cb: (state: ConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    cb(this.state);
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  transitionTo(next: ConnectionState): void {
    if (this.state === next) return;
    // An active connected socket should not be downgraded to 'connecting' when another stream loop begins
    if (this.state === 'connected' && next === 'connecting') return;
    this.state = next;

    if (next === 'connected') {
      this.attempt = 0;
      this.lastActivityTs = Date.now();
    }

    for (const listener of this.stateListeners) {
      try {
        listener(next);
      } catch (err) {
        console.error(`[ConnectionStateMachine] Error in state listener for ${this.venue}:`, err);
      }
    }
  }

  /**
   * Computes jittered exponential backoff delay.
   * delay = cap / 2 + Math.random() * (cap / 2)
   */
  nextBackoffDelay(): number {
    this.attempt += 1;
    const exponent = Math.min(this.attempt, this.maxExponent);
    const cap = Math.min(this.baseBackoffMs * Math.pow(2, exponent), this.maxBackoffMs);
    const delay = cap / 2 + Math.random() * (cap / 2);
    return Math.round(delay);
  }

  resetBackoff(): void {
    this.attempt = 0;
  }

  /**
   * Convenience alias for transitionTo
   */
  transition(next: ConnectionState): void {
    this.transitionTo(next);
  }

  /**
   * Records received data, resets attempts, and marks connected
   */
  markDataReceived(): void {
    this.recordActivity();
    if (this.state !== 'connected') {
      this.transitionTo('connected');
    }
  }

  /**
   * Records error and transitions to reconnecting or degraded
   */
  markError(error: Error): void {
    console.warn(`[ConnectionStateMachine] Error on ${this.venue}:`, error.message);
    this.transitionTo('reconnecting');
  }

  markGeoBlocked(reason?: string): void {
    console.warn(`[ConnectionStateMachine] Venue ${this.venue} geo-restricted:`, reason || 'Region blocked');
    this.transitionTo('geo_blocked');
  }

  markPlatformRestricted(reason?: string): void {
    console.warn(`[ConnectionStateMachine] Venue ${this.venue} platform-restricted:`, reason || 'Desktop only');
    this.transitionTo('platform_restricted');
  }

  /**
   * Computes backoff delay in ms
   */
  computeBackoffMs(): number {
    return this.nextBackoffDelay();
  }

  /**
   * Alias for destroy
   */
  dispose(): void {
    this.destroy();
  }

  /**
   * Records inbound message activity to refresh the silence watchdog.
   */
  recordActivity(): void {
    this.lastActivityTs = Date.now();
  }

  private startWatchdogs(): void {
    this.releaseClock = sharedConnectionClock.subscribe((now, resumed) => {
      if (resumed) {
        if (
          this.state === 'connected' || this.state === 'connecting' ||
          this.state === 'reconnecting' || this.state === 'degraded' || this.state === 'error'
        ) {
          this.handleWakeEvent('clock-jump');
        }
        return;
      }
      if (this.state === 'connected') {
        const elapsed = now - this.lastActivityTs;
        if (elapsed > this.silenceTimeoutMs) {
          console.warn(`[ConnectionStateMachine] Silence timeout exceeded on ${this.venue} (${elapsed}ms). Triggering reconnect.`);
          this.transitionTo('degraded');
          this.onSilenceTimeout?.();
        }
      }
    });
  }

  private handleWakeEvent(source: 'clock-jump'): void {
    console.info(`[ConnectionStateMachine] System resume detected (${source}) for ${this.venue}. Resetting socket.`);
    this.resetBackoff();
    this.transitionTo('reconnecting');
    if (this.onWakeResume) {
      this.onWakeResume();
    }
  }

  destroy(): void {
    this.releaseClock?.();
    this.releaseClock = null;
    this.stateListeners.clear();
    this.state = 'disconnected';
  }
}
