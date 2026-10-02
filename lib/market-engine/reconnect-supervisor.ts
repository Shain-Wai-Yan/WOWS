export interface ReconnectSupervisorOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxExponent?: number;
  circuitThreshold?: number;
  circuitCooldownMs?: number;
  stableResetMs?: number;
  random?: () => number;
  now?: () => number;
}

export interface RetryDecision {
  delayMs: number;
  failures: number;
  circuitOpen: boolean;
}

/**
 * Keeps retry pressure isolated per logical stream. A healthy ticker must not
 * reset the failure count for a broken order-book subscription (or vice versa).
 */
export class ReconnectSupervisor {
  private readonly channels = new Map<string, {
    failures: number;
    firstSuccessAt: number | null;
  }>();
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly maxExponent: number;
  private readonly circuitThreshold: number;
  private readonly circuitCooldownMs: number;
  private readonly stableResetMs: number;
  private readonly random: () => number;
  private readonly now: () => number;

  constructor(options: ReconnectSupervisorOptions = {}) {
    this.baseDelayMs = options.baseDelayMs ?? 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 30_000;
    this.maxExponent = options.maxExponent ?? 5;
    this.circuitThreshold = options.circuitThreshold ?? 6;
    this.circuitCooldownMs = options.circuitCooldownMs ?? 120_000;
    this.stableResetMs = options.stableResetMs ?? 30_000;
    this.random = options.random ?? Math.random;
    this.now = options.now ?? Date.now;
  }

  recordFailure(channelKey: string): RetryDecision {
    const previous = this.channels.get(channelKey);
    const wasStable = previous?.firstSuccessAt !== null && previous?.firstSuccessAt !== undefined &&
      this.now() - previous.firstSuccessAt >= this.stableResetMs;
    const failures = (wasStable ? 0 : previous?.failures ?? 0) + 1;
    this.channels.set(channelKey, { failures, firstSuccessAt: null });

    if (failures >= this.circuitThreshold) {
      return { delayMs: this.circuitCooldownMs, failures, circuitOpen: true };
    }

    const exponent = Math.min(failures, this.maxExponent);
    const cap = Math.min(this.baseDelayMs * (2 ** exponent), this.maxDelayMs);
    const jitter = Math.max(0, Math.min(1, this.random()));
    const delayMs = Math.round((cap / 2) + (jitter * cap / 2));
    return { delayMs, failures, circuitOpen: false };
  }

  recordSuccess(channelKey: string): void {
    const state = this.channels.get(channelKey);
    if (!state || state.failures === 0) return;

    const now = this.now();
    if (state.firstSuccessAt === null) {
      state.firstSuccessAt = now;
      return;
    }
    if (now - state.firstSuccessAt >= this.stableResetMs) {
      this.channels.delete(channelKey);
    }
  }

  clear(channelKey: string): void {
    this.channels.delete(channelKey);
  }

  clearAll(): void {
    this.channels.clear();
  }
}
