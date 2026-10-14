/**
 * The engine that keeps a grid of charts looking at the same stretch of time.
 *
 * Lives here rather than inside the component because almost everything that can
 * go wrong with it is a question of *ordering* — an announcement arriving a
 * frame after the write that caused it, two panes grabbed in quick succession —
 * and none of that is observable by looking at a chart. It is observable by a
 * test that drives the frames itself, which is what `tests/chart-sync.test.mts`
 * does.
 *
 * ## What is synchronised, and why it is not the visible range
 *
 * The obvious approach is to read the driving pane's visible time range and
 * write it to the others with `setVisibleRange`. That is what this did first,
 * and it does not work: on this build `setVisibleRange` rejects with
 * `Value is null` on some panes, permanently, for *any* argument — a modest
 * 300-day window fails exactly as a five-year one does, with or without
 * `applyDefaultRightMargin`, while `setChartType` and the time-scale setters on
 * the very same chart object all succeed. Measured on a four-pane dashboard
 * grid: two panes accepted the call and two rejected every attempt, so half the
 * grid silently ignored every pan.
 *
 * So the grid is synchronised through the time scale instead — bar spacing and
 * right offset, the two numbers that actually define what a chart is showing.
 * Measured across the same four panes: every pane accepted them, no errors,
 * and the right-hand edge of all four landed on the same date.
 *
 * That choice also dissolves a whole class of problem rather than managing it.
 * Absolute time is not a thing every pane can honour — a symbol that listed in
 * 2026 cannot show 2019, and asking it to means writing a range it will never
 * accept once per frame. Bar spacing and right offset are things *every* chart
 * can honour, whatever it holds: a symbol with thirty days of history shows its
 * thirty days at the shared zoom, right-aligned with everything else, and
 * stops. Nothing to detect, nothing to work around.
 *
 * The cost is that panes align by bar rather than by date, so instruments whose
 * bars do not line up — crypto trades the weekend, equities do not — can drift
 * apart across a long window. In exchange the grid actually moves.
 */

/** The slice of the library's `ITimeScaleApi` this engine needs. */
export interface PaneTimeScale {
  barSpacing(): number;
  rightOffset(): number;
  setBarSpacing(spacing: number): void;
  setRightOffset(offset: number): void;
}

export interface SyncablePane {
  getTimeScale(): PaneTimeScale;
}

/** What a chart is showing, in the only two numbers that define it. */
export interface ChartScale {
  /** Pixels per bar. Zoom. */
  barSpacing: number;
  /** Bars of empty space between the last bar and the right edge. Scroll position. */
  rightOffset: number;
}

/** A scale, and which pane it came from. */
export interface ScaleReport {
  index: number;
  scale: ChartScale;
}

export interface RangeSyncOptions {
  /** Injected so tests can step frames deterministically. */
  requestFrame?: (cb: () => void) => number;
  cancelFrame?: (handle: number) => void;
  schedule?: (cb: () => void, ms: number) => number;
  unschedule?: (handle: number) => void;
  /** Overridable in tests; there is no reason for callers to set it. */
  reconcileMs?: number;
  /** Whether horizontal scroll position (rightOffset) is synced. Default true. */
  syncTime?: boolean;
  /** Whether zoom / bar spacing (barSpacing) is synced. Default true. */
  syncDateRange?: boolean;
}

interface PaneEntry {
  pane: SyncablePane;
  /**
   * Announcements still expected from this pane as an echo of our own writes.
   *
   * A count rather than a flag, because writes and their announcements
   * interleave freely: a pane written to on two consecutive frames owes two
   * announcements, and a flag cleared by the first would let the second through
   * as though the user had done it. Setting both numbers owes two on its own.
   */
  owed: number;
  /** What we believe the pane is showing — our own write, corrected by observation. */
  applied?: ChartScale;
}

/**
 * Announcements a pane may owe us at once.
 *
 * Bounded because a write that changes nothing produces no announcement at all
 * — the library clamps bar spacing to its own limits — and an unbounded count
 * would then swallow the user's next real gesture on that pane. Leaked echoes
 * are caught anyway by the equality check in `broadcast`; the count only exists
 * to avoid paying for the read.
 */
const MAX_OWED = 4;

/**
 * How long after a write we check where the panes actually ended up.
 *
 * Two number reads per pane, a few times a second while a gesture is live. It
 * is what keeps our belief about each pane true when the library clamps a value
 * we gave it, and what recovers the echo count from a write that produced no
 * announcement.
 */
const RECONCILE_MS = 180;

/** Bar spacing is fractional; anything closer than this is the same picture. */
const SPACING_EPSILON = 0.01;

/** Right offset is fractional too, and a fifth of a bar is invisible. */
const OFFSET_EPSILON = 0.2;

const noopFrame = (cb: () => void): number => { cb(); return 0; };

export interface ScaleSyncFilter {
  syncTime?: boolean;
  syncDateRange?: boolean;
}

