import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
    title: "Risk Disclaimer",
    description:
        "WOWS is an educational trading simulator. Nothing on the platform is investment advice, all trading uses virtual money, and market data may be delayed.",
    path: "/disclaimer",
});

const LAST_UPDATED = "2 August 2026";

const DisclaimerPage = () => (
    <>
        <h1>Risk Disclaimer</h1>
        <p className="mt-3 inline-flex items-center rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-xs font-medium text-gray-500">
            Last updated {LAST_UPDATED}
        </p>

        <p className="mt-8">
            Please read this page carefully before using WOWS. It describes what the platform is,
            what it is not, and the limits of everything you see on it.
        </p>

        <h2>1. WOWS is an educational simulator</h2>
        <p>
            WOWS is a learning and practice environment. Every trade placed on the platform is
            simulated using a virtual account funded with virtual currency. <strong>No real money
            is ever deposited, invested, transferred or withdrawn.</strong> WOWS is not a broker,
            dealer, exchange, custodian, investment adviser or financial institution, and it is not
            registered or licensed as any of those in any jurisdiction.
        </p>

        <h2>2. Nothing here is financial advice</h2>
        <p>
            No content on WOWS constitutes investment, financial, trading, legal, accounting or tax
            advice, and nothing on the platform is a recommendation, solicitation or offer to buy or
            sell any security or other financial instrument. This includes, without limitation:
        </p>
        <ul>
            <li>output from the AI Analyst;</li>
            <li>news articles, headlines and summaries, including AI-generated digests;</li>
            <li>charts, indicators, screener results and any figures shown alongside them;</li>
            <li>the contents of your watchlist, alerts, or simulated portfolio;</li>
            <li>articles published on the blog.</li>
        </ul>
        <p>
            No fiduciary, advisory or professional relationship is created by your use of WOWS. You
            are solely responsible for your own financial decisions, and you should consult a
            qualified, licensed professional in your own jurisdiction before acting on anything you
            read here.
        </p>

        <h2>3. AI output can be wrong</h2>
        <p>
            The AI Analyst is built on large language models supplied by third parties. Such models
            can produce statements that are inaccurate, outdated, incomplete, internally
            inconsistent, or entirely fabricated — including invented figures, events and sources.
            Output may also reflect biases present in the underlying training data. WOWS does not
            verify AI-generated content before it reaches you.{" "}
            <strong>Treat every AI response as an unverified starting point, never as fact.</strong>
        </p>

        <h2>4. Market data is provided &quot;as is&quot;</h2>
        <p>
            Quotes, historical bars, fundamentals, news and screener results are sourced from
            third-party providers over public and free-tier interfaces. This data may be delayed,
            interrupted, incomplete, adjusted, revised or simply wrong, and it may differ from the
            prices available at a real broker. WOWS does not guarantee the accuracy, completeness,
            timeliness or availability of any data, and is not responsible for provider outages,
            errors or changes.
        </p>

        <h2>5. Simulated results do not predict real results</h2>
        <p>
            The trading engine is an approximation of a real brokerage. It applies a simplified
            commission and slippage model, fills resting orders on a periodic schedule rather than
            tick by tick, and does not model an order book, partial fills, liquidity constraints,
            borrowing costs, dividends, corporate actions, taxes or real bid/ask spreads.
        </p>
        <p>
            As a result, simulated performance is <strong>hypothetical</strong>. Past performance —
            simulated or real — does not indicate future results. A profitable simulated record is
            not evidence that the same approach would have been, or would be, profitable with real
            money. Real trading involves the risk of substantial loss, including loss of your entire
            investment.
        </p>

        <h2>6. Availability and errors</h2>
        <p>
            WOWS is provided on an &quot;as is&quot; and &quot;as available&quot; basis without
            warranties of any kind. The platform may be unavailable, interrupted or subject to
            defects at any time, and features may change or be withdrawn. To the fullest extent
            permitted by law, Shain Studio accepts no liability for any loss or damage arising from
            your use of, or reliance on, the platform or its content.
        </p>

        <h2>7. Questions</h2>
        <p>
            If anything on this page is unclear, please get in touch before relying on the platform.
            See also our{" "}
            <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>.
        </p>
    </>
);

export default DisclaimerPage;
