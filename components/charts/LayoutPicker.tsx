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
  return (
    <div
      className="grid h-4 w-4 gap-[1.5px]"
      style={{ gridTemplateAreas: templateAreas(layout) }}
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
}

export default function LayoutPicker({ value, maxPanes, onChange, isMobileLandscape }: LayoutPickerProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({
      top: Math.round(r.bottom + OFFSET),
      // Right-anchored to the trigger, then held clear of the viewport edge.
      right: Math.round(Math.max(OFFSET, window.innerWidth - r.right)),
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
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };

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
          aria-label="Choose a chart layout"
          style={{ position: 'fixed', top: pos.top, right: pos.right }}
          className="z-[60] w-max rounded-xl border border-hairline bg-surface-1 p-1.5 shadow-elev-2 backdrop-blur-md"
        >
          {counts.map((count, i) => (
            <div
              key={count}
              className={`flex items-center gap-1.5 px-1 py-1 ${i > 0 ? 'border-t border-hairline' : ''}`}
            >
              <span className="w-3 shrink-0 text-right font-mono text-[10px] text-text-muted">{count}</span>
              {layoutsForCount(count).map((layout) => (
                <button
                  key={layout.id}
                  onClick={() => { onChange(layout); setOpen(false); }}
                  aria-pressed={value === layout.id}
                  aria-label={layout.label}
                  title={layout.label}
                  className={`rounded-md p-1.5 transition-colors ${
                    value === layout.id
                      ? 'bg-brand-500 text-ink shadow-xs'
                      : 'text-text-secondary hover:bg-surface-3 hover:text-text-primary'
                  }`}
                >
                  <LayoutGlyph layout={layout} />
                </button>
              ))}
            </div>
          ))}
        </div>,
        document.fullscreenElement ?? document.body,
      )
    : null;

  return (
    <div className={`h-7 sm:h-7.5 flex shrink-0 items-center rounded-lg bg-surface-2/70 p-0.5 border border-hairline shadow-xs ${
      isMobileLandscape ? '!h-5' : ''
    }`}>
      <button
        ref={triggerRef}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Chart layout"
        className={`h-6 sm:h-[26px] px-2 sm:px-2.5 rounded-md text-[11px] font-semibold leading-none flex items-center gap-1.5 transition-all ${
          isMobileLandscape ? '!h-5 !px-1.5 !text-[10px]' : ''
        } ${
          open
            ? 'bg-surface-1 text-text-primary shadow-xs border border-hairline'
            : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/80'
        }`}
      >
        <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
        <span className="hidden sm:inline">Layout</span>
      </button>
      {panel}
    </div>
  );
}
