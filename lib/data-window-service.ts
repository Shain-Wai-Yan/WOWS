/**
 * Data Window Service
 *
 * Provides real-time synchronization, formatting, and state management for
 * TradingView's Data Window component across single and multi-chart workspaces.
 *
 * Decompiled & reverse-engineered from TradingView Trading Platform:
 * - `widgetbar.js` (module 996368 `configureDataWindowRenderer`)
 * - `data-window-widget.js` (module 851424 `DataWindow`)
 * - Charting Library API `chart.crossHairMoved()` & `chart.getEntityValues()`
 */

export interface DataWindowItem {
  id?: string;
  title: string;
  value: string;
  color?: string;
}

export interface DataWindowSection {
  id: string;
  type: 'series' | 'study';
  title: string;
  symbol?: string;
  interval?: string;
  isVisible: boolean;
  items: DataWindowItem[];
}

export interface DataWindowDateInfo {
  date: string;
  time: string;
  timestamp: number;
}

export interface DataWindowState {
  dateInfo: DataWindowDateInfo | null;
  series: DataWindowSection | null;
  studies: DataWindowSection[];
  atCrosshairPosition: boolean;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Normalizes input timestamp (seconds or milliseconds) to milliseconds
 */
export function normalizeTimestampMs(time: number): number {
  if (!Number.isFinite(time) || time <= 0) return 0;
  // If time is less than 1e11 (year 1973 in ms), it is in seconds
  return time < 1e11 ? time * 1000 : time;
}

/**
 * Formats a UNIX timestamp into TradingView Date Window date format:
 * e.g. "Wed 14 Oct '26"
 */
export function formatDataWindowDate(timestamp: number, timezone: string = 'UTC'): string {
  const ms = normalizeTimestampMs(timestamp);
  if (!ms) return '--';

  const d = new Date(ms);
  if (timezone === 'UTC') {
    const dayName = DAY_NAMES[d.getUTCDay()];
    const day = d.getUTCDate();
    const month = MONTH_NAMES[d.getUTCMonth()];
    const yearStr = String(d.getUTCFullYear()).slice(-2);
    return `${dayName} ${day} ${month} '${yearStr}`;
  }

  const dayName = DAY_NAMES[d.getDay()];
  const day = d.getDate();
  const month = MONTH_NAMES[d.getMonth()];
  const yearStr = String(d.getFullYear()).slice(-2);
  return `${dayName} ${day} ${month} '${yearStr}`;
}

/**
 * Formats a UNIX timestamp into TradingView Date Window time format:
 * e.g. "09:00" or "09:00:15"
 */
export function formatDataWindowTime(
  timestamp: number,
  timezone: string = 'UTC',
  includeSeconds: boolean = false,
): string {
  const ms = normalizeTimestampMs(timestamp);
  if (!ms) return '--:--';

  const d = new Date(ms);
  const hours = String(timezone === 'UTC' ? d.getUTCHours() : d.getHours()).padStart(2, '0');
  const minutes = String(timezone === 'UTC' ? d.getUTCMinutes() : d.getMinutes()).padStart(2, '0');

  if (includeSeconds) {
    const seconds = String(timezone === 'UTC' ? d.getUTCSeconds() : d.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }

  return `${hours}:${minutes}`;
}

/**
 * Formats large volume/price numbers into concise TradingView abbreviations:
 * e.g. 98670000000 -> "98.67 B", 1250000 -> "1.25 M", 15200 -> "15.20 K"
 */
export function formatCompactNumber(num: number, decimals: number = 2): string {
  if (!Number.isFinite(num)) return '--';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (abs >= 1e12) {
    return `${sign}${(abs / 1e12).toFixed(decimals)} T`;
  }
  if (abs >= 1e9) {
    return `${sign}${(abs / 1e9).toFixed(decimals)} B`;
  }
  if (abs >= 1e6) {
    return `${sign}${(abs / 1e6).toFixed(decimals)} M`;
  }
  if (abs >= 10000) {
    return `${sign}${(abs / 1e3).toFixed(decimals)} K`;
  }

  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: num >= 1 ? 2 : 6,
  });
}

/**
 * Parses numeric price value from potential string representations (e.g. "98.67 B", "543.52", "83,196.00")
 */
