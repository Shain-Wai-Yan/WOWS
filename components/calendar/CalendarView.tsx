'use client';

import React, { useState, useMemo } from 'react';
import {
  Globe,
  Building2,
  Maximize2,
  Minimize2,
  RefreshCw,
  SlidersHorizontal,
  Info,
  ShieldCheck,
} from 'lucide-react';
import TradingViewWidget from '@/components/TradingViewWidget';
import {
  ECONOMIC_CALENDAR_WIDGET_CONFIG,
  SYMBOL_EVENTS_WIDGET_CONFIG,
} from '@/lib/constants';

type CalendarViewMode = 'split' | 'macro' | 'earnings';

export default function CalendarView() {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('split');
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const handleRefresh = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshKey((k) => k + 1);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 1000);
  };

  const scriptUrl = 'https://s3.tradingview.com/external-embedding/embed-widget-';

  const earningsConfig = useMemo(
    () => ({
      ...SYMBOL_EVENTS_WIDGET_CONFIG,
      countryFilter: 'us',
      importanceFilter: '1',
    }),
    [],
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ─────────────────────────────────────────────────────────────
          1. INTERACTIVE TOOLBAR & VIEW CONTROLLER
          ───────────────────────────────────────────────────────────── */}
      <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] p-2 sm:p-2.5 shadow-sm bg-[var(--neu-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* View Mode Segmented Rail */}
          <div className="inline-flex items-center gap-1 rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'split'
                  ? 'neu-convex text-accent-ink font-bold shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Split Console</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('macro')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'macro'
                  ? 'neu-convex text-accent-ink font-bold shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-amber-500" />
              <span>Economic Only</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('earnings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'earnings'
                  ? 'neu-convex text-accent-ink font-bold shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>Earnings Only</span>
            </button>
          </div>

          {/* Right Status & Tools */}
          <div className="flex items-center gap-2 ml-auto">

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className={`group flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)] transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed ${
                isRefreshing
                  ? 'neu-btn-active !text-amber-500 shadow-inner'
                  : 'neu-btn text-text-muted hover:text-text-primary'
              }`}
              title={isRefreshing ? 'Refreshing calendar feeds...' : 'Reload calendar feeds'}
              aria-label="Reload calendar feeds"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isRefreshing
                    ? 'animate-spin text-amber-500'
                    : 'group-active:rotate-180 transition-transform duration-300'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. CALENDAR CONSOLE GRIDS
          ───────────────────────────────────────────────────────────── */}
      <div
        className={`grid gap-4 sm:gap-6 ${
          viewMode === 'split'
            ? 'grid-cols-1 lg:grid-cols-3'
            : 'grid-cols-1'
        }`}
      >
        {/* ECONOMIC RELEASES CONTAINER */}
        {(viewMode === 'split' || viewMode === 'macro') && (
          <section
            className={`neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] shadow-xl overflow-hidden bg-[var(--neu-surface)] p-2 sm:p-3 transition-all duration-300 ${
              viewMode === 'split' ? 'lg:col-span-2' : 'col-span-1'
            }`}
            aria-label="Economic Calendar Console"
          >
            {/* Tactile Console Header */}
            <div className="bg-gradient-to-r from-[var(--neu-surface-raised)] to-[var(--neu-surface)] border-b border-[var(--neu-rim-dark)] px-3.5 py-3 sm:px-4 sm:py-3.5 rounded-xl sm:rounded-2xl mb-2 sm:mb-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="neu-inset-sm flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)] text-amber-500 shadow-inner">
                  <Globe className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight truncate">
                      Economic Calendar
                    </h2>
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full neu-pill-inset px-2 py-0.5 text-[9px] font-mono uppercase font-bold text-amber-500 border border-[var(--neu-rim-dark)]">
                      Macro
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-text-muted truncate">
                    High-impact releases, interest rates &amp; central bank policies
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <span className="neu-pill-inset px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider text-text-muted border border-[var(--neu-rim-dark)] hidden md:inline-block">
                  US • EU • GB • JP • CN • IN
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode(viewMode === 'macro' ? 'split' : 'macro')}
                  className="neu-btn flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--neu-rim-dark)] text-text-muted hover:text-text-primary transition-all cursor-pointer"
                  title={viewMode === 'macro' ? 'Restore split view' : 'Expand economic calendar'}
                  aria-label={viewMode === 'macro' ? 'Restore split view' : 'Expand economic calendar'}
                >
                  {viewMode === 'macro' ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Debossed Monitor Bezel & Embedded View */}
            <div className="relative rounded-xl sm:rounded-2xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1 sm:p-2 bg-[var(--neu-bg)] overflow-hidden shadow-inner">
              <div
                key={`macro-${refreshKey}`}
                className="h-[520px] sm:h-[620px] lg:h-[720px] w-full"
              >
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}events.js`}
                  config={ECONOMIC_CALENDAR_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                  fallbackLabel="Economic calendar"
                />
              </div>
            </div>
          </section>
        )}

        {/* UPCOMING EARNINGS CONTAINER */}
        {(viewMode === 'split' || viewMode === 'earnings') && (
          <section
            className={`neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] shadow-xl overflow-hidden bg-[var(--neu-surface)] p-2 sm:p-3 transition-all duration-300 ${
              viewMode === 'split' ? 'lg:col-span-1' : 'col-span-1'
            }`}
            aria-label="Upcoming Corporate Earnings Console"
          >
            {/* Tactile Console Header */}
            <div className="bg-gradient-to-r from-[var(--neu-surface-raised)] to-[var(--neu-surface)] border-b border-[var(--neu-rim-dark)] px-3.5 py-3 sm:px-4 sm:py-3.5 rounded-xl sm:rounded-2xl mb-2 sm:mb-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="neu-inset-sm flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)] text-emerald-500 shadow-inner">
                  <Building2 className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight truncate">
                      Upcoming Earnings
                    </h2>
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full neu-pill-inset px-2 py-0.5 text-[9px] font-mono uppercase font-bold text-emerald-500 border border-[var(--neu-rim-dark)]">
                      Corporate
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-text-muted truncate">
                    Quarterly filings &amp; consensus EPS forecasts
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <span className="neu-pill-inset px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider text-text-muted border border-[var(--neu-rim-dark)] hidden md:inline-block">
                  US Leaders
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode(viewMode === 'earnings' ? 'split' : 'earnings')}
                  className="neu-btn flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--neu-rim-dark)] text-text-muted hover:text-text-primary transition-all cursor-pointer"
                  title={viewMode === 'earnings' ? 'Restore split view' : 'Expand earnings calendar'}
                  aria-label={viewMode === 'earnings' ? 'Restore split view' : 'Expand earnings calendar'}
                >
                  {viewMode === 'earnings' ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Debossed Monitor Bezel & Embedded View */}
            <div className="relative rounded-xl sm:rounded-2xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1 sm:p-2 bg-[var(--neu-bg)] overflow-hidden shadow-inner">
              <div
                key={`earnings-${refreshKey}`}
                className="h-[520px] sm:h-[620px] lg:h-[720px] w-full"
              >
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}events.js`}
                  config={earningsConfig}
                  className="h-full w-full"
                  hideAttribution
                  fallbackLabel="Upcoming earnings"
                />
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. TACTILE FOOTER NOTICE
          ───────────────────────────────────────────────────────────── */}
      <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-3 sm:p-4 bg-[var(--neu-surface)] shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-text-muted">
          <div className="flex items-center gap-2.5">
            <span className="neu-inset-sm inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--neu-rim-dark)] text-accent-ink shrink-0">
              <Info className="h-3 w-3" />
            </span>
            <p className="leading-relaxed">
              Macroeconomic releases and corporate earnings schedules are indicative and subject to real-time issuer adjustments.
            </p>
          </div>
          <span className="neu-pill-inset px-2.5 py-1 rounded-xl text-[10px] font-mono text-text-muted border border-[var(--neu-rim-dark)] shrink-0 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Verified Feeds
          </span>
        </div>
      </div>
    </div>
  );
}
