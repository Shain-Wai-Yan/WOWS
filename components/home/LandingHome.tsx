import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  Bell,
  BrainCircuit,
  CandlestickChart,
  LineChart,
  Newspaper,
  ShieldCheck,
  Star,
  type LucideIcon,
} from "lucide-react";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import InflationMap, { InflationMapSkeleton } from "@/components/markets/InflationMap";
import {
  STATIC_TICKER_CONFIG,
  MARKET_OVERVIEW_WIDGET_CONFIG,
  HEATMAP_WIDGET_CONFIG,
} from "@/lib/constants";
import { StaggerContainer, MotionSection } from "@/components/MotionWrappers";

/**
 * The signed-out home view.
 *
 * `/` used to serve the dashboard to everyone, so nothing on the site actually
 * explained what WOWS is — and `/` is both the canonical URL and the one a
 * crawler indexes.
 *
 * The live widgets are deliberate and load-bearing: the fastest way to argue a
 * finance product is real is to show it working in the first screenful, rather
 * than describing it above a screenshot.
 */

type Feature = { icon: LucideIcon; title: string; body: string };

const FEATURES: Feature[] = [
  {
    icon: LineChart,
    title: "Paper trading that behaves like a broker",
    body:
      "A $100,000 virtual account priced off live market data. Market, limit and stop orders, long and short, margin, fractional shares — with commission and slippage simulated so the P&L means something.",
  },
  {
    icon: BrainCircuit,
    title: "An AI analyst that knows your positions",
    body:
      "Ask about a symbol and the answer arrives with your own watchlist and the day's headlines already in context — not a generic chatbot bolted onto a stock app.",
  },
  {
    icon: CandlestickChart,
    title: "Professional charting, self-hosted",
    body:
      "The licensed TradingView Advanced Charts engine running on our own datafeed. The full indicator and drawing toolset, not the free embed widget.",
  },
  {
    icon: Star,
    title: "Watchlists that stay with you",
    body:
      "Track stocks and crypto across global exchanges, with live prices, daily change and market cap in one table.",
  },
  {
    icon: Bell,
    title: "Price alerts",
    body:
      "Set a level above or below the market and get an email when it trades through. Checked every minute in the background, whether or not you have the tab open.",
  },
  {
    icon: Newspaper,
    title: "News that follows your symbols",
    body:
      "Per-symbol market news on the dashboard, plus an optional daily digest summarising what moved the names you actually hold.",
  },
];

const STEPS = [
  {
    title: "Look",
    body: "Search any listed symbol, read the chart on a professional engine, and see the news around it.",
  },
  {
    title: "Ask",
    body: "Put the question to the AI Analyst in plain language and get the reasoning, not just a number.",
  },
  {
    title: "Practise",
    body: "Place the trade with virtual money, manage the position, and watch what your decision actually did.",
  },
];

const STATS = [
  { value: "$100k", label: "Virtual starting capital" },
  { value: "Live", label: "Market data & quotes" },
  { value: "0", label: "Real money at risk" },
];

