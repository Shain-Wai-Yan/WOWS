/**
 * The arrangements the chart grid can take, mirroring TradingView's own layout
 * picker: for any given number of charts there is usually more than one sensible
 * way to place them, and which one is right depends on what is being compared.
 * Four symbols side by side reads differently from four stacked, and a wide
 * "one big plus three small" is how most people actually watch a lead symbol
 * against its peers.
 *
 * Pure and import-free, like `lib/symbol-logo.ts`, so the test runner can load
 * it directly.
 *
 * Each layout is expressed as CSS `grid-template-areas` rows, using one letter
 * per pane in the order `a, b, c, …`. That single description drives three
 * things at once — the real grid, the picker's preview icon (a miniature built
 * from the same string), and the pane count — so a layout cannot be added in a
 * shape where those three disagree.
 */

/** Pane slot names, in the order panes are assigned. */
export const SLOTS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface ChartLayout {
  /** Stable id, persisted in localStorage. */
  id: string;
  /** How many panes this arrangement holds. */
  count: number;
  /** Rows of `grid-template-areas`, e.g. `['a b', 'c d']`. */
  areas: string[];
  /** Describes the shape for assistive tech and the button tooltip. */
  label: string;
}

export const CHART_LAYOUTS: ChartLayout[] = [
  { id: '1', count: 1, areas: ['a'], label: 'Single chart' },

  { id: '2-cols', count: 2, areas: ['a b'], label: 'Two side by side' },
  { id: '2-rows', count: 2, areas: ['a', 'b'], label: 'Two stacked' },

  { id: '3-cols', count: 3, areas: ['a b c'], label: 'Three side by side' },
  { id: '3-rows', count: 3, areas: ['a', 'b', 'c'], label: 'Three stacked' },
  { id: '3-left', count: 3, areas: ['a b', 'a c'], label: 'One left, two right' },
  { id: '3-right', count: 3, areas: ['a c', 'b c'], label: 'Two left, one right' },
  { id: '3-bottom', count: 3, areas: ['a b', 'c c'], label: 'Two top, one below' },
  { id: '3-top', count: 3, areas: ['a a', 'b c'], label: 'One top, two below' },

  { id: '4-grid', count: 4, areas: ['a b', 'c d'], label: 'Two by two' },
  { id: '4-rows', count: 4, areas: ['a', 'b', 'c', 'd'], label: 'Four stacked' },
  { id: '4-cols', count: 4, areas: ['a b c d'], label: 'Four side by side' },
  { id: '4-left', count: 4, areas: ['a b', 'a c', 'a d'], label: 'One left, three right' },
  { id: '4-right', count: 4, areas: ['a d', 'b d', 'c d'], label: 'Three left, one right' },
  { id: '4-top', count: 4, areas: ['a a a', 'b c d'], label: 'One top, three below' },
  { id: '4-bottom', count: 4, areas: ['a b c', 'd d d'], label: 'Three top, one below' },
  { id: '4-left-pair', count: 4, areas: ['a b c', 'a b d'], label: 'Two tall left, two stacked right' },
  { id: '4-right-pair', count: 4, areas: ['a c d', 'b c d'], label: 'Two stacked left, two tall right' },
  { id: '4-top-pair', count: 4, areas: ['a b', 'c c', 'd d'], label: 'Two top, two full-width below' },

  { id: '5-top', count: 5, areas: ['a a a a', 'b c d e'], label: 'One top, four below' },
  { id: '5-cols', count: 5, areas: ['a b c d e'], label: 'Five side by side' },
  { id: '5-rows', count: 5, areas: ['a', 'b', 'c', 'd', 'e'], label: 'Five stacked' },
  { id: '5-left', count: 5, areas: ['a b', 'a c', 'a d', 'a e'], label: 'One left, four right' },
  { id: '5-right', count: 5, areas: ['a e', 'b e', 'c e', 'd e'], label: 'Four left, one right' },
  { id: '5-top2-bottom3', count: 5, areas: ['a a a b b b', 'c c d d e e'], label: 'Two top, three below' },
  { id: '5-top3-bottom2', count: 5, areas: ['a a b b c c', 'd d d e e e'], label: 'Three top, two below' },
  { id: '5-bottom', count: 5, areas: ['a b c d', 'e e e e'], label: 'Four top, one below' },
  { id: '5-left-pair', count: 5, areas: ['a b c', 'a b d', 'a b e'], label: 'Two tall left, three stacked right' },
  { id: '5-right-pair', count: 5, areas: ['a d e', 'b d e', 'c d e'], label: 'Three stacked left, two tall right' },

  { id: '6-grid', count: 6, areas: ['a b c', 'd e f'], label: 'Three by two' },
  { id: '6-cols', count: 6, areas: ['a b c d e f'], label: 'Six side by side' },
  { id: '6-rows', count: 6, areas: ['a', 'b', 'c', 'd', 'e', 'f'], label: 'Six stacked' },
  { id: '6-tall', count: 6, areas: ['a b', 'c d', 'e f'], label: 'Two by three' },
  { id: '6-top', count: 6, areas: ['a a a a a', 'b c d e f'], label: 'One top, five below' },
  { id: '6-top2-bottom4', count: 6, areas: ['a a b b', 'c d e f'], label: 'Two top, four below' },
  { id: '6-top4-bottom2', count: 6, areas: ['a b c d', 'e e f f'], label: 'Four top, two below' },

  { id: '7-top3-bottom4', count: 7, areas: ['a a a a b b b b c c c c', 'd d d e e e f f f g g g'], label: 'Three top, four below' },
  { id: '7-cols', count: 7, areas: ['a b c d e f g'], label: 'Seven side by side' },
  { id: '7-left', count: 7, areas: ['a b', 'a c', 'a d', 'a e', 'a f', 'a g'], label: 'One left, six right' },
  { id: '7-top', count: 7, areas: ['a a a', 'b c d', 'e f g'], label: 'One top, six below' },

  { id: '8-grid', count: 8, areas: ['a b c d', 'e f g h'], label: 'Four by two' },
  { id: '8-tall', count: 8, areas: ['a b', 'c d', 'e f', 'g h'], label: 'Two by four' },
  { id: '8-cols', count: 8, areas: ['a b c d e f g h'], label: 'Eight side by side' },
  { id: '8-rows', count: 8, areas: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], label: 'Eight stacked' },
  { id: '8-left', count: 8, areas: ['a b c', 'a d e', 'a f g', 'a h h'], label: 'One left, seven right' },
];

