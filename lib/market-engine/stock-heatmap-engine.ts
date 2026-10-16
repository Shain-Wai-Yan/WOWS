/**
 * Pure Squarified Treemap layout engine and metric definitions for Stock Screener Heatmap.
 * Exact functional reconstruction reverse-engineered from TradingView's production engine:
 * - Module 881285: Squarify Core (Bruls, Huizing, van Wijk worst aspect ratio formula)
 * - Module 895838: buildHeatmapLayout (2-level hierarchical treemap, monoSize aspect grid)
 * - Module 827875: getGroupPadding ({ top: 24/18, right: 3, bottom: 3, left: 3 })
 * - Module 539570 / fe: Adaptive Content Node calculations (vertical centering, luminance contrast, truncation)
 * - Module 140244: LegendColorsGreenRed canonical color palette
 */

import type { ScreenerResult } from '../markets/tracked-screener.ts';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Weighted<T> {
  item: T;
  weight: number;
}

export interface Positioned<T> extends Rect {
  item: T;
  weight: number;
}

export type HeatmapMetric =
  | 'overview'
  | 'performance'
  | 'technicals'
  | 'valuation'
  | 'dividends';

export type HeatmapSizeMetric = 'marketCap' | 'volume' | 'equal';

export type HeatmapUniverseSize = 50 | 100 | 200 | 'all';

export interface LegendBand {
  id: string;
  label: string;
  shortLabel?: string;
  colorDark: string;
  colorLight: string;
  matches: (val: number | null) => boolean;
}

