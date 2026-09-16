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
    <div className={`overflow-x-auto rounded-xl border border-hairline bg-surface-1 shadow-sm ${containerClassName}`}>
      <table className={`w-full min-w-[36rem] text-sm ${className}`}>
        <thead className="sticky top-0 z-10">
          <tr className="border-b border-hairline text-left text-xs uppercase tracking-wider text-zinc-500 bg-surface-2/95 backdrop-blur-md">
            {headers.map((h, i) => (
              <th key={i} scope="col" className={`px-3.5 py-3 font-semibold ${i >= 3 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, mono, className = "" }: { children: React.ReactNode; mono?: boolean; className?: string }) {
  return (
    <td
      className={`px-3.5 py-3 text-foreground text-right ${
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
          : "text-foreground bg-transparent"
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1 py-12 px-4 text-center shadow-sm">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button
          onClick={onAction}
          size="sm"
          className="mt-4 h-8 bg-yellow-500 text-xs font-bold text-ink hover:bg-yellow-400 shadow-sm"
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
