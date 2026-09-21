"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * Error overlay shown when the charting library / data fails to load.
 * Mirrors the dark-card + retry pattern used in app/(root)/error.tsx.
 */
export function ChartError({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-surface-1 px-4">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 border border-rose-500/20">
          <AlertTriangle className="h-6 w-6 text-rose-400" />
        </div>
        <p className="mb-1 text-sm text-text-primary">Chart failed to load</p>
        <p className="mb-4 text-xs text-text-muted">This is usually temporary.</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-ink font-semibold px-3 py-1.5 text-xs transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
