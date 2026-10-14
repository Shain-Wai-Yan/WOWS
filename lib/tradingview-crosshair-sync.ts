/**
 * TradingView Native Crosshair Synchronization Engine
 * 
 * Synchronizes crosshairs across multiple TradingView Advanced Charts / Trading Platform
 * instances with sub-pixel resolution snapping, infinite event-loop prevention,
 * passive hover styling, and cross-tab/window BroadcastChannel coordination.
 */

export interface SyncPoint {
  /** UNIX timestamp in seconds (UTC) */
  timeStamp: number;
  /** Y-axis price coordinate */
  price?: number;
  /** Originating symbol for price-match validation */
  symbol?: string;
  /** Internal TradingView sync target identifier if available */
  syncSourceTarget?: unknown;
}

export interface CrosshairSyncOptions {
  /** Sync vertical time line across different resolutions (default: true) */
  syncTime?: boolean;
  /** Sync horizontal price line across identical symbols (default: true) */
  syncPrice?: boolean;
  /** Sync horizontal price line even across DIFFERENT symbols (default: false) */
  syncPriceAcrossDifferentSymbols?: boolean;
  /** Sync across browser tabs/windows using native BroadcastChannel (default: true) */
  enableCrossTabSync?: boolean;
  /** Custom BroadcastChannel name (defaults to TradingView's native channel) */
  channelName?: string;
}

interface CrosshairBroadcastPayload {
  type: "crosshair";
  payload: {
    point: SyncPoint | null;
    envState?: unknown;
    sourceUniqueId: string;
  };
}

interface AttachedEntry {
  chart: unknown;
  widget?: unknown;
  cleanup?: () => void;
}

interface ChartModelLike {
  crosshairSource?: () => {
    price?: number | (() => number);
    clearOriginCoords?: () => void;
    clearPosition?: () => void;
    setOnHoveredChartWidget?: (hovered: boolean) => void;
    dataWindowView?: () => { update?: (index: number) => void };
    setPosition?: (index: number, price: number, pane: unknown) => void;
  };
  clearCurrentPosition?: () => void;
  setCurrentPosition?: (x: number, y: number, pane: unknown) => void;
  timeScale?: () => {
    points?: () => {
      roughIndex?: (time: number, distFn?: unknown, mode?: number) => number;
      closestIndexLeft?: (time: number) => number;
    };
    timePointToIndex?: (time: number) => number;
    indexToCoordinate?: (index: number) => number;
  };
  mainSeries?: () => {
    priceScale?: () => {
      priceToCoordinate?: (price: number, firstValue: number) => number;
    };
    syncModel?: () => {
      syncSourceTarget?: () => { uniqueId?: string };
      distance?: (target: unknown) => number;
    };
  };
  panes?: () => unknown[];
  mainPane?: () => unknown;
  paneForSource?: (source: unknown) => unknown;
  createSyncPoint?: (source: unknown, target: unknown) => {
    sourceTimeToTargetTime?: (time: number) => number;
  };
  invalidate?: (mask: number) => void;
  lightUpdate?: () => void;
  _isSettingsExternalPosition?: boolean;
}

export class TradingViewCrosshairSyncEngine {
  private _options: Required<CrosshairSyncOptions>;
  private _entries: Map<number | string, AttachedEntry> = new Map();
  private _isSettingsExternalPosition: boolean = false;
  private _isProcessingBroadcast: boolean = false;
  private _activeSourceKey: number | string | null = null;
  private _broadcastChannel: BroadcastChannel | null = null;
  private _instanceUniqueId: string;
  private _enabled: boolean = true;

  constructor(options: CrosshairSyncOptions = {}) {
    this._options = {
      syncTime: options.syncTime ?? true,
      syncPrice: options.syncPrice ?? true,
      syncPriceAcrossDifferentSymbols: options.syncPriceAcrossDifferentSymbols ?? false,
      enableCrossTabSync: options.enableCrossTabSync ?? true,
      channelName: options.channelName ?? "ChartWidgetsCollection",
    };

    // 6-character random token matching TradingView's internal randomHashN(6)
    this._instanceUniqueId = Math.random().toString(36).substring(2, 8);

    if (this._options.enableCrossTabSync && typeof BroadcastChannel !== "undefined") {
      this._initBroadcastChannel();
    }
  }

