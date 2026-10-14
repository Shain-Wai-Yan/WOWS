/**
 * Tests for the multi-chart follow engine.
 *
 * Everything here is about ordering, and ordering is exactly what cannot be
 * checked by looking at a grid of charts: a pane that quietly stopped following
 * looks identical to one that had nowhere to go, and an announcement arriving a
 * frame late looks identical to a user grabbing a second chart. So the frames
 * and the timers are driven by hand.
 *
 * What these cannot check is whether the library accepts the calls at all, and
 * that is not a hypothetical — the engine's first transport, `setVisibleRange`,
 * passed every test in this file while rejecting outright on half the panes in
 * a real browser. Tests pin behaviour; a browser decides which API to build on.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  RangeSync,
  sameScale,
  type ChartScale,
  type PaneTimeScale,
  type SyncablePane,
} from '../lib/chart-sync.ts';

const RECONCILE_MS = 10;

/** A hand-cranked clock, so a test decides when a frame runs and when a timer fires. */
function makeClock() {
  const frames = new Map<number, () => void>();
  const timers = new Map<number, { at: number; cb: () => void }>();
  let nextId = 1;
  let now = 0;

  return {
    requestFrame: (cb: () => void) => { const id = nextId++; frames.set(id, cb); return id; },
    cancelFrame: (id: number) => { frames.delete(id); },
    schedule: (cb: () => void, ms: number) => { const id = nextId++; timers.set(id, { at: now + ms, cb }); return id; },
    unschedule: (id: number) => { timers.delete(id); },

    /** Runs every frame currently queued — not any queued while running. */
    frame() {
      const due = [...frames.values()];
      frames.clear();
      for (const cb of due) cb();
    },

    advance(ms: number) {
      now += ms;
      const due = [...timers.entries()].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at);
      for (const [id, t] of due) { timers.delete(id); t.cb(); }
    },
  };
}

/**
 * A time scale that behaves like the library's: it clamps bar spacing to its
 * own minimum, and only announces when a value actually changed.
 */
class FakeScale implements PaneTimeScale {
  reads = 0;
  spacingWrites = 0;
  offsetWrites = 0;
  /**
   * Announcements this scale still owes.
   *
   * A count, not a flag, because the library gives `barSpacing` and
   * `rightOffset` a subscription each — writing both fires two. Modelling that
   * as one is what a first version of this harness did, and it hid a real
   * swallowed-gesture bug behind a passing test.
   */
  pending = 0;
  throwOnRead = false;
  throwOnWrite = false;

  private spacing: number;
  private offset: number;
  /** Below this the library refuses to zoom out further; a real limit, not a guess. */
  minBarSpacing: number;

  // Assigned in the body rather than as parameter properties: `npm test` runs
  // this through Node's strip-only loader, which cannot rewrite them.
  constructor(spacing: number, offset: number, minBarSpacing = 0) {
    this.spacing = spacing;
    this.offset = offset;
    this.minBarSpacing = minBarSpacing;
  }

  barSpacing(): number { if (this.throwOnRead) throw new Error('gone'); this.reads += 1; return this.spacing; }
  rightOffset(): number { if (this.throwOnRead) throw new Error('gone'); this.reads += 1; return this.offset; }

  setBarSpacing(value: number): void {
    if (this.throwOnWrite) throw new Error('gone');
    this.spacingWrites += 1;
    const next = Math.max(value, this.minBarSpacing);
    if (next !== this.spacing) { this.spacing = next; this.pending += 1; }
  }

  setRightOffset(value: number): void {
    if (this.throwOnWrite) throw new Error('gone');
    this.offsetWrites += 1;
    if (value !== this.offset) { this.offset = value; this.pending += 1; }
  }

  get current(): ChartScale { return { barSpacing: this.spacing, rightOffset: this.offset }; }
  get writes(): number { return this.spacingWrites + this.offsetWrites; }
  resetWrites(): void { this.spacingWrites = 0; this.offsetWrites = 0; }
}

class FakePane implements SyncablePane {
  scale: FakeScale;
  constructor(scale: FakeScale) { this.scale = scale; }
  getTimeScale(): PaneTimeScale { return this.scale; }
}

