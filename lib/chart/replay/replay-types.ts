import type { Bar, LibrarySymbolInfo } from '@/public/charting_library/datafeed-api';

export type ReplaySpeedMs = 100 | 143 | 200 | 333 | 1000 | 2000 | 3333 | 5000 | 10000;

export interface ReplaySpeedOption {
  speedMs: ReplaySpeedMs;
  multiplier: string;
  description: string;
}

export const REPLAY_SPEED_OPTIONS: ReplaySpeedOption[] = [
  { speedMs: 100, multiplier: '10x', description: '10 upd per 1 sec' },
  { speedMs: 143, multiplier: '7x', description: '7 upd per 1 sec' },
  { speedMs: 200, multiplier: '5x', description: '5 upd per 1 sec' },
  { speedMs: 333, multiplier: '3x', description: '3 upd per 1 sec' },
  { speedMs: 1000, multiplier: '1x', description: '1 upd per 1 sec' },
  { speedMs: 2000, multiplier: '0.5x', description: '1 upd per 2 sec' },
  { speedMs: 3333, multiplier: '0.3x', description: '1 upd per 3 sec' },
  { speedMs: 5000, multiplier: '0.2x', description: '1 upd per 5 sec' },
  { speedMs: 10000, multiplier: '0.1x', description: '1 upd per 10 sec' },
];

export interface ReplayIntervalOption {
  value: string;
  label: string;
  disabled?: boolean;
  unavailableReason?: string;
}

const DAY_MS = 86_400_000;

/** Provider retention for replayable intraday history. */
export function isReplayResolutionAvailable(
  resolution: string,
  replayTimeMs: number,
  nowMs = Date.now()
): boolean {
  const r = (resolution || '').trim().toUpperCase();
  if (r === 'D' || r === '1D' || r === 'W' || r === '1W' || r === 'M' || r === '1M') {
    return true;
  }

  const minutes = Number(r);
  if (!Number.isFinite(minutes) || minutes <= 0) return false;
  const ageMs = Math.max(0, nowMs - replayTimeMs);
  if (minutes >= 60) return ageMs <= 729 * DAY_MS;
  if (minutes === 1) return ageMs <= 30 * DAY_MS;
  return ageMs <= 59 * DAY_MS;
}

function markUnavailableIntervals(
  options: ReplayIntervalOption[],
  chartResolution: string,
  replayTimeMs?: number | null,
  nowMs: number = Date.now(),
): ReplayIntervalOption[] {
  if (replayTimeMs == null) return options;
  return options.map((option) => {
    const resolution = option.value === 'chart' ? chartResolution : option.value;
    if (isReplayResolutionAvailable(resolution, replayTimeMs, nowMs)) return option;
    return {
      ...option,
      disabled: true,
      unavailableReason: 'Unavailable for this replay date',
    };
  });
}

export function getDefaultReplayResolution(chartResolution: string): string {
  const r = (chartResolution || '').trim().toUpperCase();
  if (r === '1M' || r === 'M') return '1D';
  if (r === '1W' || r === 'W') return '1D';
  if (r === '1D' || r === 'D') return '15'; // 15m is optimal default for 1D (~26 updates per US trading day)
  const minutes = Number(r);
  if (!Number.isFinite(minutes)) return '15';
  if (minutes >= 240) return '15'; // 4H -> 15m
  if (minutes >= 60) return '5';   // 1H -> 5m
  if (minutes >= 15) return '1';   // 15m -> 1m
  return '1';
}

export function getAvailableReplayIntervals(
  chartResolution: string,
  replayTimeMs?: number | null,
  nowMs: number = Date.now(),
): ReplayIntervalOption[] {
  const r = (chartResolution || '').trim().toUpperCase();
  if (r === '1M' || r === 'M' || r === '1W' || r === 'W') {
    return markUnavailableIntervals([
      { value: '1D', label: '1D' },
      { value: 'chart', label: 'Same as chart' },
    ], chartResolution, replayTimeMs, nowMs);
  }
  if (r === '1D' || r === 'D') {
    return markUnavailableIntervals([
      { value: '1', label: '1m' },
      { value: '5', label: '5m' },
      { value: '15', label: '15m (Smooth Auto)' },
      { value: '30', label: '30m' },
      { value: '60', label: '1h' },
      { value: 'chart', label: '1D (Same as chart)' },
    ], chartResolution, replayTimeMs, nowMs);
  }
  const minutes = Number(r);
  if (Number.isFinite(minutes)) {
    if (minutes >= 240) {
      return markUnavailableIntervals([
        { value: '1', label: '1m' },
        { value: '5', label: '5m' },
        { value: '15', label: '15m (Smooth Auto)' },
        { value: '60', label: '1h' },
        { value: 'chart', label: `Same as chart (${r}m)` },
      ], chartResolution, replayTimeMs, nowMs);
    }
    if (minutes >= 60) {
      return markUnavailableIntervals([
        { value: '1', label: '1m' },
        { value: '5', label: '5m (Smooth Auto)' },
        { value: '15', label: '15m' },
        { value: 'chart', label: `Same as chart (${r}m)` },
      ], chartResolution, replayTimeMs, nowMs);
    }
    if (minutes > 1) {
      return markUnavailableIntervals([
        { value: '1', label: '1m (Smooth Auto)' },
        { value: 'chart', label: `Same as chart (${r}m)` },
      ], chartResolution, replayTimeMs, nowMs);
    }
  }
  return markUnavailableIntervals([
    { value: 'chart', label: 'Same as chart' },
  ], chartResolution, replayTimeMs, nowMs);
}

export function formatReplayIntervalLabel(replayResolution: string, chartResolution: string): string {
  if (replayResolution === chartResolution || replayResolution === 'chart') {
    const r = (chartResolution || '').trim().toUpperCase();
    if (r === 'D' || r === '1D') return '1D';
    if (r === 'W' || r === '1W') return '1W';
    if (r === 'M' || r === '1M') return '1M';
    return `${chartResolution}m`;
  }
  const res = (replayResolution || '').trim().toUpperCase();
  if (res === 'D' || res === '1D') return '1D';
  if (res === '60') return '1h';
  if (res === '120') return '2h';
  if (res === '240') return '4h';
  return `${res}m`;
}

/** Bounded window replay buffer */
export interface ReplayBuffer {
  bars: Bar[];
  parentBars?: Bar[];
  currentIndex: number;
}

export interface ReplaySession {
  paneId: string;
  symbol: string;
  /** Visible chart series resolution */
  chartResolution: string;
  /** Replay historical granularity (e.g. '15', '5', '1', or same as chart) */
  replayResolution: string;
  cutoffTimeMs: number;
  /** Dynamically updated as user steps forward */
  currentTimeMs: number;
  /** True after at least one replay update has been committed. */
  hasRevealedBars: boolean;
  buffer: ReplayBuffer;
  speedMs: ReplaySpeedMs;
  isPlaying: boolean;
}

export interface ReplayStateReport {
  isActive: boolean;
  isSelectingCandle: boolean;
  isLoading: boolean;
  isAnimating: boolean;
  isPlaying: boolean;
  speedMs: ReplaySpeedMs;
  /** Symbol captured from the active chart when this replay session started. */
  symbol: string | null;
  chartResolution: string;
  replayResolution: string;
  currentTimeMs: number | null;
  hasMoreBars: boolean;
}

export interface ReplayFutureBarsLoaderParams {
  symbolInfo: LibrarySymbolInfo;
  resolution: string;
  cutoffTimeMs: number;
  limit: number;
}

export type ReplayFutureBarsLoader = (params: ReplayFutureBarsLoaderParams) => Promise<Bar[]>;