export interface MetricConfig {
  id: HeatmapMetric;
  label: string;
  shortLabel: string;
  ultraShortLabel: string;
  description: string;
  value: (row: ScreenerResult) => number | null;
  format: (value: number | null) => string;
  bands: LegendBand[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. TRADINGVIEW EXACT COLOR PALETTES (Module 140244 - LegendColorsGreenRed)
// ─────────────────────────────────────────────────────────────────────────────

export const TRADINGVIEW_COLORS = {
  deepLoss: { light: '#991F29', dark: '#F23645' },
  loss: { light: '#F23645', dark: '#B22833' },
  softLoss: { light: '#F77C80', dark: '#801922' },
  flat: { light: '#C9C9C9', dark: '#3D3D3D' },
  softGain: { light: '#42BD7F', dark: '#1A3326' },
  gain: { light: '#089950', dark: '#056636' },
  deepGain: { light: '#056636', dark: '#089950' },
} as const;

export const PERCENT_BANDS: LegendBand[] = [
  {
    id: 'deep-loss',
    label: '≤ −3%',
    shortLabel: '≤ −3%',
    colorDark: TRADINGVIEW_COLORS.deepLoss.dark,
    colorLight: TRADINGVIEW_COLORS.deepLoss.light,
    matches: (v) => v != null && v <= -3,
  },
  {
    id: 'loss',
    label: '−3% to −1.5%',
    shortLabel: '−1.5%',
    colorDark: TRADINGVIEW_COLORS.loss.dark,
    colorLight: TRADINGVIEW_COLORS.loss.light,
    matches: (v) => v != null && v > -3 && v <= -1.5,
  },
  {
    id: 'slight-loss',
    label: '−1.5% to −0.5%',
    shortLabel: '−0.5%',
    colorDark: TRADINGVIEW_COLORS.softLoss.dark,
    colorLight: TRADINGVIEW_COLORS.softLoss.light,
    matches: (v) => v != null && v > -1.5 && v < -0.5,
  },
  {
    id: 'flat',
    label: '−0.5% to +0.5%',
    shortLabel: '0%',
    colorDark: TRADINGVIEW_COLORS.flat.dark,
    colorLight: TRADINGVIEW_COLORS.flat.light,
    matches: (v) => v != null && v >= -0.5 && v <= 0.5,
  },
  {
    id: 'slight-gain',
    label: '+0.5% to +1.5%',
    shortLabel: '+0.5%',
    colorDark: TRADINGVIEW_COLORS.softGain.dark,
    colorLight: TRADINGVIEW_COLORS.softGain.light,
    matches: (v) => v != null && v > 0.5 && v < 1.5,
  },
  {
    id: 'gain',
    label: '+1.5% to +3%',
    shortLabel: '+1.5%',
    colorDark: TRADINGVIEW_COLORS.gain.dark,
    colorLight: TRADINGVIEW_COLORS.gain.light,
    matches: (v) => v != null && v >= 1.5 && v < 3,
  },
  {
    id: 'deep-gain',
    label: '≥ +3%',
    shortLabel: '≥ +3%',
    colorDark: TRADINGVIEW_COLORS.deepGain.dark,
    colorLight: TRADINGVIEW_COLORS.deepGain.light,
    matches: (v) => v != null && v >= 3,
  },
];

export const RSI_BANDS: LegendBand[] = [
  {
    id: 'oversold',
    label: '< 30 (Oversold)',
    shortLabel: '≤ 30',
    colorDark: '#F23645',
    colorLight: '#991F29',
    matches: (v) => v != null && v < 30,
  },
  {
    id: 'weak',
    label: '30–45 (Weak)',
    shortLabel: '30–45',
    colorDark: '#B22833',
    colorLight: '#F23645',
    matches: (v) => v != null && v >= 30 && v < 45,
  },
  {
    id: 'neutral',
    label: '45–55 (Neutral)',
    shortLabel: '50',
    colorDark: '#3D3D3D',
    colorLight: '#C9C9C9',
    matches: (v) => v != null && v >= 45 && v <= 55,
  },
  {
    id: 'strong',
    label: '55–70 (Strong)',
    shortLabel: '55–70',
    colorDark: '#056636',
    colorLight: '#089950',
    matches: (v) => v != null && v > 55 && v <= 70,
  },
  {
    id: 'overbought',
    label: '> 70 (Overbought)',
    shortLabel: '≥ 70',
    colorDark: '#089950',
    colorLight: '#056636',
    matches: (v) => v != null && v > 70,
  },
];

export const EPS_BANDS: LegendBand[] = [
  {
    id: 'deep-loss',
    label: '≤ −20%',
    shortLabel: '≤ −20%',
    colorDark: '#F23645',
    colorLight: '#991F29',
    matches: (v) => v != null && v <= -20,
  },
  {
    id: 'loss',
    label: '−20% to 0%',
    shortLabel: '−10%',
    colorDark: '#B22833',
    colorLight: '#F23645',
    matches: (v) => v != null && v > -20 && v < 0,
  },
  {
    id: 'flat',
    label: '0% to +5%',
    shortLabel: '0%',
    colorDark: '#3D3D3D',
    colorLight: '#C9C9C9',
    matches: (v) => v != null && v >= 0 && v < 5,
  },
  {
    id: 'gain',
    label: '+5% to +20%',
    shortLabel: '+10%',
    colorDark: '#056636',
    colorLight: '#089950',
    matches: (v) => v != null && v >= 5 && v < 20,
  },
  {
    id: 'deep-gain',
    label: '≥ +20%',
    shortLabel: '≥ +20%',
    colorDark: '#089950',
    colorLight: '#056636',
    matches: (v) => v != null && v >= 20,
  },
];

export const DIVIDEND_BANDS: LegendBand[] = [
  {
    id: 'none',
    label: '0%',
    shortLabel: '0%',
    colorDark: '#3D3D3D',
    colorLight: '#C9C9C9',
    matches: (v) => v == null || v <= 0,
  },
  {
    id: 'low',
    label: '0%–1.5%',
    shortLabel: '1%',
    colorDark: '#1A3326',
    colorLight: '#42BD7F',
    matches: (v) => v != null && v > 0 && v < 1.5,
  },
  {
    id: 'medium',
    label: '1.5%–3.5%',
    shortLabel: '2.5%',
    colorDark: '#056636',
    colorLight: '#089950',
    matches: (v) => v != null && v >= 1.5 && v < 3.5,
  },
  {
    id: 'high',
    label: '3.5%–5%',
    shortLabel: '4%',
    colorDark: '#089950',
    colorLight: '#056636',
    matches: (v) => v != null && v >= 3.5 && v < 5,
  },
  {
    id: 'very-high',
    label: '≥ 5%',
    shortLabel: '≥ 5%',
    colorDark: '#089950',
    colorLight: '#056636',
    matches: (v) => v != null && v >= 5,
  },
];

export function formatChange(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
}

export const STOCK_METRICS: Record<HeatmapMetric, MetricConfig> = {
  overview: {
    id: 'overview',
    label: 'Daily change',
    shortLabel: '1D Change',
    ultraShortLabel: '1D',
    description: 'Daily percentage price change',
    value: (r) => r.changePercent,
    format: formatChange,
    bands: PERCENT_BANDS,
  },
  performance: {
    id: 'performance',
    label: '1 month return',
    shortLabel: '1M Perf',
    ultraShortLabel: '1M',
    description: 'Trailing 1-month percentage return',
    value: (r) => r.perf1M,
    format: formatChange,
    bands: PERCENT_BANDS,
  },
  technicals: {
    id: 'technicals',
    label: 'RSI (14)',
    shortLabel: 'RSI 14',
    ultraShortLabel: 'RSI',
    description: '14-day Relative Strength Index momentum indicator',
    value: (r) => r.rsi14,
    format: (v) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(1)),
    bands: RSI_BANDS,
  },
  valuation: {
    id: 'valuation',
    label: 'EPS growth (YoY)',
    shortLabel: 'EPS Growth',
    ultraShortLabel: 'EPS',
    description: 'Year-over-year Diluted EPS Growth',
    value: (r) => r.epsGrowthYoY,
    format: formatChange,
    bands: EPS_BANDS,
  },
  dividends: {
    id: 'dividends',
    label: 'Dividend yield',
    shortLabel: 'Div Yield',
    ultraShortLabel: 'Div',
    description: 'Trailing twelve-month dividend yield',
    value: (r) => r.dividendYield,
    format: (v) => (v == null || !Number.isFinite(v) ? '—' : `${v.toFixed(2)}%`),
    bands: DIVIDEND_BANDS,
  },
};

export function getStockMetricColor(
  config: MetricConfig,
  val: number | null,
  isLight = false
): string {
  if (val == null || !Number.isFinite(val)) {
    return isLight ? TRADINGVIEW_COLORS.flat.light : TRADINGVIEW_COLORS.flat.dark;
  }
  const match = config.bands.find((b) => b.matches(val));
  if (!match) return isLight ? TRADINGVIEW_COLORS.flat.light : TRADINGVIEW_COLORS.flat.dark;
  return isLight ? match.colorLight : match.colorDark;
}

export function formatCompactUSD(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(2)}K`;
  return `$${val.toFixed(2)}`;
}

export function formatVolume(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(2)}K`;
  return val.toLocaleString();
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. SQUARIFIED TREEMAP CORE ENGINE (Module 881285)
// Exact Bruls, Huizing, van Wijk worst aspect ratio formula and row layout
// ─────────────────────────────────────────────────────────────────────────────

interface InternalItem<T> {
  item: T;
  value: number;
  normalizedValue: number;
}

/**
 * Calculates worst aspect ratio for a row of items along `side` (Bruls et al. 2000).
 * max(side^2 * maxVal / sum^2, sum^2 / (side^2 * minVal))
 */
export function worstAspectRatio(
  row: { normalizedValue: number }[],
  side: number
): number {
  const len = row.length;
  if (len === 0) return Number.POSITIVE_INFINITY;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < len; i += 1) {
    const val = row[i].normalizedValue;
    if (val < min) min = val;
    if (val > max) max = val;
    sum += val;
  }
  if (sum <= 0 || min <= 0 || side <= 0) return Number.POSITIVE_INFINITY;
  const sideSq = side * side;
  const sumSq = sum * sum;
  return Math.max((sideSq * max) / sumSq, sumSq / (sideSq * min));
}