  /**
   * Enable or disable synchronization across all registered charts
   */
  public setEnabled(enabled: boolean): void {
    if (this._enabled === enabled) return;
    this._enabled = enabled;
    if (!enabled) {
      // Clear crosshair on all charts when disabled
      this._entries.forEach((entry) => {
        this._applyPositionToChart(entry, null);
      });
    }
  }

  public isEnabled(): boolean {
    return this._enabled;
  }

  /**
   * Attach a chart instance (and optional parent widget) into the sync group
   */
  public attach(key: number | string, chart: unknown, widget?: unknown): void {
    this.detach(key);

    const entry: AttachedEntry = { chart, widget };
    this._entries.set(key, entry);

    const cleanup = this._bindListeners(key, entry);
    entry.cleanup = cleanup;
  }

  /**
   * Detach a chart from the sync group
   */
  public detach(key: number | string): void {
    const existing = this._entries.get(key);
    if (existing?.cleanup) {
      try {
        existing.cleanup();
      } catch { /* silent cleanup */ }
    }
    this._entries.delete(key);
  }

  /**
   * Tear down all listeners and close the BroadcastChannel
   */
  public destroy(): void {
    this._entries.forEach((entry) => {
      try {
        entry.cleanup?.();
      } catch { /* silent cleanup */ }
    });
    this._entries.clear();

    if (this._broadcastChannel) {
      this._broadcastChannel.close();
      this._broadcastChannel = null;
    }
  }

  // =========================================================================
  // Internal Model Resolution
  // =========================================================================

  /**
   * Resolves the internal ChartModel instance across different Charting Library builds
   */
  private _resolveChartModel(target: unknown): ChartModelLike | null {
    if (!target || typeof target !== "object") return null;
    const obj = target as Record<string, unknown>;

    // 1. Direct chartModel() getter on ChartApi
    if (typeof obj.chartModel === "function") {
      try {
        const m = (obj.chartModel as () => Record<string, unknown>)();
        if (m && typeof m.crosshairSource === "function") return m as unknown as ChartModelLike;
      } catch { /* continue */ }
    }

    // 2. chartApi._chartWidget.model().model()
    if (obj._chartWidget && typeof obj._chartWidget === "object") {
      try {
        const widget = obj._chartWidget as Record<string, unknown>;
        const modelFn = widget.model as (() => Record<string, unknown>) | undefined;
        const outerModel = modelFn?.();
        const innerModelFn = outerModel?.model as (() => Record<string, unknown>) | undefined;
        const m = innerModelFn?.() ?? outerModel;
        if (m && typeof m.crosshairSource === "function") return m as unknown as ChartModelLike;
      } catch { /* continue */ }
    }

    // 3. activeChart() on widget wrapper
    if (typeof obj.activeChart === "function") {
      try {
        const chart = (obj.activeChart as () => unknown)();
        if (chart) {
          const m = this._resolveChartModel(chart);
          if (m) return m;
        }
      } catch { /* continue */ }
    }

    // 4. widget.model()
    if (typeof obj.model === "function") {
      try {
        const modelHolder = (obj.model as () => Record<string, unknown>)();
        const m = typeof modelHolder?.model === "function" ? (modelHolder.model as () => Record<string, unknown>)() : modelHolder;
        if (m && typeof m.crosshairSource === "function") return m as unknown as ChartModelLike;
      } catch { /* continue */ }
    }

    // 5. Target itself has crosshairSource
    if (typeof obj.crosshairSource === "function") {
      return obj as unknown as ChartModelLike;
    }

    return null;
  }

  // =========================================================================
  // Listener Binding & Dispatching
  // =========================================================================

