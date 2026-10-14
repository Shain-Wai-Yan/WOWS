'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Eye, EyeOff, Activity, Table2, X, RefreshCw } from 'lucide-react';
import {
  extractDataWindowState,
  type DataWindowState,
  type CrosshairMoveParams,
} from '@/lib/data-window-service';

export interface DataWindowProps {
  /** The active TradingView chart instance or handle */
  activeChart?: unknown;
  /** Optional title override */
  title?: string;
  /** Optional close callback for the panel */
  onClose?: () => void;
  /** Optional custom CSS classes */
  className?: string;
  /** Optional theme override */
  theme?: 'dark' | 'light';
}

export default function DataWindow({
  activeChart,
  title = 'Data window',
  onClose,
  className = '',
}: DataWindowProps) {
  const [state, setState] = useState<DataWindowState>(() =>
    extractDataWindowState(activeChart, null)
  );

  const activeChartRef = useRef<unknown>(activeChart);
  activeChartRef.current = activeChart;
  const isAtCrosshairRef = useRef(false);

  const updateFromChart = useCallback((crosshairParams?: CrosshairMoveParams | unknown) => {
    const chart = activeChartRef.current;
    if (!chart) return;
    try {
      const nextState = extractDataWindowState(chart, crosshairParams ?? null);
      isAtCrosshairRef.current = nextState.atCrosshairPosition;
      setState(nextState);
    } catch {
      /* ignore */
    }
  }, []);

  // Subscribe to chart crosshair movements and polling
  useEffect(() => {
    const chart = activeChart as {
      crossHairMoved?: () => {
        subscribe: (target: unknown, cb: (params: unknown) => void) => void;
        unsubscribe: (target: unknown, cb: (params: unknown) => void) => void;
      };
      onIntervalChanged?: () => {
        subscribe: (target: unknown, cb: () => void) => void;
        unsubscribe: (target: unknown, cb: () => void) => void;
      };
      onSymbolChanged?: () => {
        subscribe: (target: unknown, cb: () => void) => void;
        unsubscribe: (target: unknown, cb: () => void) => void;
      };
    } | undefined;

    if (!chart) {
      setState(extractDataWindowState(null, null));
      return;
    }

    // Initial sync from chart
    updateFromChart();

    const onCrosshair = (params: unknown) => {
      updateFromChart(params);
    };

    const onChartDataChange = () => {
      updateFromChart();
    };

    let cleanupCrosshair: (() => void) | null = null;
    let cleanupInterval: (() => void) | null = null;
    let cleanupSymbol: (() => void) | null = null;

    try {
      if (typeof chart.crossHairMoved === 'function') {
        chart.crossHairMoved().subscribe(null, onCrosshair);
        cleanupCrosshair = () => {
          try {
            chart.crossHairMoved?.().unsubscribe(null, onCrosshair);
          } catch { /* ignore */ }
        };
      }
    } catch { /* ignore */ }

    try {
      if (typeof chart.onIntervalChanged === 'function') {
        chart.onIntervalChanged().subscribe(null, onChartDataChange);
        cleanupInterval = () => {
          try {
            chart.onIntervalChanged?.().unsubscribe(null, onChartDataChange);
          } catch { /* ignore */ }
        };
      }
    } catch { /* ignore */ }

    try {
      if (typeof chart.onSymbolChanged === 'function') {
        chart.onSymbolChanged().subscribe(null, onChartDataChange);
        cleanupSymbol = () => {
          try {
            chart.onSymbolChanged?.().unsubscribe(null, onChartDataChange);
          } catch { /* ignore */ }
        };
      }
    } catch { /* ignore */ }

    // Periodic check to ensure real-time price updates on last bar reflect in Data Window
    // Only poll when not actively inspecting a historical candle via crosshair
    const pollInterval = window.setInterval(() => {
      if (!isAtCrosshairRef.current) {
        updateFromChart();
      }
    }, 1500);

    return () => {
      window.clearInterval(pollInterval);
      cleanupCrosshair?.();
      cleanupInterval?.();
      cleanupSymbol?.();
    };
  }, [activeChart, updateFromChart]);

  // Toggle study visibility
  const handleToggleStudy = useCallback((studyId: string, currentVisible: boolean) => {
    const chart = activeChart as {
      getStudyById?: (id: string) => { setVisible: (v: boolean) => void };
      model?: () => { model?: () => { setProperty?: (p: unknown, v: boolean) => void } };
    } | undefined;

    if (!chart) return;

    try {
      if (typeof chart.getStudyById === 'function') {
        const study = chart.getStudyById(studyId);
        if (study && typeof study.setVisible === 'function') {
          study.setVisible(!currentVisible);
          // Optimistically update local state
          setState((prev) => ({
            ...prev,
            studies: prev.studies.map((s) =>
              s.id === studyId ? { ...s, isVisible: !currentVisible } : s
            ),
          }));
          return;
        }
      }
    } catch { /* ignore */ }
  }, [activeChart]);

  // Toggle series visibility
  const handleToggleSeries = useCallback((currentVisible: boolean) => {
    const chart = activeChart as {
      getSeries?: () => { setVisible: (v: boolean) => void };
    } | undefined;

    if (!chart || typeof chart.getSeries !== 'function') return;

    try {
      const series = chart.getSeries();
      if (series && typeof series.setVisible === 'function') {
        series.setVisible(!currentVisible);
        setState((prev) => (prev.series ? {
          ...prev,
          series: { ...prev.series, isVisible: !currentVisible },
        } : prev));
      }
    } catch { /* ignore */ }
  }, [activeChart]);

  const { dateInfo, series, studies } = state;
  const hasData = Boolean(dateInfo || series || studies.length > 0);

  return (
    <div
      data-testid="data-window-container"
      className={`flex h-full w-full flex-col overflow-hidden bg-[var(--neu-bg)] text-text-primary select-none ${className}`}
    >
      {/* Top Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--neu-rim-dark)] px-4">
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-text-muted" />
          <span className="text-[14px] font-semibold tracking-tight text-text-primary">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateFromChart()}
            className="rounded p-1 text-text-muted hover:text-text-primary transition-colors"
            title="Refresh values"
            aria-label="Refresh Data Window"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-text-muted hover:text-text-primary transition-colors"
              title="Close Data window"
              aria-label="Close Data window"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Content Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5 text-xs">
        {/* Date & Time Box */}
        {dateInfo ? (
          <div className="rounded-lg border border-[var(--neu-rim-dark)] bg-white/70 dark:bg-[#1E222D]/70 p-3 space-y-1.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-muted font-medium">Date</span>
              <span className="font-semibold text-text-primary">{dateInfo.date}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-muted font-medium">Time</span>
              <span className="font-semibold text-text-primary">{dateInfo.time}</span>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[var(--neu-rim-dark)] bg-black/5 dark:bg-white/5 p-3 text-center text-text-muted">
            Hover over chart candles to inspect data
          </div>
        )}

        {/* Main Series Section */}
        {series && (
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between border-b border-[var(--neu-rim-dark)] pb-1.5">
              <div className="flex items-center gap-1.5 overflow-hidden font-semibold text-text-primary" title={series.title}>
                <span className="inline-block h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                <span className="truncate">{series.title}</span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleSeries(series.isVisible)}
                className="text-text-muted hover:text-text-primary transition-colors p-0.5"
                title={series.isVisible ? 'Hide series' : 'Show series'}
                aria-label={series.isVisible ? 'Hide series' : 'Show series'}
              >
                {series.isVisible ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-text-muted opacity-60" />
                )}
              </button>
            </div>

            {series.isVisible && (
              <div className="space-y-1.5 pl-1 pr-0.5">
                {series.items.map((item, idx) => (
                  <div key={`${item.title}-${idx}`} className="flex items-center justify-between">
                    <span className="text-text-muted">{item.title}</span>
                    <span
                      className="font-medium"
                      style={{ color: item.color || undefined }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Studies / Indicators Sections */}
        {studies.map((study) => (
          <div key={study.id} className="space-y-2 border-t border-[var(--neu-rim-dark)] pt-3">
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-1.5 overflow-hidden text-text-primary font-medium" title={study.title}>
                <Activity className="h-3.5 w-3.5 text-text-muted shrink-0" />
                <span className="truncate">{study.title}</span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleStudy(study.id, study.isVisible)}
                className="text-text-muted hover:text-text-primary transition-colors p-0.5"
                title={study.isVisible ? 'Hide indicator' : 'Show indicator'}
                aria-label={study.isVisible ? 'Hide indicator' : 'Show indicator'}
              >
                {study.isVisible ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-text-muted opacity-60" />
                )}
              </button>
            </div>

            {study.isVisible && (
              <div className="space-y-1.5 pl-1 pr-0.5">
                {study.items.map((item, idx) => (
                  <div key={`${item.title}-${idx}`} className="flex items-center justify-between">
                    <span className="text-text-muted">{item.title}</span>
                    <span
                      className="font-medium"
                      style={{ color: item.color || undefined }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {/* Fallback info when no active data */}
        {!hasData && (
          <div className="py-8 text-center text-text-muted space-y-1">
            <p className="font-medium text-text-primary/80">No data points available</p>
            <p className="text-[11px] text-text-muted">
              Move cursor over chart to view coordinates & values
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
