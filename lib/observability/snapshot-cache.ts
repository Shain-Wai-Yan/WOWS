export type SnapshotHealth = {
  lastCollectedAt: Date | null;
  lastCollectionErrorAt: Date | null;
  lastCollectionSucceeded: boolean;
};

/**
 * Keeps an expensive Prometheus snapshot off the request path and collapses
 * overlapping refreshes into one read. The last successful snapshot remains
 * available when a later refresh fails, so a temporary provider failure does
 * not erase otherwise useful product metrics.
 */
export class PrometheusSnapshotCache {
  private readonly collectMetrics: () => Promise<string>;
  private readonly intervalMs: number;
  private cachedMetrics = '';
  private collecting: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  private readonly health: SnapshotHealth = {
    lastCollectedAt: null,
    lastCollectionErrorAt: null,
    lastCollectionSucceeded: false,
  };

  constructor(
    collectMetrics: () => Promise<string>,
    intervalMs: number,
  ) {
    this.collectMetrics = collectMetrics;
    this.intervalMs = intervalMs;
  }

  async refresh(): Promise<void> {
    if (this.collecting) return this.collecting;
    this.collecting = (async () => {
      try {
        this.cachedMetrics = await this.collectMetrics();
        this.health.lastCollectedAt = new Date();
        this.health.lastCollectionSucceeded = true;
      } catch {
        this.health.lastCollectionErrorAt = new Date();
        this.health.lastCollectionSucceeded = false;
      } finally {
        this.collecting = null;
      }
    })();
    return this.collecting;
  }

  start(immediate = true): void {
    if (this.timer) return;
    if (immediate) void this.refresh();
    this.timer = setInterval(() => { void this.refresh(); }, this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async snapshot(): Promise<string> {
    if (!this.cachedMetrics) await this.refresh();
    return this.cachedMetrics;
  }

  status(): SnapshotHealth {
    return { ...this.health };
  }
}