  private _bindListeners(key: number | string, entry: AttachedEntry): () => void {
    const { chart, widget } = entry;
    const cleanups: Array<() => void> = [];

    const chartObj = chart as {
      crossHairMoved?: () => {
        subscribe: (target: unknown, cb: (params: { time?: number | null; price?: number | null } | null) => void) => void;
        unsubscribe: (target: unknown, cb: (params: { time?: number | null; price?: number | null } | null) => void) => void;
      };
      symbol?: () => string;
      _chartWidget?: {
        iframe?: HTMLIFrameElement;
        _mainDiv?: HTMLElement;
      };
    } | undefined;

    if (!chartObj || typeof chartObj.crossHairMoved !== "function") {
      return () => {};
    }

    // 1. Subscribe to pointer movement via public crossHairMoved delegate
    const onCrosshairMoved = (params: { time?: number | null; price?: number | null } | null) => {
      // Re-entrancy guard: if this movement was caused by an incoming sync, ignore!
      if (!this._enabled || this._isSettingsExternalPosition || this._isProcessingBroadcast) {
        return;
      }

      this._activeSourceKey = key;

      if (!params || params.time === null || params.time === undefined) {
        this._dispatchSync(null, key);
        return;
      }

      // Extract syncSourceTarget if available from source chart model
      let syncSourceTarget: unknown = undefined;
      try {
        const sourceModel = this._resolveChartModel(chart || widget);
        syncSourceTarget = sourceModel?.mainSeries?.()?.syncModel?.()?.syncSourceTarget?.();
      } catch { /* optional */ }

      const syncPoint: SyncPoint = {
        timeStamp: params.time,
        price: params.price ?? undefined,
        symbol: chartObj.symbol?.(),
        syncSourceTarget,
      };

      this._dispatchSync(syncPoint, key);
    };

    try {
      chartObj.crossHairMoved().subscribe(null, onCrosshairMoved);
      cleanups.push(() => {
        try {
          chartObj.crossHairMoved?.().unsubscribe(null, onCrosshairMoved);
        } catch { /* ignore */ }
      });
    } catch { /* subscription unavailable */ }

    // 2. Cursor Exit Detection: clear crosshair when mouse leaves chart container
    const widgetObj = widget as {
      _innerWindow?: () => Window | null;
      _iFrame?: HTMLIFrameElement;
      _iframe?: HTMLIFrameElement;
      _container?: HTMLElement;
    } | undefined;

    const iframe = widgetObj?._innerWindow?.() || widgetObj?._iFrame || widgetObj?._iframe || chartObj._chartWidget?.iframe;
    const doc = (iframe && 'document' in iframe ? (iframe as Window).document : null) || chartObj._chartWidget?._mainDiv?.ownerDocument;
    const body = doc?.body || widgetObj?._container;

    const onMouseLeave = () => {
      if (this._enabled && this._activeSourceKey === key) {
        this._dispatchSync(null, key);
        this._activeSourceKey = null;
      }
    };

    if (body?.addEventListener) {
      body.addEventListener("mouseleave", onMouseLeave, { passive: true });
      body.addEventListener("pointerleave", onMouseLeave, { passive: true });
      cleanups.push(() => {
        try {
          body.removeEventListener("mouseleave", onMouseLeave);
          body.removeEventListener("pointerleave", onMouseLeave);
        } catch { /* ignore */ }
      });
    }

    const win = doc?.defaultView || widgetObj?._innerWindow?.();
    if (win?.addEventListener) {
      win.addEventListener("blur", onMouseLeave, { passive: true });
      cleanups.push(() => {
        try {
          win.removeEventListener("blur", onMouseLeave);
        } catch { /* ignore */ }
      });
    }

    return () => {
      cleanups.forEach((c) => c());
    };
  }

  /**
   * Broadcast crosshair position to local peer charts and BroadcastChannel
   */
  private _dispatchSync(point: SyncPoint | null, sourceKey: number | string | null): void {
    if (!this._enabled) return;

    // 1. Update all local peer charts
    this._entries.forEach((entry, key) => {
      if (key !== sourceKey) {
        this._applyPositionToChart(entry, point);
      }
    });

    // 2. Broadcast to other tabs/windows
    if (this._broadcastChannel) {
      const message: CrosshairBroadcastPayload = {
        type: "crosshair",
        payload: {
          point,
          sourceUniqueId: this._instanceUniqueId,
        },
      };
      this._broadcastChannel.postMessage(message);
    }
  }

