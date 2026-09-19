import type { IChartingLibraryWidget, IChartWidgetApi } from '@/public/charting_library/charting_library';
import type { Bar, ResolutionString, SubscribeBarsCallback } from '@/public/charting_library/datafeed-api';
import type { ReplaySession, ReplaySpeedMs, ReplayStateReport } from './replay-types';
import { normalizeToMs } from '../chart-time';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/**
 * Aggregates a child historical bar (e.g. 1m, 15m) into the active parent candle (e.g. 1D, 1H).
 */
export function aggregateReplayBar(current: Bar | null, source: Bar, parentTime: number): Bar {
  if (!current || current.time !== parentTime) {
    return {
      time: parentTime,
      open: source.open,
      high: source.high,
      low: source.low,
      close: source.close,
      volume: source.volume ?? 0,
    };
  }

  return {
    time: parentTime,
    open: current.open,
    high: Math.max(current.high, source.high),
    low: Math.min(current.low, source.low),
    close: source.close,
    volume: (current.volume ?? 0) + (source.volume ?? 0),
  };
}

/**
 * Smoothly animates between two aggregate states of the same candle.
 */
export function interpolateAggregateBar(from: Bar, to: Bar, progress: number): Bar {
  const t = easeInOutCubic(clamp01(progress));
  const close = lerp(from.close, to.close, t);
  return {
    time: to.time,
    open: to.open,
    high: Math.max(from.high, lerp(from.high, to.high, t), close),
    low: Math.min(from.low, lerp(from.low, to.low, t), close),
    close,
    volume: typeof to.volume === 'number' ? lerp(from.volume ?? 0, to.volume, t) : undefined,
  };
}

/**
 * Deterministic intrabar candle builder for direct full-candle replay:
 * Bullish (close >= open): open → low → high → close
 * Bearish (close < open): open → high → low → close
 */
export function buildPartialReplayBar(finalBar: Bar, rawProgress: number): Bar {
  const progress = clamp01(rawProgress);
  if (progress >= 1) {
    return { ...finalBar };
  }

  const { open, high, low, close } = finalBar;

  const path = close >= open ? [open, low, high, close] : [open, high, low, close];
  const segmentCount = path.length - 1;
  const position = progress * segmentCount;
  const segment = Math.min(Math.floor(position), segmentCount - 1);
  const segmentProgress = easeInOutCubic(position - segment);
  const currentPrice = lerp(path[segment], path[segment + 1], segmentProgress);

  const visited = [...path.slice(0, segment + 1), currentPrice];
  const partialHigh = Math.max(...visited);
  const partialLow = Math.min(...visited);

  const partial: Bar = {
    time: finalBar.time,
    open,
    high: partialHigh,
    low: partialLow,
    close: currentPrice,
  };

  if (typeof finalBar.volume === 'number') {
    partial.volume = finalBar.volume * progress;
  }

  return partial;
}

