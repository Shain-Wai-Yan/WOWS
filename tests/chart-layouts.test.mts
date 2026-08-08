/**
 * Tests for the chart-grid layout registry.
 *
 * The failure these guard against is silent and visual: a layout whose
 * `areas` rows disagree with its declared `count` renders a grid with a hole in
 * it, or drops a pane that was created and is quietly off-grid. Nothing throws
 * — the user just gets a broken-looking grid — so the invariants are asserted
 * here instead.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  CHART_LAYOUTS,
  SLOTS,
  availableCounts,
  layoutById,
  layoutsForCount,
  primaryLayout,
  sameRange,
  stackedLayout,
  templateAreas,
  templateDimensions,
} from '../lib/chart-layouts.ts';

describe('registry invariants', () => {
  test('ids are unique', () => {
    const ids = CHART_LAYOUTS.map((l) => l.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  test('every layout uses exactly `count` distinct slots, taken in order', () => {
    for (const layout of CHART_LAYOUTS) {
      const used = new Set(layout.areas.join(' ').trim().split(/\s+/));
      assert.equal(used.size, layout.count, `${layout.id} uses ${used.size} slots, declares ${layout.count}`);
      // Slots must be the first N of a,b,c… — a gap would leave a pane with no
      // grid area, which CSS places in an implicit track outside the layout.
      assert.deepEqual(
        [...used].sort(),
        SLOTS.slice(0, layout.count).slice().sort(),
        `${layout.id} does not use the first ${layout.count} slots`,
      );
    }
  });

  test('every row has the same column count', () => {
    for (const layout of CHART_LAYOUTS) {
      const widths = layout.areas.map((r) => r.trim().split(/\s+/).length);
      assert.equal(new Set(widths).size, 1, `${layout.id} has ragged rows: ${widths.join(',')}`);
    }
  });

  test('every slot forms a rectangle', () => {
    // CSS silently refuses to apply a grid-template-areas value where a name
    // is non-contiguous, falling back to no areas at all — every pane would
    // then stack in cell 1.
    for (const layout of CHART_LAYOUTS) {
      const rows = layout.areas.map((r) => r.trim().split(/\s+/));
      for (const slot of SLOTS.slice(0, layout.count)) {
        const cells: Array<[number, number]> = [];
        rows.forEach((cols, y) => cols.forEach((c, x) => { if (c === slot) cells.push([y, x]); }));
        const ys = cells.map(([y]) => y);
        const xs = cells.map(([, x]) => x);
        const area = (Math.max(...ys) - Math.min(...ys) + 1) * (Math.max(...xs) - Math.min(...xs) + 1);
        assert.equal(area, cells.length, `${layout.id} slot ${slot} is not rectangular`);
      }
    }
  });

  test('counts stay within what the grid and device ceiling support', () => {
    for (const layout of CHART_LAYOUTS) {
      assert.ok(layout.count >= 1 && layout.count <= 8, `${layout.id} count out of range`);
    }
  });
});

describe('lookup helpers', () => {
  test('primaryLayout returns a layout of the requested count', () => {
    for (let n = 1; n <= 8; n++) assert.equal(primaryLayout(n).count, n);
  });

  test('primaryLayout clamps out-of-range counts', () => {
    assert.equal(primaryLayout(0).count, 1);
    assert.equal(primaryLayout(99).count, 8);
  });

  test('layoutsForCount only returns that count', () => {
    for (let n = 1; n <= 8; n++) {
      const found = layoutsForCount(n);
      assert.ok(found.length > 0, `no layouts for ${n}`);
      for (const l of found) assert.equal(l.count, n);
    }
  });

  test('availableCounts respects the ceiling', () => {
    assert.deepEqual(availableCounts(1), [1]);
    assert.deepEqual(availableCounts(4), [1, 2, 3, 4]);
    assert.deepEqual(availableCounts(8), [1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('layoutById round-trips, and misses return undefined', () => {
    assert.equal(layoutById('4-grid')?.id, '4-grid');
    assert.equal(layoutById('nope'), undefined);
  });
});

describe('stackedLayout', () => {
  test('is always exactly one column', () => {
    // The reason it exists: a fixed-column arrangement on a phone puts four
    // charts across 390px. Stacked keeps each at full width.
    for (let n = 1; n <= 8; n++) {
      assert.equal(templateDimensions(stackedLayout(n)).columns, 1, `${n} panes`);
      assert.equal(templateDimensions(stackedLayout(n)).rows, n);
    }
  });

  test('keeps every pane, in order', () => {
    assert.deepEqual(stackedLayout(4).areas, ['a', 'b', 'c', 'd']);
    assert.equal(stackedLayout(4).count, 4);
  });

  test('clamps out-of-range counts like primaryLayout', () => {
    assert.equal(stackedLayout(0).count, 1);
    assert.equal(stackedLayout(99).count, 8);
  });

  test('satisfies the same slot invariants as the registry', () => {
    for (let n = 1; n <= 8; n++) {
      const l = stackedLayout(n);
      const used = new Set(l.areas.join(' ').trim().split(/\s+/));
      assert.equal(used.size, l.count);
      assert.deepEqual([...used].sort(), SLOTS.slice(0, l.count).slice().sort());
    }
  });

  test('produces valid grid-template-areas', () => {
    assert.equal(templateAreas(stackedLayout(3)), '"a" "b" "c"');
  });
});

describe('sameRange', () => {
  test('identical ranges match', () => {
    assert.equal(sameRange({ from: 100, to: 200 }, { from: 100, to: 200 }), true);
  });

  test('tolerates sub-second rounding', () => {
    // The guard exists because a chart rounds the range it is given to its own
    // bar grid and reports the rounded value back. An exact test would never
    // match, every pane would be rewritten every frame, and the guard would do
    // nothing at all.
    assert.equal(sameRange({ from: 100, to: 200 }, { from: 100.2, to: 199.8 }), true);
  });

  test('a real move does not match', () => {
    assert.equal(sameRange({ from: 100, to: 200 }, { from: 101, to: 201 }), false);
    assert.equal(sameRange({ from: 100, to: 200 }, { from: 100, to: 260 }), false);
  });

  test('an unknown range never matches, so a pane is written at least once', () => {
    assert.equal(sameRange(undefined, { from: 1, to: 2 }), false);
    assert.equal(sameRange({ from: 1, to: 2 }, undefined), false);
    assert.equal(sameRange(undefined, undefined), false);
  });

  test('either end moving is enough to count as a change', () => {
    assert.equal(sameRange({ from: 0, to: 100 }, { from: 0, to: 105 }), false);
    assert.equal(sameRange({ from: 0, to: 100 }, { from: -5, to: 100 }), false);
  });
});

describe('CSS output', () => {
  test('templateAreas quotes each row', () => {
    assert.equal(templateAreas(primaryLayout(4)), '"a b" "c d"');
  });

  test('templateDimensions matches the shape', () => {
    assert.deepEqual(templateDimensions(layoutById('4-grid')!), { columns: 2, rows: 2 });
    assert.deepEqual(templateDimensions(layoutById('4-left')!), { columns: 2, rows: 3 });
    assert.deepEqual(templateDimensions(layoutById('8-grid')!), { columns: 4, rows: 2 });
  });
});