const LandingHome = () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="flex w-full flex-col pb-16">

      {/* ── Hero ──
          `grid-texture` is masked to fade out downward, so it reads as depth
          behind the headline rather than a grid pasted over the whole page. */}
      <section className="relative isolate overflow-hidden">
        <div className="grid-texture pointer-events-none absolute inset-0 -z-10" aria-hidden />
        {/* Warm bloom behind the headline, tied to the brand gold. */}
        <div
          className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[26rem] w-[46rem] max-w-none -translate-x-1/2 rounded-full bg-yellow-500/10 blur-3xl"
          aria-hidden
        />

        <div className="container pb-12 pt-14 sm:pt-20 lg:pt-28">
          <div className="mx-auto max-w-3xl text-center">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-hairline bg-surface-1/80 px-3 py-1 text-xs font-medium text-gray-400 shadow-elev-1 backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
              Invite-only preview · no real money, ever
            </p>

            <h1 className="text-balance text-4xl font-bold leading-[1.05] tracking-tight text-gray-100 sm:text-5xl lg:text-6xl">
              Learn the market without{" "}
              <span className="bg-gradient-to-br from-yellow-300 to-yellow-600 bg-clip-text text-transparent">
                losing money
              </span>{" "}
              to it
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-gray-400 sm:text-lg">
              WOWS is a market terminal and a trading simulator in one. Professional charts,
              live data and an AI analyst that reads your watchlist — plus a virtual
              account to practise on, so your first mistakes cost nothing.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                asChild
                className="group h-11 w-full bg-yellow-500 px-6 text-sm font-bold text-ink shadow-elev-1 transition-colors hover:bg-yellow-400 sm:w-auto"
              >
                <Link href="/sign-up">
                  Create your account
                  <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="h-11 w-full border border-hairline px-6 text-sm text-gray-400 hover:bg-tint-strong hover:text-gray-100 sm:w-auto"
              >
                <Link href="/dashboard">Open the dashboard</Link>
              </Button>
            </div>

            <p className="mt-4 text-xs text-gray-500">
              Sign-up needs an invitation code while we&apos;re in preview. The dashboard,
              markets, charts and search pages are open to everyone — no account needed.
            </p>

            {/* Stat strip */}
            <dl className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-px overflow-hidden rounded-xl border border-hairline bg-hairline shadow-elev-1">
              {STATS.map((stat) => (
                <div key={stat.label} className="bg-surface-1 px-3 py-4">
                  <dt className="sr-only">{stat.label}</dt>
                  <dd>
                    <span className="block text-lg font-bold tracking-tight text-gray-100 sm:text-xl">
                      {stat.value}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-tight text-gray-500">
                      {stat.label}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Live ticker — proof the product is real, not a mockup. */}
      <section className="container pb-12 sm:pb-16">
        <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
          <TradingViewWidget
            scriptUrl={`${scriptUrl}tickers.js`}
            config={STATIC_TICKER_CONFIG}
            height={76}
          />
        </div>
      </section>

      <StaggerContainer className="container flex flex-col gap-12 sm:gap-16">

        {/* ── Live product preview ── */}
        <MotionSection className="w-full">
          <div className="mx-auto mb-7 max-w-2xl text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
              Not a screenshot
            </p>
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              This is the actual product, running
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              Both panels below are live market data on this page right now — the same
              components signed-in users get on their dashboard.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
            <Panel className="widget-frame md:col-span-1">
              <PanelHeader title="Market Overview" subtitle="Commodities & sectors" />
              <PanelBody height="lg">
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}market-overview.js`}
                  config={MARKET_OVERVIEW_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                />
              </PanelBody>
            </Panel>

            <Panel className="widget-frame md:col-span-2">
              <PanelHeader title="Stock Heatmap" subtitle="S&P 500 by sector & market cap" />
              <PanelBody height="lg">
                <TradingViewWidget
                  scriptUrl={`${scriptUrl}stock-heatmap.js`}
                  config={HEATMAP_WIDGET_CONFIG}
                  className="h-full w-full"
                  hideAttribution
                />
              </PanelBody>
            </Panel>
          </div>
        </MotionSection>

        {/* ── Macro context ──
            Sits between the live panels and the feature list because it changes
            what the feature list means: the tools below exist to answer "what
            is actually happening", and this is the widest possible example of
            the question. Streamed in its own Suspense boundary so a slow IMF
            response can never hold up the hero. */}
        <MotionSection className="w-full">
          <div className="mx-auto mb-7 max-w-2xl text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
              The wider picture
            </p>
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Every price you see sits on top of this
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              A 6% return is a gain in one country and a loss in another. Hover any
              country for its latest inflation estimate — the same context WOWS brings to
              the symbols you follow.
            </p>
          </div>

          <Suspense fallback={<InflationMapSkeleton />}>
            <InflationMap />
          </Suspense>
        </MotionSection>

        {/* ── Features ── */}
        <MotionSection className="w-full">
          <div className="mx-auto mb-8 max-w-2xl text-center sm:mb-10">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
              Everything in one place
            </p>
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Four tools, one product
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              Most people need a charting site, a news feed, a chatbot and a broker demo
              account. This is all four, and they know about each other.
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li
                key={title}
                className="group relative overflow-hidden rounded-xl border border-hairline bg-surface-1 p-5 shadow-elev-1 transition-colors hover:border-hairline-strong sm:rounded-2xl sm:p-6"
              >
                <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-hairline bg-surface-2 text-accent-ink transition-colors group-hover:bg-tint-strong">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mb-2 text-base font-semibold tracking-tight text-gray-100">
                  {title}
                </h3>
                <p className="text-sm leading-relaxed text-gray-400">{body}</p>
              </li>
            ))}
          </ul>
        </MotionSection>

        {/* ── How it works ── */}
        <MotionSection className="w-full">
          <div className="relative overflow-hidden rounded-xl border border-hairline bg-surface-1 p-6 shadow-elev-1 sm:rounded-2xl sm:p-10">
            <div className="grid-texture pointer-events-none absolute inset-0 opacity-60" aria-hidden />

            <div className="relative">
              <div className="mx-auto mb-9 max-w-2xl text-center">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
                  The loop
                </p>
                <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
                  Read it, question it, then try it
                </h2>
                <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
                  Reading about markets and trading in them are usually separate worlds.
                  Here they are the same screen.
                </p>
              </div>

              <ol className="grid grid-cols-1 gap-6 sm:grid-cols-3 sm:gap-5">
                {STEPS.map(({ title, body }, i) => (
                  <li
                    key={title}
                    className="relative rounded-xl border border-hairline bg-surface-2 p-5"
                  >
                    <span className="mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-yellow-500 text-sm font-bold text-ink">
                      {i + 1}
                    </span>
                    <h3 className="mb-1.5 text-base font-semibold tracking-tight text-gray-100">
                      {title}
                    </h3>
                    <p className="text-sm leading-relaxed text-gray-400">{body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </MotionSection>

        {/* ── Closing CTA ── */}
        <MotionSection className="w-full">
          <div className="relative isolate overflow-hidden rounded-xl border border-hairline bg-surface-1 px-6 py-12 text-center shadow-elev-1 sm:rounded-2xl sm:py-16">
            <div
              className="pointer-events-none absolute left-1/2 top-0 -z-10 h-64 w-[36rem] max-w-none -translate-x-1/2 rounded-full bg-yellow-500/10 blur-3xl"
              aria-hidden
            />
            <h2 className="mx-auto max-w-xl text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Start with virtual money
            </h2>
            <p className="mx-auto mt-3 max-w-md text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              Every trade on WOWS is simulated. Nothing you do here can cost you a cent —
              which is the entire point.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                asChild
                className="group h-11 w-full bg-yellow-500 px-6 text-sm font-bold text-ink shadow-elev-1 hover:bg-yellow-400 sm:w-auto"
              >
                <Link href="/sign-up">
                  Create your account
                  <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="h-11 w-full border border-hairline px-6 text-sm text-gray-400 hover:bg-tint-strong hover:text-gray-100 sm:w-auto"
              >
                <Link href="/sign-in">I already have one</Link>
              </Button>
            </div>
          </div>
        </MotionSection>
      </StaggerContainer>
    </div>
  );
};

export default LandingHome;