export function findParentBarForChild(childTimeMs: number, parentBars: Bar[]): Bar | null {
  if (!parentBars || parentBars.length === 0) return null;
  if (childTimeMs < parentBars[0].time) return parentBars[0];

  let low = 0;
  let high = parentBars.length - 1;
  let matchIndex = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (parentBars[mid].time <= childTimeMs) {
      matchIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return parentBars[matchIndex];
}

interface ReplayRealtimeSubscription {
  symbol: string;
  resolution: ResolutionString;
  callback: SubscribeBarsCallback;
}

interface ActiveBarAnimation {
  finalBar: Bar;
  progress: number;
  durationMs: number;
}

function normalizeResolution(res: string): string {
  const r = (res || '').trim().toUpperCase();
  if (r === '1D') return 'D';
  if (r === '1W') return 'W';
  if (r === '1M') return 'M';
  return r;
}

function normalizeSymbol(symbol: string): string {
  return (symbol || '').trim().toUpperCase().split(':').pop() || '';
}

export class ReplayController {
  private paneId: string;
  private session: ReplaySession | null = null;
  private isSelectingCandle = false;
  private isLoading = false;
  /** Dedicated gate: remains true until live history reloads */
  private suppressLiveTicks = false;
  private realtimeCallbacks = new Map<string, ReplayRealtimeSubscription>();
  private onStateChange: ((report: ReplayStateReport) => void) | null = null;

  private playbackGeneration = 0;
  private isAnimatingBar = false;
  private formingBar: Bar | null = null;
  private currentAggregate: Bar | null = null;
  private activeAnimation: ActiveBarAnimation | null = null;
  /** Invalidates history loads/reset completions from an older replay operation. */
  private operationGeneration = 0;

  constructor(paneId: string, onStateChange?: (report: ReplayStateReport) => void) {
    this.paneId = paneId;
    if (onStateChange) this.onStateChange = onStateChange;
  }

  public isReplayActive(): boolean {
    return this.session !== null;
  }

  public shouldSuppressLiveTicks(): boolean {
    return this.suppressLiveTicks;
  }

  public getCurrentTimeMs(): number | null {
    return this.session?.currentTimeMs ?? null;
  }

  public getFormingBar(): Bar | null {
    return this.formingBar ? { ...this.formingBar } : this.currentAggregate ? { ...this.currentAggregate } : null;
  }

  public getHistoryBoundaryMs(): number | null {
    if (!this.session) return null;
    if (this.formingBar) return this.formingBar.time;
    if (this.currentAggregate) return this.currentAggregate.time;
    // Before the first step, the selected candle belongs to the replay buffer
    // and must not be leaked by the historical datafeed as a completed candle.
    if (!this.session.hasRevealedBars) return this.session.cutoffTimeMs - 1;
    return this.session.currentTimeMs;
  }

  public registerRealtimeCallback(
    localUid: string,
    symbol: string,
    resolution: ResolutionString,
    callback: SubscribeBarsCallback
  ): void {
    this.realtimeCallbacks.set(localUid, {
      symbol,
      resolution,
      callback,
    });
  }

  public unregisterRealtimeCallback(localUid: string): void {
    this.realtimeCallbacks.delete(localUid);
  }

  private deliverReplayBar(bar: Bar): void {
    const session = this.session;
    if (!session) return;
    const targetChartRes = normalizeResolution(session.chartResolution);
    const sesSym = session.symbol.toUpperCase();

    for (const subscription of this.realtimeCallbacks.values()) {
      if (normalizeResolution(subscription.resolution) !== targetChartRes) {
        continue;
      }
      const subSym = subscription.symbol.toUpperCase();
      const matchesSymbol =
        subSym === sesSym ||
        normalizeSymbol(subSym) === normalizeSymbol(sesSym);

      if (!matchesSymbol) {
        continue;
      }

      try {
        subscription.callback(bar);
      } catch (e) {
        console.warn(`[ReplayController:${this.paneId}] Replay delivery failed:`, e);
      }
    }
  }

  /**
   * Prompts the user to pick a starting bar directly on the chart using
   * TradingView's native requestSelectBar() API.
   */
  public async promptSelectCandle(chart: IChartWidgetApi): Promise<number | null> {
    if (this.isSelectingCandle) return null;
    this.stopPlayback();
    this.isSelectingCandle = true;
    this.broadcastState();

    try {
      const selectedRawTime = await chart.requestSelectBar();
      this.isSelectingCandle = false;
      this.broadcastState();
      return normalizeToMs(selectedRawTime);
    } catch {
      this.isSelectingCandle = false;
      this.broadcastState();
      return null;
    }
  }

  public cancelCandleSelection(chart: IChartWidgetApi): void {
    if (this.isSelectingCandle) {
      try {
        chart.cancelSelectBar();
      } catch {
        /* silent */
      }
      this.isSelectingCandle = false;
      this.broadcastState();
    }
  }

  /**
   * Enters Replay mode for this pane:
   * Supports both parent resolution bars and lower-timeframe child bars (intrabar replay).
   */
  public async enterReplay(
    widget: IChartingLibraryWidget,
    chart: IChartWidgetApi,
    symbol: string,
    chartResolution: string,
    replayResolution: string,
    cutoffTimeMs: number,
    futureBars: Bar[],
    parentBars?: Bar[]
  ): Promise<boolean> {
    this.stopPlayback();
    const operation = ++this.operationGeneration;
    this.suppressLiveTicks = true;
    this.isLoading = true;
    this.formingBar = null;
    this.currentAggregate = null;
    this.activeAnimation = null;

    // Suppress live market countdown in replay mode
    try {
      chart.applyOverrides({ 'mainSeriesProperties.showCountdown': false });
    } catch {
      /* silent */
    }

    // Validate, sort ascending, and deduplicate timestamps
    const validatedBars = futureBars
      .filter((bar) => bar.time >= cutoffTimeMs)
      .sort((a, b) => a.time - b.time)
      .filter((bar, index, bars) => index === 0 || bar.time !== bars[index - 1].time)
      .slice(0, 5000); // Bounded window for replay ticks

    const validatedParentBars = parentBars
      ? parentBars
          .filter((bar) => bar.time >= cutoffTimeMs)
          .sort((a, b) => a.time - b.time)
          .filter((bar, index, bars) => index === 0 || bar.time !== bars[index - 1].time)
      : undefined;

    if (validatedBars.length === 0) {
      this.suppressLiveTicks = false;
      this.isLoading = false;
      try {
        chart.applyOverrides({ 'mainSeriesProperties.showCountdown': true });
      } catch {
        /* silent */
      }
      this.broadcastState();
      return false;
    }

    this.session = {
      paneId: this.paneId,
      symbol,
      chartResolution,
      replayResolution,
      cutoffTimeMs,
      currentTimeMs: cutoffTimeMs,
      hasRevealedBars: false,
      buffer: {
        bars: validatedBars,
        parentBars: validatedParentBars,
        currentIndex: 0,
      },
      speedMs: 1000,
      isPlaying: false,
    };
    this.broadcastState();

    try {
      widget.resetCache();
      chart.resetData();
      await chart.dataReady();
      if (operation !== this.operationGeneration) return false;
      this.isLoading = false;
      this.broadcastState();
      return true;
    } catch (e) {
      if (operation !== this.operationGeneration) return false;
      console.error(`[ReplayController:${this.paneId}] Enter replay failed:`, e);
      // Clean rollback on failure
      this.session = null;
      this.suppressLiveTicks = false;
      this.isLoading = false;
      try {
        chart.applyOverrides({ 'mainSeriesProperties.showCountdown': true });
      } catch {
        /* silent */
      }
      this.broadcastState();
      return false;
    }
  }

  /**
   * Dynamically switches the replay interval (e.g. 15m to 1m or to 1D) without exiting replay.
   */
  public async setReplayResolution(
    widget: IChartingLibraryWidget,
    chart: IChartWidgetApi,
    newReplayResolution: string,
    futureBarsLoader: (resolution: string, cutoffMs: number) => Promise<Bar[]>
  ): Promise<boolean> {
    if (!this.session) return false;
    const session = this.session;
    const wasPlaying = session.isPlaying;
    this.stopPlayback();
    const operation = ++this.operationGeneration;

    const targetResolution =
      newReplayResolution === 'chart'
        ? session.chartResolution
        : newReplayResolution;

    this.isLoading = true;
    this.broadcastState();

    try {
      const cutoffTime = session.currentTimeMs || session.cutoffTimeMs;
      const futureBars = await futureBarsLoader(targetResolution, cutoffTime);

      if (operation !== this.operationGeneration || this.session !== session) return false;

      const wasChildReplay =
        normalizeResolution(session.replayResolution) !== normalizeResolution(session.chartResolution) &&
        Boolean(session.buffer.parentBars?.length);
      const isChildReplay =
        normalizeResolution(targetResolution) !== normalizeResolution(session.chartResolution) &&
        Boolean(session.buffer.parentBars?.length);

      let validatedBars = futureBars
        .filter((bar) => bar.time > cutoffTime)
        .sort((a, b) => a.time - b.time)
        .filter((bar, index, bars) => index === 0 || bar.time !== bars[index - 1].time)
        .slice(0, 5000);

      // A completed parent candle must stay completed when changing from the
      // chart interval to a child interval. Skip child bars belonging to parent
      // candles that the direct replay has already revealed.
      if (!wasChildReplay && isChildReplay && session.buffer.parentBars?.length) {
        validatedBars = validatedBars.filter((bar) => {
          const parent = findParentBarForChild(bar.time, session.buffer.parentBars!);
          return !parent || parent.time > session.currentTimeMs;
        });
      }

      // Treat interval changes transactionally. A provider may not retain the
      // requested granularity; an empty response must not destroy a working replay.
      if (validatedBars.length === 0) {
        this.isLoading = false;
        this.broadcastState();
        if (wasPlaying) this.startPlayback();
        return false;
      }

      session.replayResolution = targetResolution;
      session.buffer.bars = validatedBars;
      session.buffer.currentIndex = 0;
      // Preserve a partially revealed parent across interval changes. A direct
      // step clears it once the next complete parent candle is committed.
      this.formingBar = null;
      this.activeAnimation = null;
      this.isLoading = false;
      this.broadcastState();

      if (wasPlaying) {
        this.startPlayback();
      }
      return true;
    } catch (e) {
      if (operation !== this.operationGeneration || this.session !== session) return false;
      console.error(`[ReplayController:${this.paneId}] Failed to switch replay interval:`, e);
      this.isLoading = false;
      this.broadcastState();
      if (wasPlaying) this.startPlayback();
      return false;
    }
  }

  private nextAnimationFrame(): Promise<number> {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(resolve);
      } else {
        setTimeout(() => resolve(Date.now()), 16);
      }
    });
  }

  /**
   * Smoothly animates candle updates at 30 FPS.
   * If isChildReplay is true, interpolates between aggregates.
   * If isChildReplay is false, interpolates the full candle path.
   */
  private async animateBar(
    fromBar: Bar,
    targetBar: Bar,
    durationMs: number,
    generation: number,
    isChildReplay: boolean
  ): Promise<boolean> {
    if (!this.session) return false;

    const existing =
      this.activeAnimation?.finalBar.time === targetBar.time
        ? this.activeAnimation
        : null;
    const initialProgress = existing?.progress ?? 0;
    this.activeAnimation = {
      finalBar: targetBar,
      progress: initialProgress,
      durationMs,
    };
    this.isAnimatingBar = true;
    this.broadcastState();

    const remainingProgress = Math.max(0, 1 - initialProgress);
    const remainingDuration = durationMs * remainingProgress;
    const startedAt = performance.now();

    // 30 FPS provides silky smooth updates
    const frameIntervalMs = 1000 / 30;
    let lastEmission = 0;

    while (true) {
      const now = await this.nextAnimationFrame();
      if (generation !== this.playbackGeneration || !this.session) {
        this.isAnimatingBar = false;
        this.broadcastState();
        return false;
      }

      const elapsedProgress =
        remainingDuration <= 0
          ? 1
          : Math.min(1, (now - startedAt) / remainingDuration);
      const progress = clamp01(initialProgress + elapsedProgress * remainingProgress);
      this.activeAnimation.progress = progress;

      if (progress < 1 && now - lastEmission < frameIntervalMs) {
        continue;
      }
      lastEmission = now;

      const partial = isChildReplay
        ? interpolateAggregateBar(fromBar, targetBar, progress)
        : buildPartialReplayBar(targetBar, progress);

      this.formingBar = partial;
      this.deliverReplayBar(partial);

      if (progress >= 1) {
        break;
      }
    }

    // Deliver exact target state
    this.deliverReplayBar(targetBar);
    this.formingBar = null;
    this.activeAnimation = null;
    this.isAnimatingBar = false;
    this.broadcastState();
    return true;
  }

  /**
   * Advances one replay update forward.
   * In child-interval replay (e.g. 15m on 1D), updates the daily candle with the 15m increment.
   */
  public async stepForward(durationMs?: number): Promise<boolean> {
    if (
      !this.session ||
      this.isLoading ||
      this.isAnimatingBar ||
      this.realtimeCallbacks.size === 0
    ) {
      return false;
    }

    const { buffer } = this.session;
    if (buffer.currentIndex >= buffer.bars.length) {
      this.stopPlayback();
      return false;
    }

    const nextSourceBar = buffer.bars[buffer.currentIndex];
    const isChildReplay =
      normalizeResolution(this.session.replayResolution) !== normalizeResolution(this.session.chartResolution) &&
      Boolean(this.session.buffer.parentBars?.length);

    let finalTargetBar: Bar;
    let initialFromBar: Bar;
    const defaultDuration = isChildReplay ? 250 : 350;
    const actualDuration = durationMs ?? defaultDuration;

    if (isChildReplay) {
      const parentBar = findParentBarForChild(nextSourceBar.time, this.session.buffer.parentBars!);
      const parentTime = parentBar ? parentBar.time : nextSourceBar.time;
      const nextAggregate = aggregateReplayBar(this.currentAggregate, nextSourceBar, parentTime);

      if (this.currentAggregate && this.currentAggregate.time === parentTime) {
        initialFromBar = this.currentAggregate;
      } else {
        // Brand new parent candle opens
        initialFromBar = {
          time: parentTime,
          open: nextAggregate.open,
          high: nextAggregate.open,
          low: nextAggregate.open,
          close: nextAggregate.open,
          volume: 0,
        };
      }
      finalTargetBar = nextAggregate;
    } else {
      initialFromBar = {
        time: nextSourceBar.time,
        open: nextSourceBar.open,
        high: nextSourceBar.open,
        low: nextSourceBar.open,
        close: nextSourceBar.open,
        volume: 0,
      };
      finalTargetBar = nextSourceBar;
    }

    const generation = this.playbackGeneration;
    const animated = await this.animateBar(
      initialFromBar,
      finalTargetBar,
      actualDuration,
      generation,
      isChildReplay
    );

    if (!animated || !this.session) {
      return false;
    }

    buffer.currentIndex += 1;
    this.session.currentTimeMs = nextSourceBar.time;
    this.session.hasRevealedBars = true;
    if (isChildReplay) {
      this.currentAggregate = finalTargetBar;
    } else {
      this.currentAggregate = null;
    }
    this.broadcastState();
    return true;
  }

  public togglePlay(): void {
    if (this.session?.isPlaying) {
      this.stopPlayback();
    } else {
      this.startPlayback();
    }
  }

  public startPlayback(): void {
    const session = this.session;
    if (!session || session.isPlaying || this.isLoading) {
      return;
    }
    session.isPlaying = true;
    const generation = ++this.playbackGeneration;
    this.broadcastState();
    void this.runPlaybackLoop(generation);
  }

  /**
   * Pure TradingView playback clock:
   * session.speedMs is strictly the interval between replay updates (e.g. 1000ms = 1 upd per sec).
   */
  private async runPlaybackLoop(generation: number): Promise<void> {
    while (
      this.session &&
      this.session.isPlaying &&
      generation === this.playbackGeneration
    ) {
      const session = this.session;
      const cycleStarted = performance.now();
      const updateIntervalMs = session.speedMs;

      const isChildReplay =
        normalizeResolution(session.replayResolution) !== normalizeResolution(session.chartResolution) &&
        Boolean(session.buffer.parentBars?.length);

      // Transition takes a fraction of the tick, then rests stably
      const transitionDurationMs = isChildReplay
        ? Math.min(350, Math.max(70, updateIntervalMs * 0.35))
        : Math.min(450, Math.max(70, updateIntervalMs * 0.65));

      const advanced = await this.stepForward(transitionDurationMs);
      if (!advanced || !this.session || generation !== this.playbackGeneration) {
        break;
      }

      const elapsed = performance.now() - cycleStarted;
      const remaining = Math.max(0, updateIntervalMs - elapsed);
      if (remaining > 0) {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, remaining);
        });
      }
    }

    if (this.session && generation === this.playbackGeneration) {
      this.session.isPlaying = false;
      this.broadcastState();
    }
  }

  public stopPlayback(): void {
    this.playbackGeneration += 1;
    if (this.session) {
      this.session.isPlaying = false;
    }
    this.isAnimatingBar = false;
    this.broadcastState();
  }

  public setSpeed(speed: ReplaySpeedMs): void {
    if (!this.session) return;
    this.session.speedMs = speed;
    this.broadcastState();
  }

  public async exitReplay(widget: IChartingLibraryWidget, chart: IChartWidgetApi): Promise<void> {
    this.stopPlayback();
    const operation = ++this.operationGeneration;
    this.session = null;
    this.formingBar = null;
    this.currentAggregate = null;
    this.activeAnimation = null;
    this.suppressLiveTicks = true;
    this.isLoading = true;
    this.broadcastState();

    try {
      chart.applyOverrides({ 'mainSeriesProperties.showCountdown': true });
    } catch {
      /* silent */
    }

    try {
      widget.resetCache();
      chart.resetData();
      await chart.dataReady();
    } catch (e) {
      console.error(`[ReplayController:${this.paneId}] Exit reset error:`, e);
    } finally {
      if (operation !== this.operationGeneration) return;
      this.suppressLiveTicks = false;
      this.isLoading = false;
      this.broadcastState();
    }
  }

  public dispose(chart?: IChartWidgetApi | null): void {
    this.operationGeneration += 1;
    this.stopPlayback();
    if (this.isSelectingCandle && chart) {
      this.cancelCandleSelection(chart);
    }
    if (chart) {
      try {
        chart.applyOverrides({ 'mainSeriesProperties.showCountdown': true });
      } catch {
        /* silent */
      }
    }
    this.session = null;
    this.formingBar = null;
    this.currentAggregate = null;
    this.activeAnimation = null;
    this.realtimeCallbacks.clear();
    this.suppressLiveTicks = false;
    this.isLoading = false;
  }

  private broadcastState(): void {
    if (!this.onStateChange) return;
    if (!this.session) {
      this.onStateChange({
        isActive: false,
        isSelectingCandle: this.isSelectingCandle,
        isLoading: this.isLoading,
        isAnimating: false,
        isPlaying: false,
        speedMs: 1000,
        symbol: null,
        chartResolution: '1D',
        replayResolution: '15',
        currentTimeMs: null,
        hasMoreBars: false,
      });
      return;
    }

    this.onStateChange({
      isActive: true,
      isSelectingCandle: this.isSelectingCandle,
      isLoading: this.isLoading,
      isAnimating: this.isAnimatingBar,
      isPlaying: this.session.isPlaying,
      speedMs: this.session.speedMs,
      symbol: this.session.symbol,
      chartResolution: this.session.chartResolution,
      replayResolution: this.session.replayResolution,
      currentTimeMs: this.session.currentTimeMs,
      hasMoreBars: this.session.buffer.currentIndex < this.session.buffer.bars.length,
    });
  }
}
