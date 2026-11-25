'use client';

import { ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

interface WidgetUnavailableProps {
  /** What the panel was going to show, e.g. "Market heatmap". */
  label: string;
  /** Height the embed would have taken, so nothing below it shifts. */
  height?: number;
  className?: string;
}

/**
 * Shown in place of a TradingView embed when its CDN is unreachable — see
 * lib/tv-embed-availability.ts for when and why that happens.
 */
export default function WidgetUnavailable({
  label,
  height,
  className,
}: WidgetUnavailableProps) {
  return (
    <div
      className={cn(
        // `h-full` so it fills the fixed-height PanelBody it usually replaces
        // rather than collapsing to its own text and leaving the panel gaping.
        // Harmless where the parent has no set height — it resolves to auto.
        'flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg border border-hairline bg-surface-1 px-4 py-6 text-center',
        className,
      )}
      // Short panels (the 76px ticker strip) would otherwise be forced open by
      // the padding; tall ones need the height or the page reflows on swap.
      style={height ? { minHeight: `${height}px` } : undefined}
    >
      <ShieldAlert className="size-5 shrink-0 text-accent-ink" aria-hidden />
      <p className="text-xs font-medium text-text-primary">{label} unavailable</p>
      <p className="max-w-xs text-xs leading-relaxed text-text-secondary">
        Couldn&apos;t reach TradingView. Reload the page to try again.
      </p>
    </div>
  );
}
