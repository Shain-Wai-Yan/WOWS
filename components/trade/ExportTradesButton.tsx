"use client";

import React, { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { exportTrades } from "@/lib/actions/paperTrading.actions";
import { UTF8_BOM } from "@/lib/csv";
import { toast } from "sonner";

export default function ExportTradesButton() {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const result = await exportTrades();
      if (!result.success) {
        toast.error(result.error || "Export failed");
        return;
      }
      const blob = new Blob([UTF8_BOM + result.data.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.data.filename;
      a.click();
      requestAnimationFrame(() => URL.revokeObjectURL(url));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={download}
      disabled={busy}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-2 px-3 text-xs font-semibold text-zinc-300 hover:text-gray-100 hover:bg-surface-3 disabled:opacity-50 transition-colors"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      Export CSV
    </button>
  );
}
