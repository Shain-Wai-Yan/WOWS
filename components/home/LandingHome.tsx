import Link from "next/link";
import {
  Bell,
  BrainCircuit,
  CandlestickChart,
  LineChart,
  Newspaper,
  Star,
  type LucideIcon,
} from "lucide-react";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Button } from "@/components/ui/button";
import { STATIC_TICKER_CONFIG } from "@/lib/constants";
import { StaggerContainer, MotionSection } from "@/components/MotionWrappers";

/**
 * The signed-out home view.
 *
 * `/` used to serve the dashboard to everyone, so nothing on the site actually
 * explained what WOWS is — and `/` is both the canonical URL and the one a
 * crawler indexes. The live ticker below the hero is deliberate: it shows the
 * product is real in the first screenful rather than describing it.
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

const LandingHome = () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="flex w-full flex-col pb-16">

      {/* ── Hero ── */}
      <section className="container pt-12 pb-10 sm:pt-16 lg:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-4 inline-flex items-center rounded-full border border-hairline bg-surface-2 px-3 py-1 text-xs font-medium text-gray-400">
            Invite-only preview
          </p>
          <h1 className="text-balance text-4xl font-bold tracking-tight text-gray-100 sm:text-5xl lg:text-6xl">
            Learn the market without losing money to it
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-gray-400 sm:text-lg">
            WOWS is a market terminal and a trading simulator in one. Professional charts,
            live data and an AI analyst that reads your watchlist — plus a virtual
            account to practise on, so your first mistakes cost nothing.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild className="h-11 w-full bg-yellow-500 px-6 text-sm font-bold text-ink hover:bg-yellow-400 sm:w-auto">
              <Link href="/sign-up">Create your account</Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              className="h-11 w-full px-6 text-sm text-gray-400 hover:bg-tint-strong hover:text-gray-100 sm:w-auto"
            >
              <Link href="/markets">Explore the markets first</Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-gray-500">
            Sign-up needs an invitation code while we&apos;re in preview. The markets,
            charts and search pages are open to everyone.
          </p>
        </div>
      </section>

      {/* Live ticker — the proof that this is a working product and not a mockup. */}
      <section className="container pb-14 sm:pb-20">
        <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
          <TradingViewWidget
            scriptUrl={`${scriptUrl}tickers.js`}
            config={STATIC_TICKER_CONFIG}
            height={76}
          />
        </div>
      </section>

      {/* ── Features ── */}
      <StaggerContainer className="container flex flex-col gap-10 sm:gap-14">
        <MotionSection className="w-full">
          <div className="mx-auto mb-8 max-w-2xl text-center sm:mb-10">
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Everything in one place
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              Most people need a charting site, a news feed, a chatbot and a broker demo
              account. This is all four, and they know about each other.
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li
                key={title}
                className="rounded-xl border border-hairline bg-surface-1 p-5 shadow-elev-1 sm:rounded-2xl sm:p-6"
              >
                <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-3 text-accent-ink">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mb-2 text-base font-semibold text-gray-100">{title}</h3>
                <p className="text-sm leading-relaxed text-gray-400">{body}</p>
              </li>
            ))}
          </ul>
        </MotionSection>

        {/* ── How it works ── */}
        <MotionSection className="w-full">
          <div className="rounded-xl border border-hairline bg-surface-1 p-6 shadow-elev-1 sm:rounded-2xl sm:p-10">
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
                One loop, repeated
              </h2>
              <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
                Reading about markets and trading in them are usually separate worlds.
                Here they are the same screen.
              </p>
            </div>

            <ol className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {STEPS.map(({ title, body }, i) => (
                <li key={title}>
                  <span className="mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-yellow-500 text-sm font-bold text-ink">
                    {i + 1}
                  </span>
                  <h3 className="mb-1.5 text-base font-semibold text-gray-100">{title}</h3>
                  <p className="text-sm leading-relaxed text-gray-400">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </MotionSection>

        {/* ── Closing CTA ── */}
        <MotionSection className="w-full">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Start with virtual money
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              Every trade on WOWS is simulated. Nothing you do here can cost you a cent —
              which is the entire point.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild className="h-11 w-full bg-yellow-500 px-6 text-sm font-bold text-ink hover:bg-yellow-400 sm:w-auto">
                <Link href="/sign-up">Create your account</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="h-11 w-full px-6 text-sm text-gray-400 hover:bg-tint-strong hover:text-gray-100 sm:w-auto"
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
