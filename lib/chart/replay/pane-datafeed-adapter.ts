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
import { msToSeconds } from '../chart-time';

/**
 * Wraps the shared UDFDatafeed per ChartPane.
 * Intercepts getBars and subscribeBars with pane-scoped replay isolation.
 */
export class PaneDatafeedAdapter implements IDatafeedChartApi {
  constructor(
    private paneId: string,
    private sharedDatafeed: UDFDatafeed,
    private replayController: ReplayController
  ) {}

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
    const wrappedTick: SubscribeBarsCallback = (bar: Bar) => {
      // Check the dedicated suppression gate
      if (this.replayController.shouldSuppressLiveTicks()) {
        return;
      }
      onTick(bar);
    };

    // Register TradingView callback with ReplayController using local subscriberUID
    const symbolKey = (symbolInfo.ticker || symbolInfo.name || '').trim();
    this.replayController.registerRealtimeCallback(
      subscriberUID,
      symbolKey,
      resolution,
      onTick
    );

    this.sharedDatafeed.subscribeBars(
      symbolInfo,
      resolution,
      wrappedTick,
      this.upstreamUid(subscriberUID),
      onResetCacheNeededCallback
    );
  }

  public unsubscribeBars(subscriberUID: string): void {
    this.replayController.unregisterRealtimeCallback(subscriberUID);
    this.sharedDatafeed.unsubscribeBars(this.upstreamUid(subscriberUID));
  }

  /**
   * Proxies server time when supported by the shared datafeed.
   */
  public getServerTime(callback: (serverTime: number) => void): void {
    this.sharedDatafeed.getServerTime(callback);
  }
}