/** The grid under test: N panes, wired the way `ChartPane` wires itself. */
function makeGrid(count: number, options: { minBarSpacing?: Record<number, number> } = {}) {
  const clock = makeClock();
  const sync = new RangeSync({
    requestFrame: clock.requestFrame,
    cancelFrame: clock.cancelFrame,
    schedule: clock.schedule,
    unschedule: clock.unschedule,
    reconcileMs: RECONCILE_MS,
  });

  const scales: FakeScale[] = [];
  for (let i = 0; i < count; i++) {
    const scale = new FakeScale(6, 10, options.minBarSpacing?.[i] ?? 0);
    scales.push(scale);
    sync.attach(i, new FakePane(scale));
  }

  /** What `ChartPane`'s subscription does: ask first, and only then pay for the read. */
  const announce = (index: number) => {
    const scale = scales[index];
    if (scale.pending > 0) scale.pending -= 1;
    if (!sync.shouldReport(index)) return false;
    sync.report({ index, scale: { barSpacing: scale.barSpacing(), rightOffset: scale.rightOffset() } });
    return true;
  };

  const flushAnnouncements = () => {
    for (let i = 0; i < scales.length; i++) while (scales[i].pending > 0) announce(i);
  };

  /** One step of a gesture on `index`, taking the same path a real one does. */
  const gesture = (index: number, next: Partial<ChartScale>) => {
    const scale = scales[index];
    if (next.barSpacing !== undefined) scale.setBarSpacing(next.barSpacing);
    if (next.rightOffset !== undefined) scale.setRightOffset(next.rightOffset);
    scale.resetWrites(); // the driver moving itself is not a write from the engine
    announce(index);
    clock.frame();
  };

  /**
   * Brings every pane's belief up to date and clears the books.
   *
   * The first broadcast a pane ever receives writes both numbers, because the
   * engine has no belief about it yet. Tests that measure which *single* field
   * a gesture touches have to get past that first write to say anything.
   */
  const prime = () => {
    gesture(0, { barSpacing: 6, rightOffset: 11 });
    flushAnnouncements();
    clock.frame();
    for (const s of scales) s.resetWrites();
  };

  /** A pan is a change of scroll position alone; a zoom is a change of spacing. */
  const pan = (index: number, offset: number) => gesture(index, { rightOffset: offset });
  const zoom = (index: number, spacing: number) => gesture(index, { barSpacing: spacing });

  const settle = () => { clock.advance(RECONCILE_MS); clock.advance(RECONCILE_MS); };

  return { sync, scales, clock, announce, flushAnnouncements, gesture, pan, zoom, prime, settle };
}

describe('sameScale', () => {
  test('identical scales match', () => {
    assert.equal(sameScale({ barSpacing: 6, rightOffset: 10 }, { barSpacing: 6, rightOffset: 10 }), true);
  });

  test('tolerates the fractions the library reports back', () => {
    // Bar spacing comes back as width/bars and is never the round number it was
    // given. An exact test would rewrite every pane on every frame.
    assert.equal(sameScale({ barSpacing: 6, rightOffset: 10 }, { barSpacing: 6.004, rightOffset: 10.1 }), true);
  });

  test('a real change does not match', () => {
    assert.equal(sameScale({ barSpacing: 6, rightOffset: 10 }, { barSpacing: 3, rightOffset: 10 }), false);
    assert.equal(sameScale({ barSpacing: 6, rightOffset: 10 }, { barSpacing: 6, rightOffset: 14 }), false);
  });

  test('an unknown scale never matches, so a pane is written at least once', () => {
    assert.equal(sameScale(undefined, { barSpacing: 6, rightOffset: 10 }), false);
    assert.equal(sameScale({ barSpacing: 6, rightOffset: 10 }, undefined), false);
  });
});