/**
 * The arrangement offered first for each count, and the one automatic sizing
 * falls back to. Chosen as the most balanced of each group rather than the
 * first declared, because that is what a grid should look like when nobody has
 * expressed a preference.
 */
const PRIMARY: Record<number, string> = {
  1: '1', 2: '2-cols', 3: '3-cols', 4: '4-grid',
  5: '5-top', 6: '6-grid', 7: '7-top3-bottom4', 8: '8-grid',
};

export function layoutById(id: string): ChartLayout | undefined {
  return CHART_LAYOUTS.find((l) => l.id === id);
}

/**
 * `count` panes in one column, for viewports too narrow to place them beside
 * each other.
 *
 * Every arrangement in the registry declares a fixed number of columns, which
 * is correct on a desktop and wrong on a phone: `"a b" "c d"` is two columns at
 * any width, so four charts on a 390px screen are four 195px charts. Where the
 * comparison itself is the point — several symbols on one page — collapsing to
 * a single chart would remove the feature, and squeezing the grid would make it
 * illegible. Stacking keeps every chart at full width and lets the page scroll.
 *
 * Generated rather than declared because it exists for every count, and a
 * registry entry per count would be eight rows of the same idea.
 */
export function stackedLayout(count: number): ChartLayout {
  const clamped = Math.max(1, Math.min(count, 8));
  const slots = SLOTS.slice(0, clamped);
  return {
    id: `stack-${clamped}`,
    count: clamped,
    areas: slots.map((s) => s),
    label: `${clamped} stacked`,
  };
}

/** The default arrangement for `count`, clamped into the range that exists. */
export function primaryLayout(count: number): ChartLayout {
  const clamped = Math.max(1, Math.min(count, 8));
  return layoutById(PRIMARY[clamped]) ?? CHART_LAYOUTS[0];
}

/** Every arrangement holding exactly `count` panes, in declaration order. */
export function layoutsForCount(count: number): ChartLayout[] {
  return CHART_LAYOUTS.filter((l) => l.count === count);
}

/** Counts offered by the picker, up to and including `max`. */
export function availableCounts(max: number): number[] {
  const counts = new Set(CHART_LAYOUTS.filter((l) => l.count <= max).map((l) => l.count));
  return Array.from(counts).sort((a, b) => a - b);
}

/** The `grid-template-areas` value for a layout. */
export function templateAreas(layout: ChartLayout): string {
  return layout.areas.map((row) => `"${row}"`).join(' ');
}

/**
 * Columns and rows, derived from the areas rather than declared alongside them.
 *
 * Keeping this derived is what stops a layout from being added whose declared
 * dimensions disagree with its own shape — the grid, the preview icon and the
 * pane count all read from one description.
 */
export function templateDimensions(layout: ChartLayout): { columns: number; rows: number } {
  return {
    columns: layout.areas[0]?.trim().split(/\s+/).length ?? 1,
    rows: layout.areas.length,
  };
}
