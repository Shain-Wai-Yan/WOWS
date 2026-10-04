"use client";

import React, { useState, useRef, useEffect } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtUSD } from "@/components/trade/format";

export function Table({
  headers,
  children,
  className = "",
  containerClassName = "",
}: {
  headers: React.ReactNode[];
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
}) {
  return (
    <div className={`overflow-x-auto bg-transparent ${containerClassName}`}>
      <table className={`w-full min-w-[36rem] text-sm ${className}`}>
        <thead className="sticky top-0 z-10">
          <tr className="border-b border-[var(--neu-rim-dark)]/30 text-left text-xs uppercase tracking-wider text-text-muted bg-transparent">
            {headers.map((h, i) => (
              <th key={i} scope="col" className={`px-3.5 py-3 font-semibold ${i >= 3 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--neu-rim-dark)]/25">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, mono, className = "" }: { children: React.ReactNode; mono?: boolean; className?: string }) {
  return (
    <td
      className={`px-3.5 py-3 text-text-primary text-right ${
        mono ? "font-mono" : ""
      } ${className} first:text-left`}
    >
      {children}
    </td>
  );
}

export function PriceFlashCell({ value, className = "" }: { value: number; className?: string }) {
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const prevValue = useRef(value);

  useEffect(() => {
    if (value > prevValue.current) {
      setFlash("up");
      const t = setTimeout(() => setFlash(null), 600);
      return () => clearTimeout(t);
    } else if (value < prevValue.current) {
      setFlash("down");
      const t = setTimeout(() => setFlash(null), 600);
      return () => clearTimeout(t);
    }
    prevValue.current = value;
  }, [value]);

  return (
    <td
      className={`px-3.5 py-3 font-mono text-right transition-colors duration-500 ease-out ${
        flash === "up" 
          ? "bg-emerald-500/20 text-emerald-400 shadow-[inset_0_0_8px_rgba(16,185,129,0.2)]" 
          : flash === "down" 
          ? "bg-rose-500/20 text-rose-400 shadow-[inset_0_0_8px_rgba(244,63,94,0.2)]" 
          : "text-text-primary bg-transparent"
      } ${className}`}
    >
      {fmtUSD(value)}
    </td>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--neu-rim-dark)]/60 bg-[var(--neu-surface)] py-12 px-4 text-center neu-well shadow-xs">
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-text-muted leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 h-8 px-3.5 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-xs font-bold text-stone-950 shadow-md flex items-center gap-1.5 transition-all active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}