/**
 * Checks whether adding `nextItem` improves or maintains aspect ratio.
 */
export function isAspectBetter(
  row: { normalizedValue: number }[],
  nextItem: { normalizedValue: number },
  side: number
): boolean {
  if (row.length === 0) return true;
  return worstAspectRatio(row, side) >= worstAspectRatio([...row, nextItem], side);
}

export function boundsToRect(b: Bounds): { xOffset: number; yOffset: number; width: number; height: number } {
  return {
    xOffset: b.x0,
    yOffset: b.y0,
    width: b.x1 - b.x0,
    height: b.y1 - b.y0,
  };
}

export function rectToBounds(r: { xOffset: number; yOffset: number; width: number; height: number }): Bounds {
  return {
    x0: r.xOffset,
    y0: r.yOffset,
    x1: r.xOffset + r.width,
    y1: r.yOffset + r.height,
  };
}

export function getMinSide(b: Bounds): number {
  return Math.min(b.x1 - b.x0, b.y1 - b.y0);
}

/**
 * Lays out a completed row of items along the shortest side of `bounds`.
 */
export function layoutRowBounds<T>(
  row: InternalItem<T>[],
  bounds: Bounds
): (InternalItem<T> & Bounds)[] {
  const { width, height, xOffset, yOffset } = boundsToRect(bounds);
  const rowLen = row.length;
  let rowArea = 0;
  for (let i = 0; i < rowLen; i += 1) rowArea += row[i].normalizedValue;

  const results: (InternalItem<T> & Bounds)[] = [];
  if (rowArea <= 0) return results;

  if (width >= height) {
    const thickness = height > 0 ? rowArea / height : 0;
    let d = yOffset;
    for (let i = 0; i < rowLen; i += 1) {
      const item = row[i];
      const step = thickness > 0 ? item.normalizedValue / thickness : 0;
      const nextD = d + step;
      results.push({
        ...item,
        x0: xOffset,
        y0: d,
        x1: xOffset + thickness,
        y1: nextD,
      });
      d = nextD;
    }
  } else {
    const thickness = width > 0 ? rowArea / width : 0;
    let p = xOffset;
    for (let i = 0; i < rowLen; i += 1) {
      const item = row[i];
      const step = thickness > 0 ? item.normalizedValue / thickness : 0;
      const nextP = p + step;
      results.push({
        ...item,
        x0: p,
        y0: yOffset,
        x1: nextP,
        y1: yOffset + thickness,
      });
      p = nextP;
    }
  }

  return results;
}

/**
 * Cuts the used row slice off `bounds`, returning the remaining available bounds.
 */
export function cutRemainingBounds(bounds: Bounds, rowArea: number): Bounds {
  const { width, height, xOffset, yOffset } = boundsToRect(bounds);
  if (width >= height) {
    const thickness = height > 0 ? rowArea / height : 0;
    return rectToBounds({
      xOffset: xOffset + thickness,
      yOffset,
      width: Math.max(0, width - thickness),
      height,
    });
  } else {
    const thickness = width > 0 ? rowArea / width : 0;
    return rectToBounds({
      xOffset,
      yOffset: yOffset + thickness,
      width,
      height: Math.max(0, height - thickness),
    });
  }
}

