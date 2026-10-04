"use client";

import React, { useState } from "react";
import { Copy, Check, AlertCircle } from "lucide-react";
import { telemetryAudio } from "./telemetryAudio";

interface CopyTraderIdButtonProps {
  traderId: string;
  displayId?: string;
  className?: string;
  variant?: "pill" | "button" | "minimal";
  includePrefix?: boolean;
}

export default function CopyTraderIdButton({
  traderId,
  displayId,
  className = "",
  variant = "pill",
  includePrefix = true,
}: CopyTraderIdButtonProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  // Format canonical TRD-XXXXXXXX string
  const normalizedId = traderId.startsWith("TRD-")
    ? traderId
    : traderId.startsWith("trd_")
    ? `TRD-${traderId.slice(4).toUpperCase()}`
    : traderId.startsWith("trd-")
    ? `TRD-${traderId.slice(4).toUpperCase()}`
    : `TRD-${traderId.slice(-8).toUpperCase()}`;

  const formattedDisplay = displayId || (includePrefix ? normalizedId : normalizedId.replace("TRD-", ""));

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(normalizedId);
        setCopyState("copied");
        try {
          telemetryAudio.playBlip(980);
        } catch {
          /* optional audio */
        }
        setTimeout(() => setCopyState("idle"), 2000);
      } else {
        throw new Error("Clipboard API unavailable");
      }
    } catch {
      // Fallback for non-secure contexts
      try {
        const textarea = document.createElement("textarea");
        textarea.value = normalizedId;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
        setCopyState("copied");
        setTimeout(() => setCopyState("idle"), 2000);
      } catch {
        setCopyState("error");
        setTimeout(() => setCopyState("idle"), 2000);
      }
    }
  };

  if (variant === "minimal") {
    return (
      <button
        type="button"
        onClick={handleCopy}
        title="Copy Trader ID"
        aria-label={`Copy Trader ID ${normalizedId}`}
        className={`inline-flex items-center gap-1.5 font-mono text-xs text-text-muted hover:text-amber-500 transition-colors group cursor-pointer py-0.5 px-1.5 rounded-md hover:bg-[var(--neu-surface-raised)] ${className}`}
      >
        <span className="tracking-tight">{formattedDisplay}</span>
        {copyState === "copied" ? (
          <Check className="h-3 w-3 text-emerald-400 shrink-0" />
        ) : copyState === "error" ? (
          <AlertCircle className="h-3 w-3 text-rose-400 shrink-0" />
        ) : (
          <Copy className="h-3 w-3 text-text-muted/60 group-hover:text-amber-400 transition-colors shrink-0" />
        )}
      </button>
    );
  }

  if (variant === "button") {
    return (
      <button
        type="button"
        onClick={handleCopy}
        title="Copy Trader ID"
        aria-label={`Copy Trader ID ${normalizedId}`}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-mono font-medium transition-all ${
          copyState === "copied"
            ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-400"
            : copyState === "error"
            ? "bg-rose-500/15 border border-rose-500/30 text-rose-400"
            : "neu-btn border border-[var(--neu-rim)] text-text-secondary hover:text-text-primary"
        } ${className}`}
      >
        {copyState === "copied" ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span className="text-emerald-400 font-bold">Copied ID</span>
          </>
        ) : copyState === "error" ? (
          <>
            <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            <span className="text-rose-400">Failed</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 text-text-muted shrink-0" />
            <span>{formattedDisplay}</span>
          </>
        )}
      </button>
    );
  }

  // Default "pill" variant
  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Click to copy Trader ID"
      aria-label={`Copy Trader ID ${normalizedId}`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-mono transition-all group cursor-pointer border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/60 hover:border-amber-500/40 text-text-secondary hover:text-text-primary ${
        copyState === "copied"
          ? "!bg-emerald-500/15 !border-emerald-500/30 !text-emerald-400 font-bold"
          : copyState === "error"
          ? "!bg-rose-500/15 !border-rose-500/30 !text-rose-400"
          : ""
      } ${className}`}
    >
      {copyState === "copied" ? (
        <>
          <Check className="h-3 w-3 text-emerald-400 shrink-0" />
          <span className="text-emerald-400 font-bold">Copied!</span>
        </>
      ) : copyState === "error" ? (
        <>
          <AlertCircle className="h-3 w-3 text-rose-400 shrink-0" />
          <span className="text-rose-400">Failed</span>
        </>
      ) : (
        <>
          <span className="text-text-muted text-[9px] uppercase tracking-wider">ID</span>
          <span className="font-semibold text-amber-500/90 group-hover:text-amber-500">
            {formattedDisplay}
          </span>
          <Copy className="h-2.5 w-2.5 text-text-muted group-hover:text-amber-500 transition-colors ml-0.5 shrink-0" />
        </>
      )}
    </button>
  );
}
