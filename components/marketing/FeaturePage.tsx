import Link from "next/link";
import type { ComponentType, SVGProps } from "react";

type FeatureIcon = ComponentType<SVGProps<SVGSVGElement>>;

/**
 * Shared shell for the five feature-marketing pages
 * (`/paper-trading`, `/price-alerts`, `/charts`, `/watchlist`, and the
 * signed-out branch of `/ai-analyst`). Real, repeated structure across five
 * pages — hero, CTA pair, prose body — so each route file supplies only its
 * own copy rather than five copies of the same layout.
 */

export function FeatureHero({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  primaryHref = "/sign-up",
  primaryLabel = "Create your account",
  secondaryHref,
  secondaryLabel,
}: {
  icon: FeatureIcon;
  eyebrow: string;
  title: string;
  subtitle: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref: string;
  secondaryLabel: string;
}) {
  return (
    <header className="mb-10">
      <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-hairline bg-surface-2">
        <Icon className="h-5 w-5 text-accent-ink" aria-hidden />
      </div>
      <p className="mb-2 text-xs font-semibold tracking-wider text-accent-ink uppercase">
        {eyebrow}
      </p>
      <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-gray-100 sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-gray-400">{subtitle}</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href={primaryHref}
          className="inline-flex h-11 items-center rounded-lg bg-gradient-to-b from-yellow-400 to-yellow-500 px-5 text-sm font-bold text-ink shadow-lg transition-colors hover:from-yellow-500 hover:to-yellow-400"
        >
          {primaryLabel}
        </Link>
        <Link
          href={secondaryHref}
          className="inline-flex h-11 items-center rounded-lg border border-hairline bg-surface-1 px-5 text-sm font-semibold text-gray-100 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
        >
          {secondaryLabel}
        </Link>
      </div>
    </header>
  );
}

export function FeaturePageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-shell pb-16">
      <div className="mx-auto w-full max-w-3xl">{children}</div>
    </div>
  );
}
