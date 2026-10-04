import type { Metadata } from "next";
import Link from "next/link";
import CalendarView from "@/components/calendar/CalendarView";
import MarketContext from "@/components/markets/MarketContext";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Economic & Earnings Calendar",
  description:
    "Upcoming economic releases, central-bank decisions and company earnings — the scheduled events that move markets.",
  path: "/calendar",
});

/**
 * Scheduled market events.
 *
 * Displays economic releases and quarterly corporate earnings inside
 * tactile neumorphic console containers with interactive view controls.
 */
export default function CalendarPage() {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-0 pb-16 pt-4 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <header className="mb-5 px-4 sm:mb-6 sm:px-0">
        <div className="mb-2.5 flex items-center gap-2 text-xs text-text-muted">
          <Link href="/markets" className="hover:text-text-primary transition-colors font-medium">
            Markets
          </Link>
          <span className="text-text-muted/60">/</span>
          <span className="text-text-primary font-semibold">Calendar</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="neu-inset-sm h-6 w-1.5 rounded-full bg-brand-400 shrink-0 block" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">Market Calendar</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full neu-pill-inset px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-500 dark:text-emerald-400 border border-[var(--neu-rim-dark)]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
              </span>
              Live Schedule
            </span>
          </div>
          <span className="neu-inset-sm inline-flex items-center rounded-xl px-2.5 py-1 text-[10px] font-mono text-text-muted border border-[var(--neu-rim-dark)]">
            Macro Releases &amp; Earnings Reports
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-text-muted sm:text-sm">
          Track high-impact macroeconomic releases, interest rate decisions, central bank statements, and quarterly corporate earnings across major global economies.
        </p>
      </header>

      {/* Real-time Market Benchmark Strip */}
      <div className="px-4 sm:px-0">
        <MarketContext />
      </div>

      {/* Neumorphic Calendar Console Containers */}
      <div className="mt-3 px-2 sm:mt-4 sm:px-0">
        <CalendarView />
      </div>
    </div>
  );
}
