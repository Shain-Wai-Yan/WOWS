"use client";

import React, { useState, useRef, useEffect } from "react";
import { RefreshCw, Check } from "lucide-react";
import { useRouter } from "next/navigation";

export default function LiveSyncButton() {
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);
  const router = useRouter();
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSynced(false);

    try {
      const res = await fetch("/api/macro/sync");
      if (res.ok) {
        setSynced(true);
        router.refresh();
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setSynced(false), 3000);
      }
    } catch (err) {
      console.warn("Macro sync failed:", err);
    } finally {
      setSyncing(false);
    }
  };


  return (
    <button
      type="button"
      onClick={handleSync}
      disabled={syncing}
      className="neu-inset-sm inline-flex items-center gap-1.5 rounded-xl border border-[var(--neu-rim-dark)] px-3 py-1.5 text-xs font-mono font-semibold text-text-muted hover:text-text-primary transition-all cursor-pointer disabled:opacity-50"
    >
      {synced ? (
        <>
          <Check className="h-3 w-3 text-emerald-400" />
          <span className="text-emerald-400">Synced Live</span>
        </>
      ) : (
        <>
          <RefreshCw
            className={`h-3 w-3 text-brand-400 ${syncing ? "animate-spin" : ""}`}
          />
          <span>{syncing ? "Syncing APIs..." : "Sync Live Feeds"}</span>
        </>
      )}
    </button>
  );
}
