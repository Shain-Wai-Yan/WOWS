import type { Metadata } from "next";
import Link from "next/link";
import { CandlestickChart, Check } from "lucide-react";
import { FeatureHero, FeaturePageShell } from "@/components/marketing/FeaturePage";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Free Advanced Stock Charts",
  description:
    "Licensed TradingView Advanced Charts, not the free embed widget — every indicator, every drawing tool, saved layouts, on any stock or crypto symbol.",
  path: "/charts",
});

const CAPABILITIES = [
  "The licensed TradingView Advanced Charts engine — the same one professional platforms run",
  "Every built-in indicator and drawing tool, not a stripped-down public embed",
  "Saved layouts that persist across sessions",
  "Candlestick and baseline views on the same symbol, side by side",
  "No account required to use it — open any symbol page and the chart is already there",
];

export default function ChartsPage() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Charts", path: "/charts" },
    ]),
  );

  return (
    <FeaturePageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <FeatureHero
        icon={CandlestickChart}
        eyebrow="Charts"
        title="The charts professionals actually use"
        subtitle="The licensed TradingView Advanced Charts engine, running on our own datafeed. Every indicator, every drawing tool, saved layouts — not the free embed widget everyone else ships."
        secondaryHref="/dashboard"
        secondaryLabel="Open a chart"
        primaryHref="/stocks"
        primaryLabel="Browse symbols"
      />

      <article className="legal-prose">
        <h2>The gap between a free embed and a real charting library</h2>
        <p>
          Most free stock sites embed TradingView&apos;s public widget — a light-weight,
          view-only chart with a fixed set of tools and no saved state. It is fine for a quick
          look and genuinely limited for anything more. WOWS licenses TradingView&apos;s Advanced
          Charts library instead: the same charting engine that professional trading platforms
          build on, running on WOWS&apos;s own datafeed rather than a shared public one.
        </p>

        <h2>What that gets you</h2>
        <ul>
          {CAPABILITIES.map((item) => (
            <li key={item} className="flex gap-2.5">
              <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <h2>No account needed</h2>
        <p>
          Charts, along with the rest of the dashboard, markets and search, are open to anyone —
          open any <Link href="/stocks">symbol page</Link> and the full charting engine is already
          there, with technical analysis, company financials and a live quote alongside it. An
          account only gets involved once you want to save a layout across sessions, track a
          watchlist, or place a simulated trade.
        </p>
      </article>
    </FeaturePageShell>
  );
}
