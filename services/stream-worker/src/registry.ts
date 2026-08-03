/**
 * Refcounts who is watching what.
 *
 * The point is to hold exactly one upstream subscription per symbol however
 * many browsers want it. That is not just tidiness: the free Finnhub tier caps
 * a connection at 50 symbols, so a second subscription for a symbol already
 * being streamed would spend a slot that no one gets any data from.
 *
 * It also handles the case this codebase actually hits — /stocks/[symbol]
 * renders two charts of the same symbol, so a single page load asks for one
 * symbol twice and must release it only when both are gone.
 */
export class SymbolRegistry {
  /** symbol → the clients watching it */
  private readonly watchers = new Map<string, Set<string>>();
  /** client → the symbols it asked for, so a disconnect can release them all */
  private readonly byClient = new Map<string, Set<string>>();

  /** @returns true when this is the first watcher, i.e. upstream must subscribe. */
  acquire(symbol: string, clientId: string): boolean {
    let set = this.watchers.get(symbol);
    const isFirst = set === undefined;
    if (!set) {
      set = new Set();
      this.watchers.set(symbol, set);
    }
    set.add(clientId);

    let owned = this.byClient.get(clientId);
    if (!owned) {
      owned = new Set();
      this.byClient.set(clientId, owned);
    }
    owned.add(symbol);

    return isFirst;
  }

  /** @returns true when that was the last watcher, i.e. upstream should unsubscribe. */
  release(symbol: string, clientId: string): boolean {
    const set = this.watchers.get(symbol);
    if (!set) return false;

    set.delete(clientId);
    this.byClient.get(clientId)?.delete(symbol);

    if (set.size === 0) {
      this.watchers.delete(symbol);
      return true;
    }
    return false;
  }

  /** Drops a disconnected client. @returns the symbols that no longer have watchers. */
  releaseClient(clientId: string): string[] {
    const owned = this.byClient.get(clientId);
    if (!owned) return [];

    const orphaned: string[] = [];
    // Iterate a copy: `release` mutates the set being walked.
    for (const symbol of Array.from(owned)) {
      if (this.release(symbol, clientId)) orphaned.push(symbol);
    }
    this.byClient.delete(clientId);
    return orphaned;
  }

  /** The clients to fan a tick out to. Empty array when nobody is watching. */
  watchersOf(symbol: string): string[] {
    const set = this.watchers.get(symbol);
    return set ? Array.from(set) : [];
  }

  activeSymbols(): string[] {
    return Array.from(this.watchers.keys());
  }

  get symbolCount(): number {
    return this.watchers.size;
  }

  get clientCount(): number {
    return this.byClient.size;
  }
}
