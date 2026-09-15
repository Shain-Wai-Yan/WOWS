import Link from "next/link";
import { Check, Star } from "lucide-react";
import { FeatureHero, FeaturePageShell } from "@/components/marketing/FeaturePage";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";
import type { Metadata } from "next";

/** Signed-out branch of `/watchlist` — see the note in `page.tsx`. */

export const watchlistMetadata: Metadata = buildMetadata({
  title: "Stock & Crypto Watchlist",
  description:
    "Track stocks and crypto across global exchanges in one table — live price, the day's move, and market cap, without switching apps.",
  path: "/watchlist",
});

const CAPABILITIES = [
  "Stocks and crypto together, across global exchanges, in one table",
  "Live price and the day's percentage move, updated without a page refresh",
  "One click from any symbol page — no separate search step to add something you're already looking at",
  "Feeds the dashboard's per-symbol news and Schema's context automatically",
  "Free during the WOWS preview, no limit on how many symbols you track",
];

export default function WatchlistMarketing() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Watchlist", path: "/watchlist" },
    ]),
  );

  return (
    <FeaturePageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <FeatureHero
        icon={Star}
        eyebrow="Watchlist"
        title="One list for everything you follow"
        subtitle="Stocks and crypto, across global exchanges, in a single table — live price, the day's move and the numbers that matter, without switching apps."
        secondaryHref="/markets/gainers"
        secondaryLabel="See today's movers first"
      />

      <article className="legal-prose">
        <h2>Why one list instead of five bookmarks</h2>
        <p>
          Most people end up tracking stocks the same scattered way: a few tabs pinned in a
          browser, a crypto app for the coins, maybe a spreadsheet for the rest. Every one of
          those is a place price data can go stale silently. WOWS&apos;s watchlist puts stocks and
          crypto in the same table, refreshed the same way, so checking &quot;how&apos;s
          everything doing&quot; is one page instead of four.
        </p>

        <h2>What it does</h2>
        <ul>
          {CAPABILITIES.map((item) => (
            <li key={item} className="flex gap-2.5">
              <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <h2>It&apos;s the backbone of the rest of the app</h2>
        <p>
          Your watchlist isn&apos;t an isolated feature — it&apos;s what the{" "}
          <Link href="/ai-analyst">Schema</Link> reads for context, what the dashboard&apos;s news
          panel filters by, and where{" "}
          <Link href="/price-alerts">price alerts</Link> point back to. Add a symbol once and it feeds
          everything else.
        </p>
      </article>
    </FeaturePageShell>
  );
}
