/**
 * Pure Squarified Treemap layout engine and color scales for Crypto Heatmap.
 * Based on the Bruls, Huizing, van Wijk algorithm (2000).
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Weighted<T> {
  item: T;
  weight: number;
}

export interface Positioned<T> extends Rect {
  item: T;
  weight: number;
}

/**
 * High-performance Squarified Treemap layout.
 * Optimizes tile aspect ratios to be as close to 1:1 as possible.
 */
export function squarifyTreemap<T>(
  items: Weighted<T>[],
  rect: Rect,
  gap = 0
): Positioned<T>[] {
  if (!items.length || rect.width <= 0 || rect.height <= 0) return [];
  if (items.length === 1) {
    return [
      {
        ...items[0],
        x: rect.x + gap / 2,
        y: rect.y + gap / 2,
        width: Math.max(0, rect.width - gap),
        height: Math.max(0, rect.height - gap),
      },
    ];
  }

  const validItems = items.filter((it) => it.weight > 0);
  if (!validItems.length) return [];

  const totalArea = rect.width * rect.height;
  const totalWeight = validItems.reduce((sum, it) => sum + it.weight, 0);
  if (totalWeight <= 0) return [];

  const normalized = [...validItems]
    .sort((a, b) => b.weight - a.weight)
    .map((it) => ({
      item: it.item,
      weight: it.weight,
      area: (it.weight / totalWeight) * totalArea,
    }));

  const results: Positioned<T>[] = [];
  let currentRect = { ...rect };
  let row: typeof normalized = [];

  function worst(rowItems: typeof normalized, side: number): number {
    if (!rowItems.length) return Number.POSITIVE_INFINITY;
    const rowArea = rowItems.reduce((sum, it) => sum + it.area, 0);
    if (rowArea <= 0 || side <= 0) return Number.POSITIVE_INFINITY;
    const sideSq = side * side;
    const rowAreaSq = rowArea * rowArea;
    let maxAspect = 0;
    for (const it of rowItems) {
      if (it.area <= 0) continue;
      const aspect = Math.max((sideSq * it.area) / rowAreaSq, rowAreaSq / (sideSq * it.area));
      if (aspect > maxAspect) maxAspect = aspect;
    }
    return maxAspect;
  }

  function layoutRow(rowItems: typeof normalized, r: Rect): Rect {
    if (!rowItems.length) return r;
    const rowArea = rowItems.reduce((sum, it) => sum + it.area, 0);
    const isHorizontal = r.width >= r.height;
    const side = isHorizontal ? r.height : r.width;
    if (side <= 0) return r;
    const thickness = Math.max(0, rowArea / side);

    let offset = 0;
    for (const it of rowItems) {
      const itemLen = Math.max(0, (it.area / rowArea) * side);
      const rawX = isHorizontal ? r.x : r.x + offset;
      const rawY = isHorizontal ? r.y + offset : r.y;
      const rawW = isHorizontal ? thickness : itemLen;
      const rawH = isHorizontal ? itemLen : thickness;

      results.push({
        item: it.item,
        weight: it.weight,
        x: rawX + gap / 2,
        y: rawY + gap / 2,
        width: Math.max(0, rawW - gap),
        height: Math.max(0, rawH - gap),
      });
      offset += itemLen;
    }

    if (isHorizontal) {
      return {
        x: r.x + thickness,
        y: r.y,
        width: Math.max(0, r.width - thickness),
        height: r.height,
      };
    } else {
      return {
        x: r.x,
        y: r.y + thickness,
        width: r.width,
        height: Math.max(0, r.height - thickness),
      };
    }
  }

  for (const it of normalized) {
    const side = Math.min(currentRect.width, currentRect.height);
    if (side <= 0) break;
    const currentWorst = worst(row, side);
    const nextWorst = worst([...row, it], side);

    if (row.length === 0 || nextWorst <= currentWorst) {
      row.push(it);
    } else {
      currentRect = layoutRow(row, currentRect);
      row = [it];
    }
  }

  if (row.length > 0) {
    layoutRow(row, currentRect);
  }

  return results;
}

export interface LegendBand {
  id: string;
  label: string;
  colorDark: string;
  colorLight: string;
  color: string;
  matches: (val: number | null) => boolean;
}

// 7-tier segment color scale matching WOWS stock heatmap & TradingView standard
export const BANDS: LegendBand[] = [
  {
    id: 'deep-loss',
    label: '≤ −5%',
    colorDark: '#8c1d24',
    colorLight: '#a61b29',
    color: '#8c1d24',
    matches: (v) => v != null && v <= -5,
  },
  {
    id: 'loss',
    label: '−5% to −2%',
    colorDark: '#dc2626',
    colorLight: '#e33d4e',
    color: '#dc2626',
    matches: (v) => v != null && v > -5 && v <= -2,
  },
  {
    id: 'slight-loss',
    label: '−2% to −0.2%',
    colorDark: '#6e272e',
    colorLight: '#b54854',
    color: '#6e272e',
    matches: (v) => v != null && v > -2 && v < -0.2,
  },
  {
    id: 'flat',
    label: '−0.2% to +0.2%',
    colorDark: '#282c37',
    colorLight: '#9699a1',
    color: '#282c37',
    matches: (v) => v != null && v >= -0.2 && v <= 0.2,
  },
  {
    id: 'slight-gain',
    label: '+0.2% to +2%',
    colorDark: '#1b4d36',
    colorLight: '#2f8f68',
    color: '#1b4d36',
    matches: (v) => v != null && v > 0.2 && v < 2,
  },
  {
    id: 'gain',
    label: '+2% to +5%',
    colorDark: '#16a34a',
    colorLight: '#1ba85d',
    color: '#16a34a',
    matches: (v) => v != null && v >= 2 && v < 5,
  },
  {
    id: 'deep-gain',
    label: '≥ +5%',
    colorDark: '#056636',
    colorLight: '#056636',
    color: '#056636',
    matches: (v) => v != null && v >= 5,
  },
];

export function getTileColor(change: number | null, isLight = false): string {
  if (change == null || !Number.isFinite(change)) {
    return isLight ? '#9699a1' : '#282c37';
  }
  const match = BANDS.find((b) => b.matches(change));
  if (!match) return isLight ? '#9699a1' : '#282c37';
  return isLight ? match.colorLight : match.colorDark;
}

export function formatChange(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
}
