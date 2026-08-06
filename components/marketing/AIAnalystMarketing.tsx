import Link from "next/link";
import { BrainCircuit, Check } from "lucide-react";
import { FeatureHero, FeaturePageShell } from "@/components/marketing/FeaturePage";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";
import type { Metadata } from "next";

/**
 * What a signed-out visitor sees at `/ai-analyst` — see the branch in
 * `page.tsx`. Same pattern `/` already uses for `DashboardScreen` vs
 * `LandingHome`: one URL, the session decides which is rendered, so there is
 * one canonical place for "the AI analyst" rather than a tool at one URL and
 * a pitch for it at another.
 */

export const aiAnalystMetadata: Metadata = buildMetadata({
  title: "AI Market Analyst",
  description:
    "Ask about any stock in plain English and get an answer built from your watchlist and today's real headlines — not a generic chatbot bolted onto a stock app.",
  path: "/ai-analyst",
});

const CAPABILITIES = [
  "Reads your watchlist automatically, so \"how's my portfolio doing\" is a question it can actually answer",
  "Pulls the day's real headlines for a symbol before it answers, instead of guessing from stale training data",
  "Shows its sources — you can check the news it read, not just trust the summary",
  "Keeps conversation history, so a follow-up question doesn't require re-explaining context",
  "Runs on your choice of model, swappable per conversation",
];

export default function AIAnalystMarketing() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "AI Market Analyst", path: "/ai-analyst" },
    ]),
  );

  return (
    <FeaturePageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />

      <FeatureHero
        icon={BrainCircuit}
        eyebrow="AI Market Analyst"
        title="An analyst that has already read your watchlist"
        subtitle="Ask about any symbol in plain English. The answer comes back with your own positions and the day's real headlines already in context — not a generic chatbot with a stock ticker bolted on."
        secondaryHref="/dashboard"
        secondaryLabel="See the dashboard first"
      />

      <article className="legal-prose">
        <h2>Why this is different from asking a general chatbot</h2>
        <p>
          Paste a ticker into a general-purpose AI chatbot and you get an answer built from
          whatever the model happened to learn during training — which for a fast-moving stock is
          often months out of date, and never knows what you actually hold. The WOWS AI Analyst is
          built the other way around: every question is answered with your real watchlist and the
          current day&apos;s actual headlines already loaded into context, so &quot;should I be
          worried about this&quot; is a question it can genuinely engage with instead of hedge
          around.
        </p>

        <h2>What it can do</h2>
        <ul>
          {CAPABILITIES.map((item) => (
            <li key={item} className="flex gap-2.5">
              <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <h2>What it is not</h2>
        <p>
          It is not investment advice, and it will not tell you what to buy. Large language models
          — this one included — can state something plausible-sounding and wrong with total
          confidence, misattribute a headline, or miss context you have and it doesn&apos;t. Treat
          every answer as a starting point for your own research, the same way you&apos;d treat a
          knowledgeable friend&apos;s opinion rather than a signal to act on. The full picture on
          what the analyst can and can&apos;t be trusted for is on{" "}
          <Link href="/data-sources">data sources &amp; methodology</Link>.
        </p>

        <h2>Free while WOWS is in preview</h2>
        <p>
          The AI Analyst is part of every account during the preview period — no separate
          subscription, no usage cap that quietly throttles the feature that makes WOWS worth
          using. Sign up with an invitation code to start using it against your own watchlist.
        </p>
      </article>
    </FeaturePageShell>
  );
}
