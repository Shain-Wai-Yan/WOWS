/** Bounded per-process fallback when the shared limiter is unavailable. */
export class LocalRateLimiter {
  private counters = new Map<string, { count: number; expiresAt: number }>();
  private nextSweepAt = 0;
  private maxEntries: number;
  private windowMs: number;

  constructor(maxEntries = 10_000, windowMs = 60_000) {
    this.maxEntries = maxEntries;
    this.windowMs = windowMs;
  }

  isLimited(key: string, limit: number, now = Date.now()): boolean {
    if (now >= this.nextSweepAt) {
      for (const [identity, entry] of this.counters) {
        if (entry.expiresAt <= now) this.counters.delete(identity);
      }
      this.nextSweepAt = now + Math.min(1_000, this.windowMs);
    }
    let entry = this.counters.get(key);
    if (entry && entry.expiresAt <= now) {
      this.counters.delete(key);
      entry = undefined;
    }
    if (!entry) {
      // Do not evict active limits: identity churn must not reset quotas.
      if (this.counters.size >= this.maxEntries) return true;
      entry = { count: 0, expiresAt: now + this.windowMs };
      this.counters.set(key, entry);
    }
    entry.count = Math.min(entry.count + 1, limit + 1);
    return entry.count > limit;
  }

  get size(): number { return this.counters.size; }
}
