"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";

export default function LiveSyncButton() {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startRefresh(() => router.refresh())}
      disabled={refreshing}
      title="Reload the latest published data"
      className="neu-inset-sm inline-flex items-center gap-1.5 rounded-xl border border-[var(--neu-rim-dark)] px-3 py-1.5 text-xs font-mono font-semibold text-text-muted hover:text-text-primary transition-all cursor-pointer disabled:opacity-50"
    >
      <RefreshCw className={`h-3 w-3 text-brand-400 ${refreshing ? "animate-spin" : ""}`} />
      <span>{refreshing ? "Refreshing…" : "Refresh view"}</span>
    </button>
  );
}
