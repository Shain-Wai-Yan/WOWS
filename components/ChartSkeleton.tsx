"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * Error overlay shown when the charting library / data fails to load.
 * Mirrors the dark-card + retry pattern used in app/(root)/error.tsx.
 */
export function ChartError({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#131722] px-4">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 border border-rose-500/20">
          <AlertTriangle className="h-6 w-6 text-rose-400" />
        </div>
        <p className="text-sm text-zinc-300 mb-1">Chart failed to load</p>
        <p className="text-xs text-zinc-500 mb-4">This is usually temporary.</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-black font-semibold px-3 py-1.5 text-xs transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
