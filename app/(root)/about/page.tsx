import type { Metadata } from "next";
import Link from "next/link";
import {
  breadcrumbJsonLd,
  buildMetadata,
  jsonLdGraph,
  organizationJsonLd,
  personJsonLd,
  PARENT_SITE_URL,
  PERSON,
} from "@/lib/seo";

/**
 * The entity anchor. Every other page on the site references its Organization
 * and Person nodes by `@id` (see `lib/seo.ts`); this is the one page that
 * defines the Person in full, and it deliberately reuses the exact `@id`
 * already established on shainwaiyan.com/about rather than minting a second,
 * weaker one — the same person described consistently from two domains
 * reinforces one entity in Google's eyes, and a contradictory or duplicate
 * definition would just confuse it.
 */
export const metadata: Metadata = buildMetadata({
  title: "About WOWS",
  description:
    "WOWS is a market terminal built by Shain Wai Yan at Shain Studio — licensed charts, nine-exchange crypto data and Schema market intelligence in one tab.",
  path: "/about",
});

export default function AboutPage() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "About", path: "/about" },
    ]),
    personJsonLd(),
    organizationJsonLd(),
  );

  return (
    <div className="page-shell pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <div className="mx-auto w-full max-w-3xl">
        <article className="legal-prose">
          <h1>About WOWS</h1>

          <p>
            WOWS is a market terminal for stocks and crypto: licensed TradingView charts, live
            prices across global exchanges, Schema market intelligence that already knows your watchlist, price
            alerts that check themselves in the background, and a $100,000 paper account to test a
            call before it costs anything real. The goal is one tab doing what used to take four —
            a charting site, a news feed, a chatbot, and a broker account — and having those four
            things actually know about each other.
          </p>

          <h2>Why it exists</h2>
          <p>
            Most free stock sites ship the same embedded, ad-supported chart widget and call it a
            product. WOWS runs on TradingView&apos;s licensed Advanced Charts library instead — the
            same charting engine professional trading platforms use, with real drawing tools, saved
            layouts, and every indicator, not a stripped-down public embed. Schema is built
            the same way: it answers with your actual positions and the day&apos;s real headlines
            already in context, rather than being a generic chatbot bolted onto a stock page.
          </p>
          <p>
            Everything is checked against how it&apos;s actually used: the dashboard, markets, charts
            and search are open to anyone with no account required, because the point is to be
            useful to someone deciding whether a tool is worth trusting before asking them to sign
            up for it.
          </p>

          <h2>One crypto market, nine venues</h2>
          <p>
            WOWS integrates public market data from Binance, OKX, Bybit, Bitget, Kraken, HTX,
            Crypto.com, Bitvavo and Upbit. The engine normalizes live quotes, trades and order books
            without erasing where a price came from, and keeps unlike quote currencies out of the
            same best-price ranking unless a current conversion rate is available. Market-wide
            breadth and movers use a five-venue server-side subset; the live trading panels can use
            all nine. The full methodology and freshness limits are documented on the{" "}
            <Link href="/data-sources">data sources page</Link>.
          </p>

          <h2>Who builds it</h2>
          <p>
            WOWS is built and maintained by{" "}
            <a href={`${PARENT_SITE_URL}/about`} target="_blank" rel="noopener noreferrer">
              {PERSON.name}
            </a>{" "}
            at Shain Studio. Shain&apos;s background is in digital marketing and brand
            strategy — the connecting thread with WOWS is the same one: taking tools that are
            usually complicated, gated, or badly explained, and making them work the way someone
            who isn&apos;t a professional trader would actually expect them to. Full background,
            credentials and other work are on{" "}
            <a href={`${PARENT_SITE_URL}/about`} target="_blank" rel="noopener noreferrer">
              the Shain Studio site
            </a>
            .
          </p>

          <h2>What WOWS is not</h2>
          <p>
            WOWS is an educational simulator. Every trade on the platform uses virtual money —
            nothing here is a broker, an exchange, or a source of investment advice, and Schema&apos;s
            output is commentary, not a recommendation. The full terms of that are
            on the{" "}
            <Link href="/disclaimer">risk disclaimer</Link>. Where the market data itself comes
            from, how fresh it is, and what it should and shouldn&apos;t be used for is covered on{" "}
            <Link href="/data-sources">data sources &amp; methodology</Link>.
          </p>

          <h2>Get in touch</h2>
          <p>
            For anything about WOWS specifically — a bug, a feature request, a data
            discrepancy — the fastest way to reach the person who can actually act on it is
            through{" "}
            <a href={`${PARENT_SITE_URL}/about`} target="_blank" rel="noopener noreferrer">
              the contact details on shainwaiyan.com
            </a>
            .
          </p>
        </article>
      </div>
    </div>
  );
}
