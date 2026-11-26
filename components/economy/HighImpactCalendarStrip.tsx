"use client";

import React from "react";
import Link from "next/link";
import { MACRO_CALENDAR_PREVIEW_LIMIT, type MacroCalendarEvent } from "@/lib/macro/types";
import { ArrowRight, AlertTriangle } from "lucide-react";

interface HighImpactCalendarStripProps {
  events: MacroCalendarEvent[];
}

export default function HighImpactCalendarStrip({
  events,
}: HighImpactCalendarStripProps) {
  return (
    <div className="neu-card rounded-none sm:rounded-3xl border-x-0 sm:border-x border-y sm:border border-[var(--neu-rim)] p-3 sm:p-6 shadow-sm bg-[var(--neu-surface)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
              High-Impact Economic Calendar
            </h2>
            <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono text-rose-400 border border-[var(--neu-rim-dark)]">
              <AlertTriangle className="h-2.5 w-2.5 text-rose-400" />
              Market Moving
            </span>
          </div>
          <p className="text-xs text-text-muted">
            Scheduled sovereign policy decisions and primary economic releases
          </p>
        </div>

        <Link
          href="/calendar"
          className="neu-inset-sm inline-flex items-center gap-1.5 rounded-xl border border-[var(--neu-rim-dark)] px-3 py-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors shrink-0"
        >
          <span>Full Economic Calendar</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {events.slice(0, MACRO_CALENDAR_PREVIEW_LIMIT).map((event) => {
          const eventDate = new Date(event.date);
          const formattedDate = eventDate.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          });
          const formattedTime = eventDate.toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
            timeZoneName: "short",
          });

          return (
            <div
              key={event.id}
              className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3 hover:border-brand-400/40 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                    <span className="text-base leading-none">{event.flag}</span>
                    <span>{event.country}</span>
                  </div>
                  <span className="text-[10px] font-mono text-text-muted" suppressHydrationWarning>
                    {formattedDate} • {formattedTime}
                  </span>
                </div>
                <div className="font-bold text-xs text-text-primary mb-2 line-clamp-1">
                  {event.event}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--neu-rim-dark)]/40 text-[11px] font-mono text-text-muted">
                <div>
                  <span className="text-zinc-500">Est:</span>{" "}
                  <span className="font-semibold text-text-primary">
                    {event.estimate ?? "—"}
                    {event.unit ? ` ${event.unit}` : ""}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Prior:</span>{" "}
                  <span>
                    {event.previous ?? "—"}
                    {event.unit ? ` ${event.unit}` : ""}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
