import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, buildMetadata, DATA_PROVIDERS, jsonLdGraph } from "@/lib/seo";

/**
 * The YMYL trust page. Finance is Google's most scrutinised category for
 * E-E-A-T, and "who is responsible for this data and how fresh is it" is
 * exactly the question a page like this is supposed to answer plainly — not
 * as a disclaimer written to protect against liability, but as an honest
 * account of what the numbers on this site actually are and are not.
 */
export const metadata: Metadata = buildMetadata({
  title: "Data Sources & Methodology",
  description:
    "Where WOWS's prices, charts and company data come from, how often they refresh, and what they should not be used for.",
  path: "/data-sources",
});

export default function DataSourcesPage() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Data sources & methodology", path: "/data-sources" },
    ]),
  );

  return (
    <div className="page-shell pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <div className="mx-auto w-full max-w-3xl">
        <article className="legal-prose">
          <h1>Data sources &amp; methodology</h1>

          <p>
            Every number on WOWS comes from a third-party provider — WOWS does not operate an
            exchange, a data feed, or a pricing desk. This page lists exactly where each part of
            the site gets its data, how current it is, and the specific things it should not be
            used for.
          </p>

          <h2>Providers</h2>
          <ul>
            {DATA_PROVIDERS.map((provider) => (
              <li key={provider.name}>
                <strong>{provider.name}</strong> — {provider.role}.{" "}
                <a href={provider.url} target="_blank" rel="noopener noreferrer">
                  {provider.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </a>
              </li>
            ))}
          </ul>

          <h2>How current the data is</h2>
          <p>
            Quotes shown on the dashboard, markets and symbol pages are cached for up to one
            minute; the market-movers screener refreshes on a two-minute cycle. TradingView&apos;s
            embedded charts and widgets pull their own data directly from TradingView&apos;s feed
            on the schedule TradingView sets, independent of the rest of the page. None of this is
            tick-level, exchange-direct data — for the free-tier feeds WOWS runs on, a real-time
            stream carries a small fraction of total consolidated market volume, and every quote
            can lag the actual market by anywhere from a few seconds to a minute or more,
            especially for thinly traded symbols. Nothing on WOWS should be used to time an
            execution in a real, non-simulated account.
          </p>

          <h2>Company profiles &amp; fundamentals</h2>
          <p>
            Company descriptions, sector classification, market capitalisation, P/E, EPS and
            dividend yield come from Finnhub&apos;s company-profile and metrics endpoints. These
            are updated on Finnhub&apos;s own schedule, not WOWS&apos;s, and can be stale for
            recently listed, delisted, or thinly covered symbols — a gap this site does not
            silently paper over. Where a figure is missing, the page shows nothing for it rather
            than a fabricated or interpolated value.
          </p>

          <h2>Schema</h2>
          <p>
            Schema is a large language model with your watchlist and recent headlines
            added as context. It can misread a number, misattribute a headline, or state something
            plausible-sounding and wrong with total confidence — that is a known property of the
            underlying technology, not a bug specific to this implementation. Treat its output as a
            starting point for your own research, never as a source of fact on its own.
          </p>

          <h2>What none of this is</h2>
          <p>
            Nothing on WOWS is investment, financial, legal or tax advice, and nothing here is a
            recommendation to buy, sell, or hold anything. The full terms of that are on the{" "}
            <Link href="/disclaimer">risk disclaimer</Link>. Every trade placed through WOWS uses a
            simulated account funded with virtual currency — see{" "}
            <Link href="/paper-trading">how paper trading works</Link> for what that does and does
            not mean.
          </p>
        </article>
      </div>
    </div>
  );
}
