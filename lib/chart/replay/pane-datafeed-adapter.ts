import type {
  Bar,
  DatafeedConfiguration,
  DatafeedErrorCallback,
  HistoryCallback,
  HistoryMetadata,
  IDatafeedChartApi,
  LibrarySymbolInfo,
  OnReadyCallback,
  PeriodParams,
  ResolutionString,
  ResolveCallback,
  SearchSymbolsCallback,
  SubscribeBarsCallback,
  SymbolResolveExtension,
} from '@/public/charting_library/datafeed-api';
import type { UDFDatafeed } from '@/lib/udf-datafeed';
import type { ReplayController } from './replay-controller';
import { msToSeconds } from '../chart-time.ts';

/**
 * Wraps the shared UDFDatafeed per ChartPane.
 * Intercepts getBars and subscribeBars with pane-scoped replay isolation.
 */
export class PaneDatafeedAdapter implements IDatafeedChartApi {
  private readonly activeSubscribers = new Set<string>();
  private readonly liveSubscribers = new Set<string>();
  private readonly onLiveStatusChange?: (live: boolean) => void;
  private reportedLive = false;

  private reportLiveStatus(): void {
    const live = !this.replayController.shouldSuppressLiveTicks() && this.liveSubscribers.size > 0;
    if (live === this.reportedLive) return;
    this.reportedLive = live;
    this.onLiveStatusChange?.(live);
  }
  private readonly paneId: string;
  private readonly sharedDatafeed: UDFDatafeed;
  private readonly replayController: ReplayController;

  constructor(
    paneId: string,
    sharedDatafeed: UDFDatafeed,
    replayController: ReplayController,
    onLiveStatusChange?: (live: boolean) => void,
  ) {
    this.paneId = paneId;
    this.sharedDatafeed = sharedDatafeed;
    this.replayController = replayController;
    this.onLiveStatusChange = onLiveStatusChange;
  }

  /** Ensures subscription IDs from different widget instances cannot collide */
  private upstreamUid(localUid: string): string {
    return `${this.paneId}:${localUid}`;
  }

  public onReady(callback: OnReadyCallback): void {
    this.sharedDatafeed.onReady(callback as (config: DatafeedConfiguration) => void);
  }

  public searchSymbols(
    userInput: string,
    exchange: string,
    symbolType: string,
    onResultReadyCallback: SearchSymbolsCallback
  ): void {
    this.sharedDatafeed.searchSymbols(userInput, exchange, symbolType, onResultReadyCallback);
  }

  public resolveSymbol(
    symbolName: string,
    onSymbolResolvedCallback: ResolveCallback,
    onResolveErrorCallback: DatafeedErrorCallback,
    extension?: SymbolResolveExtension
  ): void {
    this.sharedDatafeed.resolveSymbol(
      symbolName,
      onSymbolResolvedCallback,
      onResolveErrorCallback,
      extension
    );
  }

