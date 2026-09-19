'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  GripVertical,
  Pause,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import {
  REPLAY_SPEED_OPTIONS,
  formatReplayIntervalLabel,
  getAvailableReplayIntervals,
  type ReplaySpeedMs,
  type ReplayStateReport,
} from '@/lib/chart/replay/replay-types';

interface ChartReplayBarProps {
  state: ReplayStateReport;
  onCancelSelection: () => void;
  onStepForward: () => void;
  onTogglePlay: () => void;
  onSpeedChange: (speed: ReplaySpeedMs) => void;
  onReplayIntervalChange?: (interval: string) => void;
  onExitReplay: () => void;
  onSelectNewCutoff?: () => void;
}

export function ChartReplayBar({
  state,
  onCancelSelection,
  onStepForward,
  onTogglePlay,
  onSpeedChange,
  onReplayIntervalChange,
  onExitReplay,
  onSelectNewCutoff,
}: ChartReplayBarProps) {
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [intervalMenuOpen, setIntervalMenuOpen] = useState(false);
  const speedMenuRef = useRef<HTMLDivElement>(null);
  const intervalMenuRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click
  useEffect(() => {
    if (!speedMenuOpen && !intervalMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (speedMenuRef.current && !speedMenuRef.current.contains(e.target as Node)) {
        setSpeedMenuOpen(false);
      }
      if (intervalMenuRef.current && !intervalMenuRef.current.contains(e.target as Node)) {
        setIntervalMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [speedMenuOpen, intervalMenuOpen]);

  // Current speed multiplier label
  const currentSpeedOption =
    REPLAY_SPEED_OPTIONS.find((opt) => opt.speedMs === state.speedMs) ??
    REPLAY_SPEED_OPTIONS[4]; // default 1x

  const availableIntervals = getAvailableReplayIntervals(
    state.chartResolution,
    state.currentTimeMs
  );

  // 1. Interactive candle selection banner
  if (state.isSelectingCandle) {
    return (
      <div className="pointer-events-auto absolute left-1/2 top-2 sm:top-3 z-40 flex -translate-x-1/2 max-w-[calc(100vw-24px)] items-center gap-2 sm:gap-3 rounded-full border border-hairline bg-surface-1 px-3 sm:px-4 py-1.5 sm:py-2 shadow-elev-overlay">
        <span className="relative flex h-2 sm:h-2.5 w-2 sm:w-2.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
          <span className="relative inline-flex h-2 sm:h-2.5 w-2 sm:w-2.5 rounded-full bg-amber-500" />
        </span>
        <span className="truncate text-[11px] sm:text-xs font-semibold text-gray-100">
          Select a bar to start replay
        </span>
        <button
          type="button"
          onClick={onCancelSelection}
          className="shrink-0 rounded-full bg-surface-2 p-1 text-gray-400 transition-colors hover:bg-surface-3 hover:text-gray-100"
          title="Cancel bar selection"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  // If Replay is not active, render nothing
  if (!state.isActive) return null;

  const dateStr = state.currentTimeMs
    ? new Date(state.currentTimeMs).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';

  const shortDateStr = state.currentTimeMs
    ? new Date(state.currentTimeMs).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : '—';

  return (
    <div className="pointer-events-auto absolute left-1/2 top-2 sm:top-3 z-40 flex -translate-x-1/2 max-w-[calc(100vw-16px)] sm:max-w-fit items-center gap-1 sm:gap-1.5 rounded-lg border border-hairline bg-surface-1 px-1.5 sm:px-2.5 py-1 sm:py-1.5 shadow-elev-2 text-gray-100">
      {/* Visual drag grip — desktop only */}
      <div className="hidden sm:flex items-center text-gray-400 px-0.5">
        <GripVertical className="h-3.5 w-3.5" />
      </div>

      {/* Jump to bar button */}
      {onSelectNewCutoff && (
        <button
          type="button"
          onClick={onSelectNewCutoff}
          disabled={state.isLoading}
          title="Jump to bar... (select new starting point)"
          className="flex items-center justify-center rounded p-1 sm:p-1.5 text-gray-400 hover:text-gray-100 hover:bg-surface-2 transition-colors disabled:opacity-40"
        >
          <Crosshair className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-500 dark:text-amber-400" />
        </button>
      )}

      {/* Step Forward 1 bar */}
      <button
        type="button"
        onClick={onStepForward}
        disabled={state.isLoading || state.isAnimating || !state.hasMoreBars}
        title="Step forward"
        className="flex items-center justify-center rounded p-1 sm:p-1.5 text-gray-400 hover:text-gray-100 hover:bg-surface-2 transition-colors disabled:opacity-40"
      >
        <SkipForward className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </button>

      {/* Play / Pause Toggle */}
      <button
        type="button"
        onClick={onTogglePlay}
        disabled={state.isLoading || !state.hasMoreBars}
        title={state.isPlaying ? 'Pause playback' : 'Play replay'}
        className={`flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full shadow-sm transition-colors disabled:opacity-40 ${
          state.isPlaying
            ? 'bg-red-600 text-white hover:bg-red-500'
            : 'bg-blue-600 text-white hover:bg-blue-500'
        }`}
      >
        {state.isPlaying ? (
          <Pause className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
        ) : (
          <Play className="ml-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5" />
        )}
      </button>

      {/* Replay Speed Dropdown Popover */}
      <div className="relative" ref={speedMenuRef}>
        <button
          type="button"
          onClick={() => {
            setSpeedMenuOpen((prev) => !prev);
            setIntervalMenuOpen(false);
          }}
          title="Replay Speed"
          className="flex items-center gap-0.5 sm:gap-1 rounded bg-surface-2 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold text-gray-100 transition-colors hover:bg-surface-3"
        >
          <span>{currentSpeedOption.multiplier}</span>
          {speedMenuOpen ? (
            <ChevronUp className="h-3 w-3 text-gray-400" />
          ) : (
            <ChevronDown className="h-3 w-3 text-gray-400" />
          )}
        </button>

        {/* Popover Menu matching TradingView style */}
        {speedMenuOpen && (
          <div className="absolute left-1/2 top-full mt-2 w-44 sm:w-48 -translate-x-1/2 max-h-[240px] overflow-y-auto rounded-lg border border-hairline bg-surface-1 py-1 shadow-elev-overlay ring-1 ring-black/10 dark:ring-white/10 z-50">
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              REPLAY SPEED
            </div>
            <div className="divide-y divide-hairline">
              {REPLAY_SPEED_OPTIONS.map((opt) => {
                const isSelected = state.speedMs === opt.speedMs;
                return (
                  <button
                    key={opt.speedMs}
                    type="button"
                    onClick={() => {
                      onSpeedChange(opt.speedMs);
                      setSpeedMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400'
                        : 'text-gray-400 hover:bg-surface-2 hover:text-gray-100'
                    }`}
                  >
                    <span className="font-semibold">{opt.multiplier}</span>
                    <span
                      className={`text-[11px] ${
                        isSelected ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-gray-400'
                      }`}
                    >
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Replay Interval Dropdown Popover (TradingView Style) */}
      {availableIntervals.length > 1 && (
        <div className="relative" ref={intervalMenuRef}>
          <button
            type="button"
            onClick={() => {
              setIntervalMenuOpen((prev) => !prev);
              setSpeedMenuOpen(false);
            }}
            title="Replay Interval (historical time advanced per update)"
            className="flex items-center gap-0.5 sm:gap-1 rounded bg-surface-2 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold text-gray-100 transition-colors hover:bg-surface-3"
          >
            <span>{formatReplayIntervalLabel(state.replayResolution, state.chartResolution)}</span>
            {intervalMenuOpen ? (
              <ChevronUp className="h-3 w-3 text-gray-400" />
            ) : (
              <ChevronDown className="h-3 w-3 text-gray-400" />
            )}
          </button>

          {intervalMenuOpen && (
            <div className="absolute left-1/2 top-full mt-2 w-48 sm:w-52 -translate-x-1/2 max-h-[240px] overflow-y-auto rounded-lg border border-hairline bg-surface-1 py-1 shadow-elev-overlay ring-1 ring-black/10 dark:ring-white/10 z-50">
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                REPLAY INTERVAL
              </div>
              <div className="divide-y divide-hairline">
                {availableIntervals.map((opt) => {
                  const isSelected =
                    state.replayResolution === opt.value ||
                    (opt.value === 'chart' && state.replayResolution === state.chartResolution);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={opt.disabled}
                      title={opt.unavailableReason}
                      onClick={() => {
                        onReplayIntervalChange?.(opt.value);
                        setIntervalMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-xs transition-colors ${
                        opt.disabled
                          ? 'cursor-not-allowed text-gray-500 opacity-50'
                          : isSelected
                          ? 'bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400'
                          : 'text-gray-400 hover:bg-surface-2 hover:text-gray-100'
                      }`}
                    >
                      <span className="font-semibold">{opt.label}</span>
                      {opt.disabled && (
                        <span className="text-[9px] font-medium text-gray-500">Unavailable</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mx-0.5 sm:mx-1 h-3.5 sm:h-4 w-px bg-hairline" />

      {/* Date and Symbol Information */}
      <div className="flex items-center gap-1 sm:gap-2 px-0.5 sm:px-1">
        <div className="hidden md:flex items-center gap-1.5">
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-600 dark:text-amber-400 uppercase">
            REPLAY
          </span>
          <span className="font-mono text-xs font-semibold text-gray-100">{state.symbol ?? '—'}</span>
          <span className="text-[10px] text-gray-400 font-mono">
            {formatReplayIntervalLabel(state.chartResolution, state.chartResolution)}
          </span>
          <span className="font-mono text-xs text-gray-400">•</span>
        </div>
        <span className="font-mono text-[11px] sm:text-xs font-medium text-gray-100 whitespace-nowrap">
          <span className="inline md:hidden">{shortDateStr}</span>
          <span className="hidden md:inline">{dateStr}</span>
        </span>
      </div>

      <div className="mx-0.5 sm:mx-1 h-3.5 sm:h-4 w-px bg-hairline" />

      {/* Exit Button */}
      <button
        type="button"
        onClick={onExitReplay}
        className="flex items-center justify-center rounded p-1 text-gray-400 transition-colors hover:bg-red-500/15 hover:text-red-500"
        title="Exit Replay and return to live market"
      >
        <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </button>
    </div>
  );
}