/** Whether two scales are close enough that writing one over the other changes nothing. */
export function sameScale(
  a: ChartScale | undefined,
  b: ChartScale | undefined,
  filter: ScaleSyncFilter = { syncTime: true, syncDateRange: true }
): boolean {
  if (!a || !b) return false;
  const syncTime = filter.syncTime ?? true;
  const syncDateRange = filter.syncDateRange ?? true;
  const spacingMatch = !syncDateRange || Math.abs(a.barSpacing - b.barSpacing) < SPACING_EPSILON;
  const offsetMatch = !syncTime || Math.abs(a.rightOffset - b.rightOffset) < OFFSET_EPSILON;
  return spacingMatch && offsetMatch;
}

export class RangeSync {
  private panes = new Map<number, PaneEntry>();
  private enabled = true;
  private syncTime = true;
  private syncDateRange = true;
  private destroyed = false;

  private frame = 0;
  private pending: ScaleReport | null = null;

  private reconcileTimer = 0;
  /** Whether a broadcast has happened since the last reconcile, i.e. the gesture is still live. */
  private moved = false;

  private readonly requestFrame: (cb: () => void) => number;
  private readonly cancelFrame: (handle: number) => void;
  private readonly schedule: (cb: () => void, ms: number) => number;
  private readonly unschedule: (handle: number) => void;
  private readonly reconcileMs: number;

  constructor(options: RangeSyncOptions = {}) {
    // Wrapped, never stored bare. `this.requestFrame = requestAnimationFrame`
    // reads fine and works fine under Node, where these are plain functions —
    // and throws "Illegal invocation" in every browser, because the receiver
    // becomes this instance instead of `window`. The throw surfaces inside a
    // pane's subscription, which swallows it, so the only symptom is a grid
    // where nothing follows anything and the console stays clean.
    const hasRaf = typeof requestAnimationFrame === 'function';
    this.requestFrame = options.requestFrame
      ?? (hasRaf ? (cb: () => void) => requestAnimationFrame(cb) : noopFrame);
    this.cancelFrame = options.cancelFrame
      ?? (hasRaf ? (handle: number) => cancelAnimationFrame(handle) : () => {});
    this.schedule = options.schedule ?? ((cb, ms) => setTimeout(cb, ms) as unknown as number);
    this.unschedule = options.unschedule ?? ((handle) => clearTimeout(handle));
    this.reconcileMs = options.reconcileMs ?? RECONCILE_MS;
    this.syncTime = options.syncTime ?? true;
    this.syncDateRange = options.syncDateRange ?? true;
  }

  attach(index: number, pane: SyncablePane): void {
    this.panes.set(index, { pane, owed: 0 });
  }

  detach(index: number): void {
    this.panes.delete(index);
  }

