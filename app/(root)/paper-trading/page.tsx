import type { Metadata } from "next";
import Link from "next/link";
import { Check, LineChart } from "lucide-react";
import { FeatureHero, FeaturePageShell } from "@/components/marketing/FeaturePage";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Free Paper Trading Simulator",
  description:
    "Practice trading stocks and crypto with a virtual $100,000 account, priced off live market data. Commission and slippage modelled, risk-free.",
  path: "/paper-trading",
});

const CAPABILITIES = [
  "$100,000 in virtual buying power, priced off the same live data the rest of the site uses",
  "Market, limit and stop orders — long and short, margin and fractional shares",
  "Commission and slippage modelled, so a good result reflects a good call, not an idealised fill",
  "Full order history and a running P&L you can export",
  "A public leaderboard, if you want to compare a strategy against other accounts",
];

export default function PaperTradingPage() {
  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Paper Trading", path: "/paper-trading" },
    ]),
  );

  return (
    <FeaturePageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <FeatureHero
        icon={LineChart}
        eyebrow="Paper Trading"
        title="A broker's order ticket, minus the broker"
        subtitle="$100,000 to work with, priced off live market data. Market, limit and stop orders, long and short, margin and fractional shares — with commission and slippage modelled, so a good P&L is one you earned."
        secondaryHref="/trade"
        secondaryLabel="Open the simulator"
      />

      <article className="legal-prose">
        <h2>Why simulate instead of just backtest</h2>
        <p>
          A backtest tells you what would have happened. Paper trading tells you what
          <em> you</em> would have done — with real prices moving in real time, the actual
          hesitation before pulling a trigger, and the actual discipline (or lack of it) to hold a
          losing position or take a win early. That is a different, harder skill than reading a
          historical chart, and it is the one that matters once real money is involved.
        </p>

        <h2>What makes it realistic</h2>
        <ul>
          {CAPABILITIES.map((item) => (
            <li key={item} className="flex gap-2.5">
              <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <p>
          Most free paper-trading tools fill every order instantly at the exact price on screen,
          which trains habits that fall apart the moment real slippage shows up. WOWS models
          commission and slippage on every fill, so the numbers on your simulated statement behave
          the way a real brokerage&apos;s would.
        </p>

        <h2>Still entirely simulated</h2>
        <p>
          No real money is ever deposited, invested, transferred or withdrawn on WOWS. The account
          is virtual currency from the moment it is created, and nothing on the platform is a
          recommendation to trade with real funds. Full terms are on the{" "}
          <Link href="/disclaimer">risk disclaimer</Link>.
        </p>

        <h2>Free during the WOWS preview</h2>
        <p>
          Paper trading is part of every account while WOWS is in preview — sign up
          and the $100,000 account is there from the first login.
        </p>
      </article>
    </FeaturePageShell>
  );
}
