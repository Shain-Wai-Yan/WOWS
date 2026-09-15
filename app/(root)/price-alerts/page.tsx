import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { FeatureHero, FeaturePageShell } from "@/components/marketing/FeaturePage";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Free Stock & Crypto Price Alerts",
  description:
    "Set a price above or below the market and get an email the moment it trades through — checked about every minute in the background, tab open or not.",
  path: "/price-alerts",
});

const CAPABILITIES = [
  "Set an above or below trigger on any stock or crypto symbol",
  "Checked about every minute in the background — no tab needs to stay open",
  "Email delivery the moment the level trades through",
  "Reactivate a triggered alert instantly instead of recreating it",
  "No limit on watchlist size feeding into how many symbols you can alert on",
];

export default function PriceAlertsPage() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Price Alerts", path: "/price-alerts" },
    ]),
  );

  return (
    <FeaturePageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <FeatureHero
        icon={Bell}
        eyebrow="Price Alerts"
        title="Levels that watch themselves"
        subtitle="Set a price above or below the market and the email arrives when it trades through. Checked about every minute in the background — tab open or not, laptop shut or not."
        secondaryHref="/alerts"
        secondaryLabel="Set an alert"
      />

      <article className="legal-prose">
        <h2>The problem with watching a chart yourself</h2>
        <p>
          A price level only matters if you&apos;re there when it hits. Watching a chart to catch
          a breakout or a stop level means either staring at a screen for hours or checking
          constantly out of anxiety that you&apos;ll miss it — and the moment you look away is
          statistically exactly when it moves. An alert that runs in the background removes that
          trade-off entirely: set the level once, close the tab, and find out the second it
          matters.
        </p>

        <h2>How it works</h2>
        <ul>
          {CAPABILITIES.map((item) => (
            <li key={item} className="flex gap-2.5">
              <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <p>
          Alerts are checked on a fixed one-minute cycle against the same live price data the rest
          of WOWS uses — not a push from an exchange feed, so there can be up to a minute of lag
          between a level trading through and the email arriving. That is fine for catching a
          breakout to research or a stop level to review; it is not a substitute for real-time
          order execution. See <Link href="/data-sources">data sources &amp; methodology</Link> for the
          full picture on data freshness.
        </p>

        <h2>Free during the WOWS preview</h2>
        <p>
          Price alerts are part of every account while WOWS is in preview, alongside the watchlist
          they&apos;re set from.
        </p>
      </article>
    </FeaturePageShell>
  );
}
