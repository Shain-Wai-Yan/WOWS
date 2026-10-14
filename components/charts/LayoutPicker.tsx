'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGrid } from 'lucide-react';
import {
  availableCounts,
  layoutsForCount,
  templateAreas,
  SLOTS,
  type ChartLayout,
} from '@/lib/chart-layouts';

/** Gap between the trigger and the panel, and the margin kept from the viewport edge. */
const OFFSET = 8;

/**
 * A miniature of the layout it selects.
 *
 * Built from the same `grid-template-areas` string the real grid uses, so the
 * icon cannot drift from what clicking it produces — there is no second drawing
 * of each arrangement to keep in step, and adding a layout to
 * `lib/chart-layouts.ts` gives it a correct icon for free.
 */
function LayoutGlyph({ layout }: { layout: ChartLayout }) {
  const columns = layout.areas[0]?.trim().split(/\s+/).length ?? 1;
  return (
    <div
      className="grid h-5 w-5 gap-[1.5px]"
      style={{
        gridTemplateAreas: templateAreas(layout),
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.areas.length}, minmax(0, 1fr))`,
      }}
      aria-hidden="true"
    >
      {SLOTS.slice(0, layout.count).map((slot) => (
        <div key={slot} style={{ gridArea: slot }} className="rounded-[1px] bg-current" />
      ))}
    </div>
  );
}

interface LayoutPickerProps {
  /** Currently applied layout id. */
  value: string;
  /** Highest pane count this device and symbol list allow. */
  maxPanes: number;
  onChange: (layout: ChartLayout) => void;
  isMobileLandscape?: boolean;

  // Sync in layout states and callbacks
  syncSymbol?: boolean;
  onSyncSymbolChange?: (enabled: boolean) => void;
  syncInterval?: boolean;
  onSyncIntervalChange?: (enabled: boolean) => void;
  syncCrosshair?: boolean;
  onSyncCrosshairChange?: (enabled: boolean) => void;
  syncTime?: boolean;
  onSyncTimeChange?: (enabled: boolean) => void;
  syncDateRange?: boolean;
  onSyncDateRangeChange?: (enabled: boolean) => void;
}

function SyncToggle({
  label,
  info,
  checked,
  onChange,
}: {
  label: string;
  info: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div className="flex items-center justify-between py-1 px-1.5 rounded-lg hover:bg-[var(--neu-surface-hover)] transition-colors">
      <div className="flex items-center gap-1.5">
        <span className="text-[13px] font-medium text-text-primary select-none">{label}</span>
        <div className="relative inline-flex items-center">
          <button
            type="button"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            onFocus={() => setShowTooltip(true)}
            onBlur={() => setShowTooltip(false)}
            title={info}
            aria-label={`${label} sync info`}
            className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#B2B5BE] dark:bg-[#50535E] text-[10px] font-bold text-white transition-opacity hover:opacity-80 cursor-help"
          >
            i
          </button>
          {showTooltip && (
            <div
              role="tooltip"
              className="absolute left-5 top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-md border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] px-2.5 py-1 text-xs text-text-primary shadow-lg neu-card pointer-events-none"
            >
              {info}
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={`Toggle ${label} sync`}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          checked ? 'bg-[#2A2E39] dark:bg-zinc-200' : 'bg-[#E0E3EB] dark:bg-zinc-700'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full shadow-sm transition-transform duration-200 ${
            checked
              ? 'translate-x-[18px] bg-white dark:bg-zinc-900'
              : 'translate-x-[2px] bg-white'
          }`}
        />
      </button>
    </div>
  );
}