export function parsePriceNumber(str?: string): number | null {
  if (!str) return null;
  const clean = str.trim();
  if (clean === '--' || clean.toLowerCase().includes('n/a')) return null;

  const lastChar = clean.slice(-1).toUpperCase();
  const rest = clean.slice(0, -1).trim().replace(/,/g, '');
  if (lastChar === 'B') {
    const n = parseFloat(rest);
    return Number.isFinite(n) ? n * 1e9 : null;
  }
  if (lastChar === 'M') {
    const n = parseFloat(rest);
    return Number.isFinite(n) ? n * 1e6 : null;
  }
  if (lastChar === 'K') {
    const n = parseFloat(rest);
    return Number.isFinite(n) ? n * 1e3 : null;
  }
  if (lastChar === 'T') {
    const n = parseFloat(rest);
    return Number.isFinite(n) ? n * 1e12 : null;
  }

  const parsed = parseFloat(clean.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formats difference and percentage into TradingView standard:
 * e.g. "+77.23 M (+0.08%)" or "-2.37 (-0.43%)"
 */
export function formatChangeValue(
  diff: number,
  percent: number,
  basePrice?: number,
): string {
  const sign = diff >= 0 ? '+' : '-';
  const absDiff = Math.abs(diff);

  let formattedDiff: string;
  if (basePrice != null && basePrice >= 1e6) {
    formattedDiff = formatCompactNumber(absDiff, 2);
  } else if (absDiff >= 1000) {
    formattedDiff = absDiff.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } else if (absDiff >= 1) {
    formattedDiff = absDiff.toFixed(2);
  } else {
    formattedDiff = absDiff.toFixed(5);
  }

  const formattedPercent = (diff >= 0 ? '+' : '-') + Math.abs(percent).toFixed(2) + '%';
  return `${sign}${formattedDiff} (${formattedPercent})`;
}

interface BarValueLike {
  index?: number;
  value: number[];
}

interface BarsBufferLike {
  size: () => number;
  last?: () => BarValueLike | null;
  valueAt?: (idx: number) => number[] | null;
  searchByTime?: (timeSec: number, mode: number) => BarValueLike | null;
  search?: (idx: number, mode: number) => BarValueLike | null;
  firstIndex?: () => number | null;
}

interface ChartModelLikeForBars {
  mainSeries?: () => {
    data?: () => { bars?: () => BarsBufferLike };
    bars?: () => BarsBufferLike;
    quotes?: () => { prev_close_price?: number } | null;
  };
  timeScale?: () => {
    timePointToIndex?: (timeSec: number, mode: number) => number | null;
  };
}

interface ChartLikeForBars {
  chartModel?: () => ChartModelLikeForBars;
  _chartWidget?: { model?: () => ChartModelLikeForBars };
  model?: () => ChartModelLikeForBars;
  prevClose?: () => { price?: number };
}

/**
 * Calculates Last Day Change for a given chart and bar timestamp.
 * In TradingView, Last Day Change compares the current/hovered bar's close price
 * against the previous trading day's closing price.
 */
export function calculateLastDayChange(
  chart: unknown,
  rawTime: number | null,
  closeStr?: string,
): { value: string; color: string } | null {
  try {
    const chartObj = chart as ChartLikeForBars | null | undefined;
    if (!chartObj) return null;

    const model = chartObj.chartModel?.() || chartObj._chartWidget?.model?.() || chartObj.model?.();
    const mainSeries = model?.mainSeries?.();

    let currentClose: number | null = null;
    let prevDayClose: number | null = null;
    let currentTimeSec: number | null = null;

    if (mainSeries) {
      const data = mainSeries.data?.();
      const bars = data?.bars?.() || mainSeries.bars?.();

      if (bars && typeof bars.size === 'function' && bars.size() > 0) {
        let currentBar: BarValueLike | null = null;

        if (rawTime != null && Number.isFinite(rawTime)) {
          const timeSec = rawTime > 1e11 ? Math.floor(rawTime / 1000) : rawTime;
          if (typeof bars.searchByTime === 'function') {
            currentBar = bars.searchByTime(timeSec, 0) || bars.searchByTime(timeSec, -1);
          }
          if (!currentBar && model?.timeScale?.()?.timePointToIndex) {
            const idx = model.timeScale?.()?.timePointToIndex?.(timeSec, 0);
            if (idx != null) {
              currentBar = bars.search?.(idx, 0) || (bars.valueAt ? { index: idx, value: bars.valueAt(idx) ?? [] } : null);
            }
          }
        }

        if (!currentBar || !currentBar.value) {
          currentBar = typeof bars.last === 'function' ? bars.last() : null;
        }

        if (currentBar && currentBar.value) {
          currentClose = currentBar.value[4];
          currentTimeSec = currentBar.value[0];
          const currentIndex = currentBar.index;

          if (currentTimeSec != null) {
            const timeMs = currentTimeSec < 1e11 ? currentTimeSec * 1000 : currentTimeSec;
            const d = new Date(timeMs);
            const startOfDaySec = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;

            // Search backwards for the last bar of the previous day
            if (typeof bars.searchByTime === 'function') {
              const prevBar = bars.searchByTime(startOfDaySec - 1, -1);
              if (prevBar && prevBar.value && typeof prevBar.value[4] === 'number') {
                prevDayClose = prevBar.value[4];
              }
            }

            if (prevDayClose == null && typeof currentIndex === 'number' && typeof bars.valueAt === 'function') {
              const minIdx = typeof bars.firstIndex === 'function' ? (bars.firstIndex() ?? 0) : 0;
              for (let i = currentIndex - 1; i >= Math.max(minIdx, currentIndex - 2500); i--) {
                const row = bars.valueAt(i);
                if (row && typeof row[0] === 'number') {
                  const rowTimeSec = row[0] < 1e11 ? row[0] : row[0] / 1000;
                  if (rowTimeSec < startOfDaySec) {
                    prevDayClose = row[4];
                    break;
                  }
                }
              }
            }

            // On 1D (daily) or higher resolution charts, previous bar is the previous day
            if (prevDayClose == null && typeof currentIndex === 'number' && typeof bars.valueAt === 'function') {
              const prevRow = bars.valueAt(currentIndex - 1);
              if (prevRow && typeof prevRow[4] === 'number') {
                prevDayClose = prevRow[4];
              }
            }
          }
        }
      }

      // Check if mainSeries has quotes with prev_close_price
      if (prevDayClose == null && typeof mainSeries.quotes === 'function') {
        const quotes = mainSeries.quotes();
        if (quotes && typeof quotes.prev_close_price === 'number') {
          prevDayClose = quotes.prev_close_price;
        }
      }
    }

    // Fallback: parse currentClose from closeStr if not extracted from bars
    if (currentClose == null && closeStr) {
      currentClose = parsePriceNumber(closeStr);
    }

    // Fallback: check chartObj.prevClose() if available
    if (prevDayClose == null && typeof chartObj.prevClose === 'function') {
      const pc = chartObj.prevClose();
      if (pc && typeof pc.price === 'number') {
        prevDayClose = pc.price;
      }
    }

    if (currentClose != null && prevDayClose != null && prevDayClose > 0) {
      const diff = currentClose - prevDayClose;
      const percent = (diff / prevDayClose) * 100;
      const formatted = formatChangeValue(diff, percent, currentClose);
      const color = diff >= 0 ? TV_COLORS.up : TV_COLORS.down;
      return { value: formatted, color };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Checks if a string is already formatted (e.g. "+9.32 M (+0.01%)" or "98.67 B")
 */
export function isPreformatted(val: string): boolean {
  return /[BMTK%]/i.test(val) || val.includes('(') || val.includes(' ');
}

/**
 * Standard colors used by TradingView for bullish / bearish values
 */
export const TV_COLORS = {
  up: '#089981',
  down: '#F23645',
  textMuted: '#787B86',
};

/**
 * Resolves appropriate color for price changes if not already provided
 */
export function resolveValueColor(title: string, value: string, existingColor?: string): string | undefined {
  if (existingColor) return existingColor;
  const lowerTitle = title.toLowerCase();
  if (lowerTitle.includes('change') || lowerTitle === 'chg') {
    if (value.startsWith('+') || (!value.startsWith('-') && !value.startsWith('0') && !value.startsWith('0.00'))) {
      return TV_COLORS.up;
    }
    if (value.startsWith('-')) {
      return TV_COLORS.down;
    }
  }
  return undefined;
}

export type CrosshairMoveParams = {
  time?: number | null;
  userTime?: number | null;
  entityValues?: Record<string, {
    isHovered?: boolean;
    title?: string;
    values?: Array<{ title: string; value: string; color?: string }>;
  }>;
} | null;

/**
 * Extracts normalized DataWindowState from a TradingView Chart API instance
 * and optional crossHairMoved event parameters.
 */
export function extractDataWindowState(
  chart: unknown,
  crosshairParams?: CrosshairMoveParams | unknown,
): DataWindowState {
  const params = crosshairParams as CrosshairMoveParams;
  const chartObj = chart as {
    symbol?: () => string;
    resolution?: () => string;
    getEntityValues?: () => {
      atCrosshairPosition: boolean;
      time: number | null;
      values: Record<string, {
        isHovered?: boolean;
        title?: string;
        values?: Array<{ title: string; value: string; color?: string }>;
      }>;
    };
    getStudyById?: (id: string) => { isVisible?: () => boolean };
    getSeries?: () => { isVisible?: () => boolean };
  } | undefined;

  let rawValues = params?.entityValues;
  let rawTime = params?.userTime ?? params?.time ?? null;
  let atCrosshair = Boolean(params && rawValues && Object.keys(rawValues).length > 0);

  // If no crosshairParams provided or empty, fall back to chart.getEntityValues()
  if (!rawValues && chartObj && typeof chartObj.getEntityValues === 'function') {
    try {
      const entityResult = chartObj.getEntityValues();
      if (entityResult) {
        rawValues = entityResult.values;
        rawTime = entityResult.time ?? rawTime;
        atCrosshair = entityResult.atCrosshairPosition;
      }
    } catch {
      /* ignore */
    }
  }

  // Format Date & Time Info
  let dateInfo: DataWindowDateInfo | null = null;
  if (rawTime && Number.isFinite(rawTime)) {
    dateInfo = {
      timestamp: rawTime,
      date: formatDataWindowDate(rawTime),
      time: formatDataWindowTime(rawTime),
    };
  }

  let seriesSection: DataWindowSection | null = null;
  const studiesSections: DataWindowSection[] = [];

  if (rawValues) {
    for (const [entityId, source] of Object.entries(rawValues)) {
      if (!source || !source.values) continue;

      const isMainSeries = entityId === '_seriesId';
      const items: DataWindowItem[] = source.values.map((v) => ({
        id: v.title,
        title: v.title,
        value: v.value,
        color: resolveValueColor(v.title, v.value, v.color),
      }));

      if (isMainSeries) {
        let isVisible = true;
        try {
          if (chartObj?.getSeries && typeof chartObj.getSeries === 'function') {
            const seriesApi = chartObj.getSeries();
            if (seriesApi && typeof seriesApi.isVisible === 'function') {
              isVisible = seriesApi.isVisible();
            }
          }
        } catch { /* ignore */ }

        // Find close value string from items if present
        const closeItem = items.find((it) => it.title.toLowerCase() === 'close');
        const computedLastDay = calculateLastDayChange(chart, rawTime, closeItem?.value);

        // Normalize item titles (e.g. Volume -> Vol in main series to match TV spec)
        for (const it of items) {
          if (it.title.toLowerCase() === 'volume') {
            it.title = 'Vol';
          }
        }

        // Check if items already has Last day change
        const lastDayIdx = items.findIndex((it) =>
          it.title.toLowerCase().includes('last day')
        );

        if (computedLastDay) {
          const lastDayItem: DataWindowItem = {
            id: 'lastDayChange',
            title: 'Last day change',
            value: computedLastDay.value,
            color: computedLastDay.color,
          };
          if (lastDayIdx !== -1) {
            items[lastDayIdx] = lastDayItem;
          } else {
            items.push(lastDayItem);
          }
        } else if (lastDayIdx !== -1) {
          items[lastDayIdx].color = resolveValueColor(
            items[lastDayIdx].title,
            items[lastDayIdx].value,
            items[lastDayIdx].color
          );
        }

        seriesSection = {
          id: '_seriesId',
          type: 'series',
          title: source.title || (chartObj?.symbol?.() ?? 'Symbol'),
          symbol: chartObj?.symbol?.(),
          interval: chartObj?.resolution?.(),
          isVisible,
          items,
        };
      } else {
        let isVisible = true;
        try {
          if (chartObj?.getStudyById && typeof chartObj.getStudyById === 'function') {
            const studyApi = chartObj.getStudyById(entityId);
            if (studyApi && typeof studyApi.isVisible === 'function') {
              isVisible = studyApi.isVisible();
            }
          }
        } catch { /* ignore */ }

        studiesSections.push({
          id: entityId,
          type: 'study',
          title: source.title || entityId,
          isVisible,
          items,
        });
      }
    }
  }

  return {
    dateInfo,
    series: seriesSection,
    studies: studiesSections,
    atCrosshairPosition: atCrosshair,
  };
}
