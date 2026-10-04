import React from "react";
import { cn } from "@/lib/utils";

/**
 * The dashboard's card primitive.
 *
 * Home, the stock detail page and the crypto dashboard each hand-rolled the
 * same "rounded card with a header strip and a fixed-height body" pattern with
 * slightly different radii, borders, header padding and hardcoded hex
 * backgrounds. `Panel` is the one definition they now share, so the surfaces
 * line up across pages and there is a single place to tune them.
 */
export function Panel({
  className,
  children,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section className={cn("panel", className)} {...props}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  actions,
  /** Renders the title as this heading level. */
  as: Heading = "h2",
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("panel-head rounded-t-none sm:rounded-t-2xl", className)}>
      <div className="min-w-0 flex items-center gap-2.5">
        <span className="neu-inset-sm h-5 w-1.5 rounded-full bg-brand-400/80 shrink-0 block" aria-hidden="true" />
        <div className="min-w-0">
          <Heading className="panel-title truncate">{title}</Heading>
          {subtitle && <p className="panel-subtitle">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Body region for embedded widgets (TradingView iframes and the like), which
 * need an explicit height at every breakpoint because they can't size
 * themselves from content.
 *
 * `height` picks a rung on a shared ladder so widget panels across the app
 * grow at the same rate instead of each page inventing its own numbers.
 */
export function PanelBody({
  height,
  className,
  children,
}: {
  height?: "sm" | "md" | "lg" | "xl";
  className?: string;
  children: React.ReactNode;
}) {
  const heights = {
    sm: "h-[300px] sm:h-[360px] lg:h-[420px]",
    md: "h-[380px] sm:h-[460px] lg:h-[520px]",
    lg: "h-[420px] sm:h-[520px] lg:h-[580px]",
    xl: "h-[460px] sm:h-[580px] lg:h-[680px]",
  } as const;

  return (
    <div className={cn("panel-body", height && heights[height], className)}>
      {children}
    </div>
  );
}