export default function LayoutPicker({
  value,
  maxPanes,
  onChange,
  isMobileLandscape,
  syncSymbol,
  onSyncSymbolChange,
  syncInterval,
  onSyncIntervalChange,
  syncCrosshair,
  onSyncCrosshairChange,
  syncTime,
  onSyncTimeChange,
  syncDateRange,
  onSyncDateRangeChange,
}: LayoutPickerProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const panelWidth = Math.min(390, window.innerWidth - OFFSET * 2);
    const panelHeight = Math.min(620, window.innerHeight * 0.85);
    const roomBelow = window.innerHeight - r.bottom - OFFSET;
    const roomAbove = r.top - OFFSET;
    const top = roomBelow >= Math.min(panelHeight, 240) || roomBelow >= roomAbove
      ? r.bottom + OFFSET
      : Math.max(OFFSET, r.top - OFFSET - panelHeight);
    setPos({
      top: Math.round(top),
      // Prefer right-aligning with the trigger, but keep both panel edges visible.
      left: Math.round(Math.min(
        window.innerWidth - OFFSET - panelWidth,
        Math.max(OFFSET, r.right - panelWidth),
      )),
    });
  }, []);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    // The trigger lives in a horizontally scrollable strip, so it can move
    // under the panel without the window itself scrolling — hence `capture`,
    // which catches scrolls on any ancestor rather than only the document.
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  const counts = availableCounts(maxPanes);

  /**
   * The panel is portalled out of the control strip, and has to be.
   *
   * That strip is a horizontal scroller (`.scroll-x` → `overflow-x: auto`), and
   * a box that scrolls in one axis clips in both — CSS computes `overflow-y` to
   * `auto` as soon as `overflow-x` is not `visible`. An absolutely positioned
   * panel below the trigger was therefore in the DOM, correct in every respect,
   * and cropped to nothing. Fixed positioning against a portal root is immune to
   * whatever any ancestor does with overflow.
   *
   * The root is the fullscreen element when there is one: while the grid is
   * fullscreen the browser renders only that subtree, so a panel appended to
   * `document.body` would not be shown at all.
   */
  const panel = open && pos && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Choose a chart layout and sync settings"
          style={{ position: 'fixed', top: pos.top, left: pos.left }}
          className="z-[60] max-h-[min(85vh,620px)] w-[min(25rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] p-2.5 neu-card backdrop-blur-md shadow-2xl"
        >
          {counts.map((count, i) => (
            <div
              key={count}
              className={`flex items-start gap-2 px-1 py-1.5 ${i > 0 ? 'border-t border-[var(--neu-rim-dark)]' : ''}`}
            >
              <span className="mt-1.5 w-4 shrink-0 text-right font-mono text-xs text-text-muted">{count}</span>
              <div className="flex min-w-0 flex-wrap gap-1" role="group" aria-label={`${count} chart layouts`}>
                {layoutsForCount(count).map((layout) => (
                  <button
                    type="button"
                    key={layout.id}
                    onClick={() => {
                      onChange(layout);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    aria-pressed={value === layout.id}
                    aria-label={layout.label}
                    title={layout.label}
                    className={`rounded-lg border p-1.5 transition-all cursor-pointer ${
                      value === layout.id
                        ? 'border-amber-500/40 neu-btn-active text-accent-ink font-bold'
                        : 'border-transparent text-text-secondary neu-btn hover:text-text-primary'
                    }`}
                  >
                    <LayoutGlyph layout={layout} />
                  </button>
                ))}
              </div>
            </div>
          ))}

          {onSyncSymbolChange && (
            <div className="mt-2.5 pt-2.5 border-t border-[var(--neu-rim-dark)]">
              <div className="px-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Sync in layout
              </div>
              <div className="flex flex-col gap-0.5">
                <SyncToggle
                  label="Symbol"
                  info="Sync symbol across all charts in layout"
                  checked={syncSymbol ?? false}
                  onChange={(v) => onSyncSymbolChange(v)}
                />
                <SyncToggle
                  label="Interval"
                  info="Sync timeframe interval across all charts in layout"
                  checked={syncInterval ?? false}
                  onChange={(v) => onSyncIntervalChange?.(v)}
                />
                <SyncToggle
                  label="Crosshair"
                  info="Sync crosshair cursor across all charts in layout"
                  checked={syncCrosshair ?? true}
                  onChange={(v) => onSyncCrosshairChange?.(v)}
                />
                <SyncToggle
                  label="Time"
                  info="Sync scroll and time position across all charts in layout"
                  checked={syncTime ?? true}
                  onChange={(v) => onSyncTimeChange?.(v)}
                />
                <SyncToggle
                  label="Date range"
                  info="Sync zoom and visible date range across all charts in layout"
                  checked={syncDateRange ?? true}
                  onChange={(v) => onSyncDateRangeChange?.(v)}
                />
              </div>
            </div>
          )}
        </div>,
        document.fullscreenElement ?? document.body,
      )
    : null;

  return (
    <div className={`h-7 sm:h-7.5 flex shrink-0 items-center rounded-lg neu-inset-sm p-0.5 border border-[var(--neu-rim-dark)] ${
      isMobileLandscape ? '!h-5' : ''
    }`}>
      <button
        type="button"
        ref={triggerRef}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Chart layout"
        className={`h-6 sm:h-[26px] px-2 sm:px-2.5 rounded-md text-[11px] font-semibold leading-none flex items-center gap-1.5 transition-all cursor-pointer ${
          isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
        } ${
          open
            ? 'neu-btn-active text-accent-ink font-bold'
            : 'neu-btn text-text-secondary hover:text-text-primary'
        }`}
      >
        <LayoutGrid className={`h-3.5 w-3.5 shrink-0 ${open ? 'text-accent-ink' : 'text-text-muted'}`} aria-hidden="true" />
        <span className="hidden sm:inline">Layout</span>
      </button>
      {panel}
    </div>
  );
}