  /**
   * Applies the crosshair position to a passive chart instance
   * using TradingView's internal ChartModel coordinate projection and setCurrentPosition
   */
  private _applyPositionToChart(entry: AttachedEntry, point: SyncPoint | null): void {
    const target = entry.chart || entry.widget;
    if (!target) return;

    const chartModel = this._resolveChartModel(target);
    if (!chartModel) return;

    const crosshairSource = chartModel.crosshairSource?.();
    if (!crosshairSource) return;

    // -----------------------------------------------------------------------
    // Case 1: Mouse Left Active Chart -> Clear Position
    // -----------------------------------------------------------------------
    if (!point) {
      chartModel._isSettingsExternalPosition = true;
      this._isSettingsExternalPosition = true;
      try {
        if (typeof chartModel.clearCurrentPosition === "function") {
          chartModel.clearCurrentPosition();
        } else {
          crosshairSource.clearPosition?.();
          crosshairSource.setOnHoveredChartWidget?.(false);
          try {
            crosshairSource.dataWindowView?.()?.update?.(0);
          } catch { /* ignore */ }
          chartModel.invalidate?.(1); // InvalidationMask.cursor()
          chartModel.lightUpdate?.();
        }
      } finally {
        chartModel._isSettingsExternalPosition = false;
        this._isSettingsExternalPosition = false;
      }
      return;
    }

    // -----------------------------------------------------------------------
    // Case 2: Validate Price Permission
    // -----------------------------------------------------------------------
    const targetSymbol = (entry.chart as { symbol?: () => string } | undefined)?.symbol?.();
    const isSameSymbol = Boolean(point.symbol && targetSymbol && point.symbol === targetSymbol);
    const allowPrice = this._options.syncPrice && (isSameSymbol || this._options.syncPriceAcrossDifferentSymbols);
    const targetPrice = allowPrice ? point.price : undefined;

    // -----------------------------------------------------------------------
    // Case 3: Calculate Target Bar Index (Time coordinate)
    // -----------------------------------------------------------------------
    const timeScale = chartModel.timeScale?.();
    const mainSeries = chartModel.mainSeries?.();
    const mainPane = chartModel.paneForSource?.(mainSeries) || chartModel.panes?.()?.[0] || chartModel.mainPane?.();
    if (!timeScale || !mainPane) return;

    let targetIndex: number | null = null;

    // Step A: Calendar projection using native SyncModel if both endpoints provide uniqueId
    try {
      if (point.syncSourceTarget && typeof chartModel.createSyncPoint === "function" && typeof mainSeries?.syncModel === "function") {
        const targetSyncModel = mainSeries.syncModel();
        if (targetSyncModel) {
          const targetSyncSourceTarget = targetSyncModel.syncSourceTarget?.();
          const srcTarget = point.syncSourceTarget as { uniqueId?: string } | undefined;
          if (srcTarget?.uniqueId && targetSyncSourceTarget?.uniqueId) {
            const syncPoint = chartModel.createSyncPoint(srcTarget, targetSyncSourceTarget);
            if (syncPoint && typeof syncPoint.sourceTimeToTargetTime === "function") {
              const s = syncPoint.sourceTimeToTargetTime(point.timeStamp);
              const points = timeScale.points?.();
              if (typeof points?.roughIndex === "function") {
                const distFn = typeof targetSyncModel.distance === "function" ? targetSyncModel.distance.bind(targetSyncModel) : null;
                targetIndex = points.roughIndex(s, distFn, 1);
              }
            }
          }
        }
      }
    } catch {
      // Calendar projection fallback
    }

    // Step B: Direct timestamp to bar index snapping
    if (targetIndex === null || !Number.isFinite(targetIndex)) {
      const points = timeScale.points?.();
      if (typeof points?.roughIndex === "function") {
        targetIndex = points.roughIndex(point.timeStamp, null, 1);
      }
      if ((targetIndex === null || !Number.isFinite(targetIndex)) && typeof points?.closestIndexLeft === "function") {
        targetIndex = points.closestIndexLeft(point.timeStamp);
      }
      if ((targetIndex === null || !Number.isFinite(targetIndex)) && typeof timeScale.timePointToIndex === "function") {
        targetIndex = timeScale.timePointToIndex(point.timeStamp);
      }
    }

    if (targetIndex === null || !Number.isFinite(targetIndex)) {
      return;
    }

    // -----------------------------------------------------------------------
    // Case 4: Compute Canvas Pixel Coordinates (X, Y)
    // -----------------------------------------------------------------------
    const xCoord = typeof timeScale.indexToCoordinate === "function"
      ? timeScale.indexToCoordinate(targetIndex)
      : NaN;

    let yCoord = NaN;
    if (targetPrice !== undefined && Number.isFinite(targetPrice) && mainSeries) {
      try {
        const priceScaleHolder = mainSeries as { priceScale?: () => { priceToCoordinate?: (p: number, f: number) => number } };
        const paneHolder = mainPane as { defaultPriceScale?: () => { priceToCoordinate?: (p: number, f: number) => number }; mainDataSource?: () => { firstValue?: () => number } };
        const priceScale = priceScaleHolder.priceScale?.() || paneHolder.defaultPriceScale?.();
        const mainDataSource = paneHolder.mainDataSource?.() || mainSeries;
        const firstVal = typeof (mainDataSource as { firstValue?: () => number })?.firstValue === "function"
          ? ((mainDataSource as { firstValue: () => number }).firstValue())
          : 0;
        if (priceScale && typeof priceScale.priceToCoordinate === "function" && Number.isFinite(firstVal)) {
          yCoord = priceScale.priceToCoordinate(targetPrice, firstVal);
        }
      } catch {
        /* price scale coordinate conversion fallback */
      }
    }

    // -----------------------------------------------------------------------
    // Case 5: Apply to TradingView Engine with Re-Entrancy Locks
    // -----------------------------------------------------------------------
    chartModel._isSettingsExternalPosition = true;
    this._isSettingsExternalPosition = true;
    try {
      crosshairSource.clearOriginCoords?.();

      if (typeof chartModel.setCurrentPosition === "function" && Number.isFinite(xCoord)) {
        chartModel.setCurrentPosition(xCoord, yCoord, mainPane);
      } else if (typeof crosshairSource.setPosition === "function") {
        crosshairSource.setPosition(
          targetIndex,
          Number.isFinite(targetPrice) ? (targetPrice as number) : NaN,
          mainPane
        );
      }

      // Suppress active hover button on passive chart
      crosshairSource.setOnHoveredChartWidget?.(false);
      chartModel.invalidate?.(1); // Vo.InvalidationMask.cursor()
      chartModel.lightUpdate?.();
    } catch {
      // Graceful error isolation
    } finally {
      chartModel._isSettingsExternalPosition = false;
      this._isSettingsExternalPosition = false;
    }
  }

  // =========================================================================
  // Multi-Tab BroadcastChannel Handling
  // =========================================================================

  private _initBroadcastChannel(): void {
    try {
      this._broadcastChannel = new BroadcastChannel(this._options.channelName);
      this._broadcastChannel.onmessage = (event: MessageEvent<CrosshairBroadcastPayload>) => {
        if (!this._enabled) return;

        const data = event.data;
        if (!data || data.type !== "crosshair" || !data.payload) return;

        // Guard against cross-tab echo: ignore messages from our own instance
        if (data.payload.sourceUniqueId === this._instanceUniqueId) return;

        // Guard against cross-tab re-entrancy loop:
        // Set _isProcessingBroadcast so local widget movements during this update
        // do not re-broadcast back to BroadcastChannel
        this._isProcessingBroadcast = true;
        try {
          this._entries.forEach((entry) => {
            this._applyPositionToChart(entry, data.payload.point);
          });
        } finally {
          this._isProcessingBroadcast = false;
        }
      };
    } catch {
      /* BroadcastChannel unavailable */
    }
  }
}