  /**
   * Intercepts historical data delivery:
   * Clamps the request before forwarding so the shared datafeed queries
   * history ending at currentTimeMs, supplying the full countBack window.
   */
  public getBars(
    symbolInfo: LibrarySymbolInfo,
    resolution: ResolutionString,
    periodParams: PeriodParams,
    onHistoryCallback: HistoryCallback,
    onErrorCallback: DatafeedErrorCallback
  ): void {
    const replayTimeMs = this.replayController.getHistoryBoundaryMs();
    if (replayTimeMs === null) {
      return this.sharedDatafeed.getBars(
        symbolInfo,
        resolution,
        periodParams,
        onHistoryCallback,
        onErrorCallback
      );
    }

    // Clamp periodParams.to to history boundary (including forming bar timestamp if active)
    const replayToSeconds = msToSeconds(replayTimeMs) + 1;
    const effectiveTo = Math.min(periodParams.to, replayToSeconds);
    const shiftedBy = periodParams.to - effectiveTo;
    const replayParams: PeriodParams = {
      ...periodParams,
      to: effectiveTo,
      from: Math.max(0, periodParams.from - shiftedBy),
    };

    this.sharedDatafeed.getBars(
      symbolInfo,
      resolution,
      replayParams,
      (bars: Bar[] = [], meta?: HistoryMetadata) => {
        const safeBars = bars || [];
        const visible = safeBars.filter((b) => b.time <= replayTimeMs);
        const forming = this.replayController.getFormingBar();

        if (forming) {
          const existingIndex = visible.findIndex((b) => b.time === forming.time);
          if (existingIndex >= 0) {
            // Protect against pan/zoom revealing the completed future candle:
            // Replace completed historical bar with our forming partial bar
            visible[existingIndex] = forming;
          } else {
            visible.push(forming);
          }
          visible.sort((a, b) => a.time - b.time);
        }

        onHistoryCallback(
          visible,
          visible.length > 0 ? { ...meta, noData: false, nextTime: undefined } : meta
        );
      },
      onErrorCallback
    );
  }

  /**
   * Intercepts realtime subscription:
   * Namespaces subscriberUID and suppresses live ticks if Replay is active on this pane.
   */
  public subscribeBars(
    symbolInfo: LibrarySymbolInfo,
    resolution: ResolutionString,
    onTick: SubscribeBarsCallback,
    subscriberUID: string,
    onResetCacheNeededCallback: () => void
  ): void {
    // Defensive against a library reusing a local UID without first releasing
    // it. Keeping both would make teardown order decide which stream survives.
    if (this.activeSubscribers.has(subscriberUID)) {
      this.unsubscribeBars(subscriberUID);
    }

    const scopedUid = this.upstreamUid(subscriberUID);
    const wrappedTick: SubscribeBarsCallback = (bar: Bar) => {
      this.reportLiveStatus();
      // Check the dedicated suppression gate
      if (this.replayController.shouldSuppressLiveTicks()) {
        return;
      }
      onTick(bar);
    };

    // Scope both registries. A removed iframe may unsubscribe after its
    // replacement has already reused the same TradingView-local UID; without
    // the widget namespace, that late cleanup can remove the new callback.
    const symbolKey = (symbolInfo.ticker || symbolInfo.name || '').trim();
    this.replayController.registerRealtimeCallback(
      scopedUid,
      symbolKey,
      resolution,
      onTick
    );
    this.activeSubscribers.add(subscriberUID);

    try {
      this.sharedDatafeed.subscribeBars(
        symbolInfo,
        resolution,
        wrappedTick,
        scopedUid,
        onResetCacheNeededCallback,
        (live) => {
          if (!this.activeSubscribers.has(subscriberUID)) return;
          if (live) this.liveSubscribers.add(subscriberUID);
          else this.liveSubscribers.delete(subscriberUID);
          this.reportLiveStatus();
        },
      );
    } catch (error) {
      this.activeSubscribers.delete(subscriberUID);
      this.replayController.unregisterRealtimeCallback(scopedUid);
      throw error;
    }
  }

  public unsubscribeBars(subscriberUID: string): void {
    const scopedUid = this.upstreamUid(subscriberUID);
    this.activeSubscribers.delete(subscriberUID);
    this.liveSubscribers.delete(subscriberUID);
    this.reportLiveStatus();
    this.replayController.unregisterRealtimeCallback(scopedUid);
    this.sharedDatafeed.unsubscribeBars(scopedUid);
  }

  /** Releases subscriptions even if a removed widget forgets to do so. */
  public dispose(): void {
    for (const subscriberUID of Array.from(this.activeSubscribers)) {
      this.unsubscribeBars(subscriberUID);
    }
  }

  /**
   * Proxies server time when supported by the shared datafeed.
   */
  public getServerTime(callback: (serverTime: number) => void): void {
    this.sharedDatafeed.getServerTime(callback);
  }
}
