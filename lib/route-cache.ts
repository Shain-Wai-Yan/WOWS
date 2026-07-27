/**
 * A small TTL + LRU cache for route handlers.
 *
 * Route modules are evaluated once per server instance and live for as long as it
 * does, so a plain `Map` used as a cache grows without limit — every distinct
 * symbol or search term ever requested stays resident. This bounds that.
 *
 * Eviction is least-recently-*used*, not least-recently-written: `get` moves a key
 * back to the end, so the hot working set survives even when it is older than the
 * long tail around it.
 */
export class TtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();

  private readonly maxEntries: number;
  private readonly ttlMs: number;

  /**
   * Assigned explicitly rather than via constructor parameter properties: those
   * emit runtime code, which Node's strip-only TypeScript support rejects — and
   * the tests import this module directly.
   *
   * @param maxEntries Hard cap. The least recently used entry is dropped past it.
   * @param ttlMs How long an entry stays fresh.
   */
  constructor(maxEntries: number, ttlMs: number) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  /** The value, or undefined when it is missing or stale. */
  get(key: string): T | undefined {
    const hit = this.store.get(key);
    if (!hit) return undefined;

    if (Date.now() >= hit.expiresAt) {
      this.store.delete(key);
      return undefined;
    }

    // Re-insert so this key counts as most recently used.
    this.store.delete(key);
    this.store.set(key, hit);
    return hit.value;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });

    while (this.store.size > this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
  }

  /** Live entry count, including any not yet evicted but already stale. */
  get size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}
