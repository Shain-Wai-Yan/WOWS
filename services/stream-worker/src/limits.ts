/**
 * Caps on who may hold an SSE connection.
 *
 * `/stream` is public and unauthenticated — correct for a read-only feed of
 * public market data — but that also means nothing stopped one client opening
 * connections until it held every symbol slot the pool has. The symbol cap
 * (`MAX_SYMBOLS_PER_CLIENT`) bounds a single connection; these bound how many
 * connections exist at all.
 *
 * Kept out of index.ts, like the rest of the worker's logic, because index.ts
 * connects to Finnhub and Binance the moment it is imported.
 */

export class ConnectionLimiter {
  private readonly maxTotal: number;
  private readonly maxPerClient: number;
  private total = 0;
  private readonly perClient = new Map<string, number>();

  /**
   * Fields assigned explicitly rather than as constructor parameter properties:
   * those emit runtime code, which Node's strip-only TypeScript support
   * rejects. Same constraint as upstream.ts.
   */
  constructor(maxTotal: number, maxPerClient: number) {
    this.maxTotal = maxTotal;
    this.maxPerClient = maxPerClient;
  }

  /**
   * Counts one connection against the caps.
   *
   * @param key Identifies the caller for the per-client cap, or null when it
   *   cannot be established — see `clientKey`. A null key is still counted
   *   against the total, just never against a per-client bucket.
   * @returns false when the connection should be refused.
   */
  tryAcquire(key: string | null): boolean {
    if (this.total >= this.maxTotal) return false;

    if (key !== null) {
      const held = this.perClient.get(key) ?? 0;
      if (held >= this.maxPerClient) return false;
      this.perClient.set(key, held + 1);
    }

    this.total += 1;
    return true;
  }

  /** Idempotent by contract: teardown can be reached more than once. */
  release(key: string | null): void {
    if (this.total > 0) this.total -= 1;
    if (key === null) return;

    const held = this.perClient.get(key);
    if (held === undefined) return;
    if (held <= 1) this.perClient.delete(key);
    else this.perClient.set(key, held - 1);
  }

  get totalCount(): number { return this.total; }
  get clientCount(): number { return this.perClient.size; }
}

/**
 * Who to count a connection against, or null to count it only against the total.
 *
 * Only `X-Forwarded-For` counts, and its absence yields null rather than a
 * fallback to the socket address. That asymmetry is deliberate. This worker is
 * meant to run behind a proxy (Northflank's, Render's); if such a proxy ever
 * failed to set the header, every connection would carry the *proxy's* address,
 * and keying on that would read the whole internet as one client and refuse
 * everyone after a handful of viewers. Guessing wrong there is an outage,
 * whereas declining to guess costs only a cap that this app — a small,
 * read-only public feed — does not critically depend on. The total cap still
 * applies either way, so unidentifiable callers are bounded, just not bucketed.
 */
export function clientKey(forwardedFor: string | string[] | undefined): string | null {
  const header = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
  if (!header) return null;
  // Left-most entry is the originating client; the rest are proxies.
  const first = header.split(',')[0]?.trim();
  return first ? first : null;
}
