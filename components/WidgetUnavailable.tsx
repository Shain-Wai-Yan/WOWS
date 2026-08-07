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
 * lib/tv-embed-availability.ts for when and why that happens. This is a small,
 * honest notice, not a rebuilt panel: earlier attempts tried to replicate each
 * widget with our own data (a treemap heatmap, a technicals rating, a company
 * profile card…), which was a lot of surface area to maintain for a handful of
 * visitors on filtered networks, and never matched TradingView's own polish
 * anyway. This says what's wrong and how to fix it instead.
 *
 * States the cause rather than a generic error: the failure is entirely on the
 * network path to TradingView (the rest of the page loaded fine), and a VPN is
 * the one thing a visitor on a filtered connection can actually do about it.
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
      <ShieldAlert className="h-5 w-5 shrink-0 text-amber-500" aria-hidden />
      <p className="text-xs font-medium text-gray-300">{label} unavailable on this network</p>
      <p className="max-w-xs text-[11px] leading-relaxed text-gray-500">
        Some features won&apos;t work properly without a VPN — TradingView&apos;s
        widget service can&apos;t be reached from here. The rest of the app is unaffected.
      </p>
    </div>
  );
}