describe('following', () => {
  test('a pan on one pane reaches every other pane', () => {
    const { scales, pan } = makeGrid(8);
    pan(0, 40);
    for (let i = 1; i < 8; i++) {
      assert.equal(scales[i].current.rightOffset, 40, `pane ${i} did not scroll`);
    }
  });

  test('a zoom on one pane reaches every other pane', () => {
    const { scales, zoom } = makeGrid(8);
    zoom(0, 2.5);
    for (let i = 1; i < 8; i++) {
      assert.equal(scales[i].current.barSpacing, 2.5, `pane ${i} did not zoom`);
    }
  });

  test('the driver is never written to', () => {
    const { scales, pan } = makeGrid(4);
    pan(2, 40);
    assert.equal(scales[2].writes, 0);
  });

  test('a pan writes only the offset, and a zoom only the spacing', () => {
    // Each setter that fires is an announcement back from every pane, so writing
    // both on every gesture would double the traffic on the common one.
    const { scales, pan, zoom, prime } = makeGrid(3);
    prime();
    pan(0, 40);
    assert.equal(scales[1].offsetWrites, 1);
    assert.equal(scales[1].spacingWrites, 0, 'a pan rewrote the zoom level');

    scales[1].resetWrites();
    zoom(0, 3);
    assert.equal(scales[1].spacingWrites, 1);
    assert.equal(scales[1].offsetWrites, 0, 'a zoom rewrote the scroll position');
  });

  test('a pane already showing the scale is left alone', () => {
    const { scales, pan, prime } = makeGrid(3);
    prime();
    pan(0, 40);
    assert.equal(scales[1].writes, 1);
    pan(0, 40);
    assert.equal(scales[1].writes, 1, 'wrote a value the pane already held');
  });

  test('many reports inside one frame collapse to a single broadcast', () => {
    const { sync, scales, clock, prime } = makeGrid(4);
    prime();
    for (let i = 1; i <= 20; i++) sync.report({ index: 0, scale: { barSpacing: 6, rightOffset: 10 + i } });
    clock.frame();
    assert.equal(scales[1].offsetWrites, 1);
    assert.equal(scales[1].current.rightOffset, 30, 'the last report of the frame should win');
  });

  test('a second pane can take over mid-gesture', () => {
    // The hazard the first version had here was a quarter-second deaf window: a
    // time-based "we are applying" guard ignored a genuine grab on another pane
    // for 250ms. Nothing here is timed.
    const { scales, pan, flushAnnouncements, clock, prime } = makeGrid(3);
    prime();
    pan(0, 40);
    flushAnnouncements();
    clock.frame();

    pan(1, 80);
    assert.equal(scales[2].current.rightOffset, 80);
  });
});

describe('echoes', () => {
  test('a pane written to does not pay for a read', () => {
    const { scales, pan, flushAnnouncements } = makeGrid(4);
    pan(0, 40);
    const before = scales[1].reads;
    flushAnnouncements();
    assert.equal(scales[1].reads, before, 'follower read its scale to report a move we made');
  });

  test('an echo is not rebroadcast', () => {
    const { scales, pan, flushAnnouncements, clock, prime } = makeGrid(4);
    prime();
    pan(0, 40);
    const written = scales.slice(1).map((s) => s.writes);
    flushAnnouncements();
    clock.frame();
    for (let i = 1; i < 4; i++) {
      assert.equal(scales[i].writes, written[i - 1], `pane ${i} was written again by its own echo`);
    }
  });

  test('two writes in a row owe two announcements', () => {
    // A boolean flag cleared by the first echo would let the second through as
    // though the user had grabbed that pane, and the grid would fight itself.
    const { sync, pan, prime } = makeGrid(3);
    prime();
    pan(0, 40);
    pan(0, 50);
    assert.equal(sync.shouldReport(1), false);
    assert.equal(sync.shouldReport(1), false);
    assert.equal(sync.shouldReport(1), true, 'a third announcement is the user, not us');
  });

  test('an echo that outlives its accounting is still not treated as a gesture', () => {
    // The count is deliberately bounded, so it can be wrong. What makes that
    // safe is that a pane reporting exactly the scale we gave it is dropped on
    // equality, whatever the count says.
    const { sync, scales, pan, prime } = makeGrid(3);
    prime();
    pan(0, 40);
    const written = scales[2].writes;
    for (let i = 0; i < 8; i++) sync.shouldReport(1); // drain the count and then some
    sync.report({ index: 1, scale: scales[1].current });
    assert.equal(scales[2].writes, written, 'an echo was rebroadcast as a gesture');
  });

  test('a write that changes nothing does not swallow the next real gesture', () => {
    // The library clamps bar spacing to its own limits, so a pane already at one
    // can be written to and announce nothing at all. The expectation that leaves
    // behind is cleared when the panes are reconciled.
    const { sync, scales, pan, settle } = makeGrid(3);
    pan(0, 40);
    scales[1].pending = 0; // it declined to move, and said nothing
    settle();

    assert.equal(sync.shouldReport(1), true, 'pane 1 is still silenced after the gesture ended');
  });
});