  /**
   * Turns following on or off.
   *
   * Switching off drops every outstanding expectation as well as the pending
   * frame: with nobody broadcasting there is no echo to wait for, and a count
   * left standing would swallow the first gesture made after it is switched
   * back on.
   */
  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.reset();
  }

  getSyncTime(): boolean {
    return this.syncTime;
  }

  getSyncDateRange(): boolean {
    return this.syncDateRange;
  }

  setSyncTime(enabled: boolean): void {
    if (this.syncTime === enabled) return;
    this.syncTime = enabled;
    this.reset();
  }

  setSyncDateRange(enabled: boolean): void {
    if (this.syncDateRange === enabled) return;
    this.syncDateRange = enabled;
    this.reset();
  }

  setSyncOptions(opts: ScaleSyncFilter): void {
    let changed = false;
    if (opts.syncTime !== undefined && opts.syncTime !== this.syncTime) {
      this.syncTime = opts.syncTime;
      changed = true;
    }
    if (opts.syncDateRange !== undefined && opts.syncDateRange !== this.syncDateRange) {
      this.syncDateRange = opts.syncDateRange;
      changed = true;
    }
    if (changed) {
      this.reset();
    }
  }

  /**
   * Forgets where the panes are.
   *
   * Called when the ground moves under the engine — a new timeframe, a new
   * symbol set — because a resolution change rebuilds every series and the bar
   * spacing that described the old one describes nothing.
   */
  reset(): void {
    if (this.frame) { this.cancelFrame(this.frame); this.frame = 0; }
    if (this.reconcileTimer) { this.unschedule(this.reconcileTimer); this.reconcileTimer = 0; }
    this.pending = null;
    this.moved = false;
    for (const entry of this.panes.values()) {
      entry.owed = 0;
      entry.applied = undefined;
    }
  }

  /**
   * Asked by a pane before it reads its own time scale.
   *
   * The read crosses an iframe boundary, and for an announcement provoked by
   * our own write the answer is something we already know.
   */
  shouldReport(index: number): boolean {
    const entry = this.panes.get(index);
    if (!entry || entry.owed <= 0) return true;
    entry.owed -= 1;
    return false;
  }

  /** A pane says it has zoomed or scrolled. Coalesced to one broadcast per frame. */
  report(report: ScaleReport): void {
    if (!this.enabled || this.destroyed || (!this.syncTime && !this.syncDateRange)) return;

    // A callback already in flight when the pane was written to still lands
    // here. Re-broadcasting it would restart the loop this exists to stop.
    const entry = this.panes.get(report.index);
    if (entry && entry.owed > 0) return;

    this.pending = report;
    if (this.frame) return;
    this.frame = this.requestFrame(() => {
      this.frame = 0;
      const latest = this.pending;
      this.pending = null;
      if (latest) this.broadcast(latest);
    });
  }

  private broadcast(latest: ScaleReport): void {
    if (this.destroyed || !this.enabled || (!this.syncTime && !this.syncDateRange)) return;

    const filter: ScaleSyncFilter = { syncTime: this.syncTime, syncDateRange: this.syncDateRange };
    const driver = this.panes.get(latest.index);
    // The driver is already exactly where it says it is — this is an echo that
    // slipped past the count, not a gesture. Dropping it here is what makes the
    // engine safe even when the accounting is imprecise, which it must be: a
    // write the library clamps to where the pane already sits produces no
    // announcement, so the count can only ever be an estimate.
    if (driver && sameScale(driver.applied, latest.scale, filter)) return;
    if (driver) driver.applied = latest.scale;

    const target = latest.scale;

    for (const [index, entry] of this.panes) {
      if (index === latest.index) continue;
      if (sameScale(entry.applied, target, filter)) continue;

      let scale: PaneTimeScale;
      try { scale = entry.pane.getTimeScale(); } catch { continue; }

      // Where the pane is now. Read rather than assumed when we have no belief
      // about it yet — after an attach, or a reset — because writing blind
      // means writing values it may already hold, and a setter that changes
      // nothing announces nothing. The count would then expect an echo that is
      // never coming and swallow the user's next real gesture on that pane.
      // One read, once per pane per reset, buys exact accounting after it.
      let held = entry.applied;
      if (!held) {
        try {
          const barSpacing = scale.barSpacing();
          const rightOffset = scale.rightOffset();
          if (Number.isFinite(barSpacing) && Number.isFinite(rightOffset)) {
            held = { barSpacing, rightOffset };
          }
        } catch { /* fall through and write both */ }
      }

      try {
        // Each field on its own: a pan changes only the offset and a zoom only
        // the spacing, and every setter that lands is an announcement back from
        // every pane. Writing both unconditionally would double the traffic on
        // the commonest gesture there is.
        if (this.syncDateRange && (!held || Math.abs(held.barSpacing - target.barSpacing) >= SPACING_EPSILON)) {
          scale.setBarSpacing(target.barSpacing);
          entry.owed = Math.min(entry.owed + 1, MAX_OWED);
        }
        if (this.syncTime && (!held || Math.abs(held.rightOffset - target.rightOffset) >= OFFSET_EPSILON)) {
          scale.setRightOffset(target.rightOffset);
          entry.owed = Math.min(entry.owed + 1, MAX_OWED);
        }
        entry.applied = target;
      } catch {
        // Pane torn down mid-gesture. It will be detached on its own schedule.
      }
    }

    this.moved = true;
    if (!this.reconcileTimer) {
      this.reconcileTimer = this.schedule(() => this.reconcile(), this.reconcileMs);
    }
  }

  /** Immediately syncs other panes with the active pane's current zoom/pan state. */
  syncActivePane(index: number): void {
    if (!this.enabled || this.destroyed || (!this.syncTime && !this.syncDateRange)) return;
    const entry = this.panes.get(index);
    if (!entry) return;
    try {
      const scale = entry.pane.getTimeScale();
      const barSpacing = scale.barSpacing();
      const rightOffset = scale.rightOffset();
      if (Number.isFinite(barSpacing) && Number.isFinite(rightOffset)) {
        this.broadcast({ index, scale: { barSpacing, rightOffset } });
      }
    } catch { /* ignore */ }
  }

  /**
   * Looks at where the panes actually ended up, rather than where we told them
   * to go.
   *
   * Two things depend on it, and neither can be known any other way. Our belief
   * about each pane becomes true again, so the equality check in `broadcast` is
   * comparing against reality rather than against our own intent — the library
   * clamps bar spacing to its own limits, and a pane pinned at one of them must
   * not be counted as already there. And the echo count is zeroed, which is
   * what recovers from a write that produced no announcement at all.
   */
  private reconcile(): void {
    this.reconcileTimer = 0;
    if (this.destroyed) return;

    for (const entry of this.panes.values()) {
      entry.owed = 0;
      try {
        const scale = entry.pane.getTimeScale();
        const barSpacing = scale.barSpacing();
        const rightOffset = scale.rightOffset();
        if (Number.isFinite(barSpacing) && Number.isFinite(rightOffset)) {
          entry.applied = { barSpacing, rightOffset };
        }
      } catch {
        // Torn down between the write and the look.
      }
    }

    // Still being dragged: keep looking, so a clamped pane is noticed during
    // the gesture rather than after it.
    if (this.moved) {
      this.moved = false;
      this.reconcileTimer = this.schedule(() => this.reconcile(), this.reconcileMs);
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.frame) { this.cancelFrame(this.frame); this.frame = 0; }
    if (this.reconcileTimer) { this.unschedule(this.reconcileTimer); this.reconcileTimer = 0; }
    this.panes.clear();
  }
}