/**
 * Squarifies a list of weighted items within the target rectangular bounds.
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
        item: items[0].item,
        weight: items[0].weight,
        x: rect.x + gap / 2,
        y: rect.y + gap / 2,
        width: Math.max(0, rect.width - gap),
        height: Math.max(0, rect.height - gap),
      },
    ];
  }

  const valid = items.filter((it) => it.weight > 0);
  if (!valid.length) return [];

  const totalArea = rect.width * rect.height;
  const totalWeight = valid.reduce((sum, it) => sum + it.weight, 0);
  if (totalWeight <= 0) return [];

  const normalized: InternalItem<T>[] = [...valid]
    .sort((a, b) => b.weight - a.weight)
    .map((it) => ({
      item: it.item,
      weight: it.weight,
      value: it.weight,
      normalizedValue: (it.weight / totalWeight) * totalArea,
    }));

  let unplaced = normalized;
  let row: InternalItem<T>[] = [];
  let currentBounds: Bounds = {
    x0: rect.x,
    y0: rect.y,
    x1: rect.x + rect.width,
    y1: rect.y + rect.height,
  };
  const placed: (InternalItem<T> & Bounds)[] = [];

  while (unplaced.length > 0) {
    const side = getMinSide(currentBounds);
    if (side <= 0) break;

    const nextItem = unplaced[0];
    const rest = unplaced.slice(1);

    if (row.length === 0 || isAspectBetter(row, nextItem, side)) {
      row.push(nextItem);
      unplaced = rest;
    } else {
      let rowArea = 0;
      for (let i = 0; i < row.length; i += 1) rowArea += row[i].normalizedValue;
      const rowPlaced = layoutRowBounds(row, currentBounds);
      for (let i = 0; i < rowPlaced.length; i += 1) placed.push(rowPlaced[i]);
      currentBounds = cutRemainingBounds(currentBounds, rowArea);
      row = [];
    }
  }

  if (row.length > 0) {
    const rowPlaced = layoutRowBounds(row, currentBounds);
    for (let i = 0; i < rowPlaced.length; i += 1) placed.push(rowPlaced[i]);
  }

  return placed.map((p) => {
    const rawW = p.x1 - p.x0;
    const rawH = p.y1 - p.y0;
    return {
      item: p.item,
      weight: p.value,
      x: p.x0 + gap / 2,
      y: p.y0 + gap / 2,
      width: Math.max(0, rawW - gap),
      height: Math.max(0, rawH - gap),
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. GROUP PADDING & HIERARCHICAL LAYOUT (Modules 827875 & 895838)
// ─────────────────────────────────────────────────────────────────────────────

export const DESKTOP_GROUP_PADDING: Padding = { top: 24, right: 3, bottom: 3, left: 3 };
export const COMPACT_GROUP_PADDING: Padding = { top: 18, right: 3, bottom: 3, left: 3 };

export function getGroupPadding(width: number): Padding {
  return width >= 768 ? DESKTOP_GROUP_PADDING : COMPACT_GROUP_PADDING;
}

export function clampRectToBounds(rect: Bounds, container: Bounds): Bounds {
  const x0 = Math.max(container.x0, Math.min(rect.x0, container.x1));
  const y0 = Math.max(container.y0, Math.min(rect.y0, container.y1));
  return {
    x0,
    y0,
    x1: Math.max(x0, Math.min(rect.x1, container.x1)),
    y1: Math.max(y0, Math.min(rect.y1, container.y1)),
  };
}

/**
 * Prime factor aspect ratio optimizer for equal sizing (Module 895838 `monoSize`).
 */
function isPrime(num: number): boolean {
  const n = Math.abs(num);
  if (!Number.isInteger(n) || n < 2) return false;
  for (let i = 2; i * i <= n; i += 1) {
    if (n % i === 0) return false;
  }
  return true;
}

function nextNonPrime(num: number): number {
  let n = num;
  while (isPrime(n)) n += 1;
  return n;
}

function findGridFactors(total: number, minCols: number, maxCols: number): [number, number] {
  let c = Math.ceil(minCols);
  let r = Math.floor(maxCols);
  while (c > 1 && total % c !== 0) c -= 1;
  while (r < Math.ceil(total) && total % r !== 0) r += 1;
  return [c, r];
}

/**
 * Calculates optimal grid columns and rows for equal-sized blocks (monoSize mode).
 */
export function calculateMonoSizeGrid(
  containerW: number,
  containerH: number,
  count: number
): [number, number, number, number] {
  if (count <= 1) return [containerW, containerH, 1, 1];
  const aspect = containerW / containerH;
  if (count === 2) {
    return aspect >= 1
      ? [containerW / 2, containerH, 2, 1]
      : [containerW, containerH / 2, 1, 2];
  }
  const sqrt = Math.sqrt(count);
  if (aspect >= 0.6 && aspect <= 1.6 && Number.isInteger(sqrt)) {
    return [containerW / sqrt, containerH / sqrt, sqrt, sqrt];
  }
  if (aspect > 1 && Math.ceil(aspect) >= count) {
    return [containerW / count, containerH, count, 1];
  }
  if (aspect < 1 && Math.ceil(1 / aspect) >= count) {
    return [containerW, containerH / count, 1, count];
  }

  let adjustedCount = nextNonPrime(count);
  let [cols, rows] = [Math.ceil(sqrt), Math.ceil(sqrt)];
  let cellAspect = cols / rows;

  while ((cellAspect < 0.2 || cellAspect > 5) && rows !== 1) {
    if (!Number.isInteger(sqrt)) {
      [rows, cols] = findGridFactors(adjustedCount, sqrt, sqrt);
    }
    let [cTry, rTry] = [cols, rows];
    adjustedCount = Math.max(adjustedCount, cols * rows);
    while (cols < count || rows > 1) {
      const curRatio = cTry / rTry;
      if (!(Math.abs(2 - curRatio) < Math.abs(2 - cellAspect))) break;
      cellAspect = curRatio;
      [cols, rows] = [cTry, rTry];
      [rTry, cTry] = findGridFactors(adjustedCount, rTry, cTry);
    }
    adjustedCount = nextNonPrime(adjustedCount + 1);
  }

  if (rows === 1) cols = count;
  else if (cols === 1) rows = count;
  if (aspect < 1) [cols, rows] = [rows, cols];

  return [containerW / cols, containerH / rows, cols, rows];
}

export interface HeatmapLayoutSymbol {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
  data: ScreenerResult;
}