describe('panes the library clamps', () => {
  test('a pane pinned at its zoom limit is not mistaken for one already there', () => {
    // This is the case that made the previous transport unusable, arriving via
    // a mechanism that can be lived with. A pane that cannot zoom out past 4
    // stays at 4 while the grid goes to 2. Believing our own write would mean
    // never writing to it again — so when the grid comes back within its range,
    // it would sit at the wrong zoom for good.
    const { scales, zoom, clock } = makeGrid(3, { minBarSpacing: { 1: 4 } });

    zoom(0, 2);
    assert.equal(scales[1].current.barSpacing, 4, 'clamped, as a real chart would');
    clock.advance(RECONCILE_MS); // the engine looks at where the panes really are

    zoom(0, 8);
    assert.equal(scales[1].current.barSpacing, 8, 'a clamped pane never rejoined the grid');
  });

  test('a clamped pane still receives writes rather than being written off', () => {
    // No detection, no gating, no special case: every chart can accept a bar
    // spacing, so the engine never has to decide whether this one can keep up.
    const { scales, zoom, clock } = makeGrid(3, { minBarSpacing: { 1: 4 } });
    for (let i = 0; i < 5; i++) {
      zoom(0, 3 - i * 0.2);
      clock.advance(RECONCILE_MS);
    }
    assert.ok(scales[1].spacingWrites >= 5, 'a pane at its limit stopped being told where the grid is');
    assert.equal(scales[2].current.barSpacing, 3 - 4 * 0.2, 'a pane with no limit followed exactly');
  });

  test('a short history is not a special case at all', () => {
    // The point of syncing bar spacing and right offset rather than a date
    // range. A symbol that listed last month holds thirty bars; it shows its
    // thirty bars at the shared zoom, right-aligned with everything else, and
    // no part of the engine needs to know that.
    const { scales, pan, zoom } = makeGrid(3);
    zoom(0, 3);
    pan(0, 200);
    for (let i = 1; i < 3; i++) {
      assert.deepEqual(scales[i].current, { barSpacing: 3, rightOffset: 200 });
    }
  });
});

describe('lifecycle', () => {
  test('switching following off stops broadcasts', () => {
    const { sync, scales, pan } = makeGrid(3);
    sync.setEnabled(false);
    pan(0, 40);
    assert.equal(scales[1].writes, 0);

    sync.setEnabled(true);
    pan(0, 50);
    assert.ok(scales[1].writes > 0, 'nothing followed after following was switched back on');
    assert.equal(scales[1].current.rightOffset, 50);
  });

  test('switching following off clears outstanding expectations', () => {
    // Otherwise the first gesture after switching it back on is swallowed by an
    // echo that is never coming.
    const { sync, pan } = makeGrid(3);
    pan(0, 40);
    sync.setEnabled(false);
    sync.setEnabled(true);
    assert.equal(sync.shouldReport(1), true);
  });

  test('reset forgets where the panes were', () => {
    const { sync, scales, pan, prime } = makeGrid(3);
    prime();
    pan(0, 40);
    assert.equal(scales[1].current.rightOffset, 40);

    // A new timeframe rebuilds every series, so the panes move on their own as
    // they reload. A belief carried across that would leave one behind.
    sync.reset();
    scales[1].setRightOffset(5);
    scales[1].pending = 0;
    scales[1].resetWrites();

    pan(0, 40);
    assert.equal(scales[1].current.rightOffset, 40, 'a stale belief left the pane behind');
  });

  test('reset drops a queued frame', () => {
    const { sync, scales, clock } = makeGrid(3);
    sync.report({ index: 0, scale: { barSpacing: 3, rightOffset: 40 } });
    sync.reset();
    clock.frame();
    assert.equal(scales[1].writes, 0);
  });

  test('destroy cancels the pending frame and timer', () => {
    const { sync, scales, clock } = makeGrid(3);
    sync.report({ index: 0, scale: { barSpacing: 3, rightOffset: 40 } });
    sync.destroy();
    clock.frame();
    clock.advance(RECONCILE_MS * 4);
    assert.equal(scales[1].writes, 0);
  });

  test('a detached pane stops being written to', () => {
    const { sync, scales, pan } = makeGrid(3);
    sync.detach(1);
    pan(0, 40);
    assert.equal(scales[1].writes, 0);
    assert.ok(scales[2].writes > 0);
  });

  test('a pane torn down mid-gesture does not stop the others', () => {
    const { scales, pan } = makeGrid(4);
    scales[1].throwOnWrite = true;
    pan(0, 40);
    assert.ok(scales[2].writes > 0);
    assert.ok(scales[3].writes > 0);
  });

  test('a pane that throws when read does not stop the reconcile', () => {
    const { sync, scales, pan, clock } = makeGrid(4);
    pan(0, 40);
    scales[1].throwOnRead = true;
    clock.advance(RECONCILE_MS);
    // Pane 2 was still reconciled despite pane 1 blowing up ahead of it.
    assert.equal(sync.shouldReport(2), true);
  });
});

