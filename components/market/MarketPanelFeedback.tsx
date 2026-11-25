import type { ReactNode } from "react";

export default function MarketPanelFeedback({ children, onRetry }: {
  children: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs text-text-secondary">
      <span role="status">{children}</span>
      {onRetry && (
        <button type="button" className="rounded-md px-2 py-1 font-semibold text-accent-ink underline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