export interface HeatmapLayoutGroup {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  headerHeight?: number;
  value: number;
  symbols: Record<string, HeatmapLayoutSymbol>;
}

export interface HeatmapLayoutOutput {
  symbols?: Record<string, HeatmapLayoutSymbol>;
  groups?: Record<string, HeatmapLayoutGroup>;
}

/**
 * 2-Level Hierarchical Treemap Builder matching TradingView's module 895838 (`buildHeatmapLayout`).
 * Bounds: { x0: 2, y0: 2, x1: width - 2, y1: height - 2 }
 * Slices Sectors first, then squarifies child symbols inside sector inner rects.
 */
export function buildHeatmapLayout(params: {
  rows: ScreenerResult[];
  width: number;
  height: number;
  sizeBy: HeatmapSizeMetric;
  fallbackWeight: number;
  grouped: boolean;
  isolatedSector?: string | null;
  monoSize?: boolean;
}): HeatmapLayoutOutput {
  const {
    rows,
    width,
    height,
    sizeBy,
    fallbackWeight,
    grouped,
    isolatedSector = null,
    monoSize = false,
  } = params;

  // TradingView 2px canvas edge inset
  const bounds: Bounds = {
    x0: 2,
    y0: 2,
    x1: Math.max(4, width - 2),
    y1: Math.max(4, height - 2),
  };

  const groupPadding = getGroupPadding(width);

  // Grouped mode (Sectors -> Stocks)
  if (grouped && !isolatedSector) {
    const groupMap = new Map<string, ScreenerResult[]>();
    for (const r of rows) {
      const sector = normalizeStockSector(r.sector);
      const list = groupMap.get(sector) ?? [];
      list.push(r);
      groupMap.set(sector, list);
    }

    const groupWeights: { id: string; value: number }[] = [];
    groupMap.forEach((sectorRows, sectorName) => {
      let sum = 0;
      for (const r of sectorRows) {
        sum += calculateStockWeight(r, sizeBy, fallbackWeight);
      }
      groupWeights.push({
        id: sectorName,
        value: monoSize ? 1 / groupMap.size : sum,
      });
    });

    groupWeights.sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));

    // Squarify sectors across outer canvas bounds
    const weightedGroups: Weighted<{ id: string; value: number }>[] = groupWeights.map((g) => ({
      item: g,
      weight: g.value,
    }));

    const positionedGroups = squarifyTreemap(
      weightedGroups,
      { x: bounds.x0, y: bounds.y0, width: bounds.x1 - bounds.x0, height: bounds.y1 - bounds.y0 },
      0
    );

    const groupsOutput: Record<string, HeatmapLayoutGroup> = {};

    for (const pg of positionedGroups) {
      const sectorName = pg.item.id;
      const sectorStocks = groupMap.get(sectorName) ?? [];
      const clampedGroup = clampRectToBounds(
        { x0: pg.x, y0: pg.y, x1: pg.x + pg.width, y1: pg.y + pg.height },
        bounds
      );

      const groupH = Math.max(0, clampedGroup.y1 - clampedGroup.y0);
      const sectorHeaderHeight =
        groupH < 45
          ? Math.min(16, Math.max(12, Math.floor(groupH * 0.28)))
          : groupH < 75
            ? Math.min(18, Math.max(14, Math.floor(groupH * 0.24)))
            : groupPadding.top;

      const innerBounds: Bounds = {
        x0: clampedGroup.x0 + groupPadding.left,
        y0: clampedGroup.y0 + sectorHeaderHeight,
        x1: clampedGroup.x1 - groupPadding.right,
        y1: clampedGroup.y1 - groupPadding.bottom,
      };

      const innerW = Math.max(0, innerBounds.x1 - innerBounds.x0);
      const innerH = Math.max(0, innerBounds.y1 - innerBounds.y0);

      const symbolsRecord: Record<string, HeatmapLayoutSymbol> = {};

      if (innerW > 0 && innerH > 0 && sectorStocks.length > 0) {
        if (monoSize) {
          const [cellW, cellH, cols] = calculateMonoSizeGrid(innerW, innerH, sectorStocks.length);
          sectorStocks.forEach((stock, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const tileX = innerBounds.x0 + col * cellW;
            const tileY = innerBounds.y0 + row * cellH;
            const w = Math.min(cellW, innerBounds.x1 - tileX);
            const h = Math.min(cellH, innerBounds.y1 - tileY);
            if (w > 0 && h > 0) {
              symbolsRecord[stock.symbol] = {
                id: stock.symbol,
                x: tileX,
                y: tileY,
                width: w,
                height: h,
                value: calculateStockWeight(stock, sizeBy, fallbackWeight),
                data: stock,
              };
            }
          });
        } else {
          const innerWeighted: Weighted<ScreenerResult>[] = sectorStocks.map((stock) => ({
            item: stock,
            weight: calculateStockWeight(stock, sizeBy, fallbackWeight),
          }));

          const innerPlaced = squarifyTreemap(
            innerWeighted,
            { x: innerBounds.x0, y: innerBounds.y0, width: innerW, height: innerH },
            0
          );

          for (const tile of innerPlaced) {
            const stock = tile.item;
            symbolsRecord[stock.symbol] = {
              id: stock.symbol,
              x: tile.x,
              y: tile.y,
              width: tile.width,
              height: tile.height,
              value: tile.weight,
              data: stock,
            };
          }
        }
      }

      groupsOutput[sectorName] = {
        id: sectorName,
        name: sectorName,
        x: clampedGroup.x0,
        y: clampedGroup.y0,
        width: Math.max(0, clampedGroup.x1 - clampedGroup.x0),
        height: Math.max(0, clampedGroup.y1 - clampedGroup.y0),
        headerHeight: sectorHeaderHeight,
        value: pg.item.value,
        symbols: symbolsRecord,
      };
    }

    return { groups: groupsOutput };
  }

  // Flat or Isolated Sector Layout
  const targetRows = isolatedSector
    ? rows.filter((r) => normalizeStockSector(r.sector) === isolatedSector)
    : rows;

  const canvasW = Math.max(0, bounds.x1 - bounds.x0);
  const canvasH = Math.max(0, bounds.y1 - bounds.y0);
  const symbolsOutput: Record<string, HeatmapLayoutSymbol> = {};

  if (targetRows.length > 0 && canvasW > 0 && canvasH > 0) {
    if (monoSize) {
      const [cellW, cellH, cols] = calculateMonoSizeGrid(canvasW, canvasH, targetRows.length);
      targetRows.forEach((stock, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const tileX = bounds.x0 + col * cellW;
        const tileY = bounds.y0 + row * cellH;
        const w = Math.min(cellW, bounds.x1 - tileX);
        const h = Math.min(cellH, bounds.y1 - tileY);
        if (w > 0 && h > 0) {
          symbolsOutput[stock.symbol] = {
            id: stock.symbol,
            x: tileX,
            y: tileY,
            width: w,
            height: h,
            value: calculateStockWeight(stock, sizeBy, fallbackWeight),
            data: stock,
          };
        }
      });
    } else {
      const flatWeighted: Weighted<ScreenerResult>[] = targetRows.map((stock) => ({
        item: stock,
        weight: calculateStockWeight(stock, sizeBy, fallbackWeight),
      }));

      const placed = squarifyTreemap(
        flatWeighted,
        { x: bounds.x0, y: bounds.y0, width: canvasW, height: canvasH },
        0
      );

      for (const tile of placed) {
        const stock = tile.item;
        symbolsOutput[stock.symbol] = {
          id: stock.symbol,
          x: tile.x,
          y: tile.y,
          width: tile.width,
          height: tile.height,
          value: tile.weight,
          data: stock,
        };
      }
    }
  }

  return { symbols: symbolsOutput };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. ADAPTIVE CONTENT NODE ENGINE (Module 539570 / fe)