describe('cost', () => {
  let grid: ReturnType<typeof makeGrid>;
  beforeEach(() => { grid = makeGrid(8); });

  test('a sixty-step pan writes once per pane per step and reads nothing', () => {
    const { scales, pan, flushAnnouncements, clock, prime } = grid;
    prime();
    scales.forEach((s) => { s.reads = 0; });
    for (let i = 1; i <= 60; i++) {
      pan(0, 100 + i);
      flushAnnouncements();
      clock.frame();
    }

    const writes = scales.slice(1).reduce((n, s) => n + s.writes, 0);
    const reads = scales.slice(1).reduce((n, s) => n + s.reads, 0);

    assert.equal(writes, 60 * 7, 'a follower was written to more than once per step');
    assert.equal(reads, 0, `followers paid ${reads} cross-iframe reads to report moves we made`);
  });
});

describe('granular sync options', () => {
  let grid: ReturnType<typeof makeGrid>;
  beforeEach(() => { grid = makeGrid(3); });

  test('when syncTime is false, panning pane 0 does not pan other panes', () => {
    const { sync, scales, pan, clock } = grid;
    sync.setSyncTime(false);
    pan(0, 42);
    clock.frame();
    assert.equal(scales[1].offsetWrites, 0);
    assert.equal(scales[2].offsetWrites, 0);
  });

  test('when syncTime is false, zooming pane 0 still zooms other panes', () => {
    const { sync, scales, zoom, clock } = grid;
    sync.setSyncTime(false);
    zoom(0, 15);
    clock.frame();
    assert.equal(scales[1].spacingWrites, 1);
    assert.equal(scales[2].spacingWrites, 1);
  });

  test('when syncDateRange is false, zooming pane 0 does not zoom other panes', () => {
    const { sync, scales, zoom, clock } = grid;
    sync.setSyncDateRange(false);
    zoom(0, 15);
    clock.frame();
    assert.equal(scales[1].spacingWrites, 0);
    assert.equal(scales[2].spacingWrites, 0);
  });

  test('when syncDateRange is false, panning pane 0 still pans other panes', () => {
    const { sync, scales, pan, clock } = grid;
    sync.setSyncDateRange(false);
    pan(0, 42);
    clock.frame();
    assert.equal(scales[1].offsetWrites, 1);
    assert.equal(scales[2].offsetWrites, 1);
  });

  test('syncActivePane forces followers to match active pane scale', () => {
    const { sync, scales } = grid;
    scales[0].setBarSpacing(20);
    scales[0].setRightOffset(55);
    sync.syncActivePane(0);
    assert.equal(scales[1].spacingWrites, 1);
    assert.equal(scales[1].offsetWrites, 1);
  });
});