// Vertical centering, dynamic luminance contrast, text truncation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * TradingView Perceived Luminance Formula (Module 539570 - Dt):
 * 0.2126 * R + 0.7152 * G + 0.0722 * B
 * Luminance >= 140 -> dark text (#0f0f0f), else white text (#ffffff)
 */
export function getLuminance(hexColor: string): number {
  const clean = hexColor.replace('#', '');
  const hex = parseInt(clean, 16);
  if (Number.isNaN(hex)) return 0;
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastingTextColor(bgColor: string): string {
  return getLuminance(bgColor) >= 140 ? '#0f0f0f' : '#ffffff';
}

export interface ContentBlock {
  type: 'logo' | 'title' | 'value';
  height: number;
  marginBottom: number;
  yCenter: number;
  fontSize?: number;
  text?: string;
  size?: number;
}

/**
 * Truncates text with ellipsis if it exceeds available pixel width (Module 539570 - xt).
 * Short stock tickers (<= 4 chars) are preserved without destructive ellipsis clipping.
 */
export function truncateText(
  text: string,
  availableWidth: number,
  charWidth = 7
): string {
  if (text.length <= 4) return text;
  if (text.length * charWidth <= availableWidth) return text;
  const len = Math.max(2, Math.floor(availableWidth / charWidth) - 1);
  return `${text.slice(0, len)}…`;
}

/**
 * Computes exact vertical stack and centering for stock tile (Module 539570 - fe).
 * Adaptive Content Tiers (matching TradingView heatmap reference):
 * - Comfortable space: Logo + bold Ticker symbol + % Value (e.g. NVDA, AAPL, MSFT, AMD, WMT, PEP, JPM)
 * - Small space: ONLY the circular Logo centered! No ticker name, no value (e.g. mid/small financial & tech clusters)
 * - Too small space: ONLY the solid background color! No logo, no text (e.g. micro tail cells)
 */
export function computeTileContentStack(
  tileW: number,
  tileH: number,
  symbol: string,
  formattedValue: string
): {
  showLogo: boolean;
  logoSize: number;
  showSymbol: boolean;
  symbolFontSize: number;
  truncatedSymbol: string;
  showValue: boolean;
  valueFontSize: number;
  truncatedValue: string;
  totalHeight: number;
} {
  const area = tileW * tileH;

  // 1. Comfortable Space: can fit Logo + Ticker + Value cleanly without squashing
  const canShowText = tileW >= 46 && tileH >= 44 && area >= 2100;

  // 2. Small Space: when space is small, don't show ticker name, just show the logo
  const canShowLogoOnly = !canShowText && tileW >= 18 && tileH >= 18;

  // 3. Too Small Space: when too small (< 18px), just show the color (no logo, no text)
  const isTooSmall = tileW < 18 || tileH < 18;

  const showSymbol = canShowText;
  const showValue = canShowText && tileH >= 48;
  const showLogo = !isTooSmall && (canShowText || canShowLogoOnly);

  // Proportional logo sizing (aligned with TradingView Module 539570)
  let logoSize = 18;
  let logoMargin = 3;
  if (tileW >= 160 && tileH >= 160) {
    logoSize = 64;
    logoMargin = 12;
  } else if (tileW >= 120 && tileH >= 130) {
    logoSize = 48;
    logoMargin = 8;
  } else if (tileW >= 80 && tileH >= 80) {
    logoSize = 36;
    logoMargin = 6;
  } else if (tileW >= 54 && tileH >= 54) {
    logoSize = 24;
    logoMargin = 4;
  } else if (canShowText) {
    logoSize = 20;
    logoMargin = 3;
  } else if (canShowLogoOnly) {
    // Centered solo logo for small space tiles
    if (tileW >= 34 && tileH >= 34) {
      logoSize = 20;
    } else if (tileW >= 24 && tileH >= 24) {
      logoSize = 16;
    } else {
      logoSize = Math.max(12, Math.min(15, Math.min(tileW, tileH) - 4));
    }
    logoMargin = 0;
  } else {
    logoSize = 0;
    logoMargin = 0;
  }

  // Proportional font sizing (aligned with TradingView Module 539570)
  let symbolFontSize = 10;
  let symbolMargin = 1;
  if (tileW >= 160 && tileH >= 160) {
    symbolFontSize = 24;
    symbolMargin = 6;
  } else if (tileW >= 120 && tileH >= 130) {
    symbolFontSize = 18;
    symbolMargin = 4;
  } else if (tileW >= 80 && tileH >= 80) {
    symbolFontSize = 15;
    symbolMargin = 3;
  } else if (tileW >= 54 && tileH >= 54) {
    symbolFontSize = 12;
    symbolMargin = 2;
  } else if (canShowText) {
    symbolFontSize = 11;
    symbolMargin = 2;
  }

  let valueFontSize = Math.max(9, symbolFontSize - 2);
  if (symbolFontSize >= 24) valueFontSize = 16;
  else if (symbolFontSize >= 18) valueFontSize = 13;
  else if (symbolFontSize >= 15) valueFontSize = 11;
  else if (symbolFontSize >= 12) valueFontSize = 10;

  // Available width with inner margin buffer
  const availW = Math.max(8, tileW - 6);

  const truncatedSymbol = truncateText(symbol, availW, symbolFontSize * 0.62);
  const truncatedValue = truncateText(formattedValue, availW, valueFontSize * 0.6);

  // Compute total stacked height for vertical centering (yCenter = centerY - totalHeight / 2)
  let totalH = 0;
  if (showLogo) totalH += logoSize + (showSymbol ? logoMargin : 0);
  if (showSymbol) totalH += symbolFontSize + (showValue ? symbolMargin : 0);
  if (showValue) totalH += valueFontSize;

  return {
    showLogo,
    logoSize,
    showSymbol,
    symbolFontSize,
    truncatedSymbol,
    showValue,
    valueFontSize,
    truncatedValue,
    totalHeight: totalH,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. SECTOR NORMALIZATION & SIZING
// ─────────────────────────────────────────────────────────────────────────────

export const CANONICAL_STOCK_SECTORS = [
  'Technology',
  'Communication Services',
  'Consumer Discretionary',
  'Consumer Staples',
  'Financials',
  'Healthcare',
  'Industrials',
  'Energy',
  'Materials',
  'Real Estate',
  'Utilities',
] as const;

export type CanonicalStockSector = (typeof CANONICAL_STOCK_SECTORS)[number];

export function normalizeStockSector(
  sector: string | null | undefined,
  industry?: string | null
): string {
  if (sector) {
    const s = sector.trim().toLowerCase();
    if (s === 'technology' || s.includes('tech') || s.includes('semiconductor') || s.includes('software') || s.includes('hardware')) return 'Technology';
    if (s === 'communication services' || s.includes('communication') || s.includes('media') || s.includes('telecom') || s.includes('entertainment')) return 'Communication Services';
    if (s === 'consumer discretionary' || s.includes('discretionary') || s.includes('cyclical') || s.includes('retail') || s.includes('auto') || s.includes('restaurant')) return 'Consumer Discretionary';
    if (s === 'consumer staples' || s.includes('staple') || s.includes('defensive') || s.includes('beverage') || s.includes('food') || s.includes('tobacco')) return 'Consumer Staples';
    if (s === 'financials' || s.includes('finan') || s.includes('bank') || s.includes('insurance') || s.includes('credit') || s.includes('capital')) return 'Financials';
    if (s === 'healthcare' || s.includes('health') || s.includes('pharma') || s.includes('biotech') || s.includes('medical') || s.includes('drug')) return 'Healthcare';
    if (s === 'industrials' || s.includes('industr') || s.includes('aerospace') || s.includes('defense') || s.includes('machinery') || s.includes('transport') || s.includes('logistics')) return 'Industrials';
    if (s === 'energy' || s.includes('energy') || s.includes('oil') || s.includes('gas') || s.includes('petroleum')) return 'Energy';
    if (s === 'materials' || s.includes('material') || s.includes('chemical') || s.includes('metal') || s.includes('mining') || s.includes('steel')) return 'Materials';
    if (s === 'real estate' || s.includes('estate') || s.includes('reit')) return 'Real Estate';
    if (s === 'utilities' || s.includes('utilit') || s.includes('power') || s.includes('water') || s.includes('electric')) return 'Utilities';
  }
  if (industry) {
    const ind = industry.trim().toLowerCase();
    if (ind.includes('semiconductor') || ind.includes('software') || ind.includes('computer') || ind.includes('electronic') || ind.includes('information')) return 'Technology';
    if (ind.includes('telecom') || ind.includes('media') || ind.includes('entertainment') || ind.includes('internet content') || ind.includes('gaming')) return 'Communication Services';
    if (ind.includes('auto') || ind.includes('retail') || ind.includes('restaurant') || ind.includes('apparel') || ind.includes('travel') || ind.includes('lodging') || ind.includes('footwear')) return 'Consumer Discretionary';
    if (ind.includes('beverage') || ind.includes('food') || ind.includes('household') || ind.includes('tobacco') || ind.includes('grocery') || ind.includes('confectionery')) return 'Consumer Staples';
    if (ind.includes('bank') || ind.includes('insurance') || ind.includes('credit') || ind.includes('asset') || ind.includes('capital') || ind.includes('financial')) return 'Financials';
    if (ind.includes('drug') || ind.includes('pharma') || ind.includes('biotech') || ind.includes('medical') || ind.includes('healthcare') || ind.includes('diagnostic')) return 'Healthcare';
    if (ind.includes('aerospace') || ind.includes('defense') || ind.includes('machinery') || ind.includes('airline') || ind.includes('freight') || ind.includes('rail') || ind.includes('conglomerate') || ind.includes('waste')) return 'Industrials';
    if (ind.includes('oil') || ind.includes('gas') || ind.includes('energy') || ind.includes('refining') || ind.includes('drilling')) return 'Energy';
    if (ind.includes('chemical') || ind.includes('metal') || ind.includes('mining') || ind.includes('steel') || ind.includes('paper') || ind.includes('gold') || ind.includes('copper')) return 'Materials';
    if (ind.includes('reit') || ind.includes('real estate')) return 'Real Estate';
    if (ind.includes('utilit') || ind.includes('electric') || ind.includes('water') || ind.includes('gas utility')) return 'Utilities';
  }
  return 'Technology';
}

export interface SectorStockGroup {
  name: string;
  rows: ScreenerResult[];
  weight: number;
  totalMarketCap: number;
  totalVolume: number;
  avgMetric: number;
}

export function calculateStockWeight(
  row: ScreenerResult,
  sizeBy: HeatmapSizeMetric,
  fallbackWeight: number
): number {
  if (sizeBy === 'equal') return 1;
  if (sizeBy === 'volume') {
    const raw = (row.volume != null && Number.isFinite(row.volume) && row.volume > 0)
      ? row.volume * (row.price != null && row.price > 0 ? row.price : 1)
      : fallbackWeight;
    return Math.pow(Math.max(1_000, raw), 0.64);
  }
  const raw = (row.marketCap != null && Number.isFinite(row.marketCap) && row.marketCap > 0)
    ? row.marketCap
    : fallbackWeight;
  return Math.pow(Math.max(1_000_000, raw), 0.64);
}

export function buildStockSectorGroups(
  rows: ScreenerResult[],
  sizeBy: HeatmapSizeMetric,
  metricConfig: MetricConfig,
  isolatedSector: string | null = null
): SectorStockGroup[] {
  const rawWeights = rows
    .map((r) =>
      sizeBy === 'volume'
        ? (r.volume ?? 0) * (r.price ?? 1)
        : sizeBy === 'equal'
          ? 1
          : (r.marketCap ?? 0)
    )
    .filter((w) => w > 0)
    .sort((a, b) => a - b);

  const median = rawWeights.length > 0 ? rawWeights[Math.floor(rawWeights.length / 2)] : 50e9;
  const fallback = Math.max(1_000_000, median * 0.15);

  const sectorMap = new Map<string, ScreenerResult[]>();
  for (const r of rows) {
    const sector = normalizeStockSector(r.sector);
    if (isolatedSector && sector !== isolatedSector) continue;
    const list = sectorMap.get(sector) ?? [];
    list.push(r);
    sectorMap.set(sector, list);
  }

  const groups: SectorStockGroup[] = [];

  sectorMap.forEach((sectorRows, name) => {
    let totalCap = 0;
    let totalVol = 0;
    let metricSum = 0;
    let metricCount = 0;
    let groupWeight = 0;

    for (const r of sectorRows) {
      const w = calculateStockWeight(r, sizeBy, fallback);
      groupWeight += w;
      if (r.marketCap != null && r.marketCap > 0) totalCap += r.marketCap;
      if (r.volume != null && r.volume > 0) totalVol += r.volume;
      const mVal = metricConfig.value(r);
      if (mVal != null && Number.isFinite(mVal)) {
        metricSum += mVal;
        metricCount += 1;
      }
    }

    sectorRows.sort((a, b) => {
      const wa = calculateStockWeight(a, sizeBy, fallback);
      const wb = calculateStockWeight(b, sizeBy, fallback);
      return (wb - wa) || a.symbol.localeCompare(b.symbol);
    });

    groups.push({
      name,
      rows: sectorRows,
      weight: Math.max(1, groupWeight),
      totalMarketCap: totalCap,
      totalVolume: totalVol,
      avgMetric: metricCount > 0 ? metricSum / metricCount : 0,
    });
  });

  return groups.sort((a, b) => (b.weight - a.weight) || a.name.localeCompare(b.name));
}
