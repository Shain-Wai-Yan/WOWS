import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import {
  ArrowRight,
  Bell,
  CandlestickChart,
  LineChart,
  Newspaper,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import SchemaMark from "@/components/SchemaMark";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import InflationMap, { InflationMapSkeleton } from "@/components/markets/InflationMap";
import { getGlobalInflation } from "@/lib/markets/inflation";
import {
  MARKET_OVERVIEW_WIDGET_CONFIG,
  HEATMAP_WIDGET_CONFIG,
} from "@/lib/constants";
import { StaggerContainer, MotionSection } from "@/components/MotionWrappers";
import MarketTicker from "@/components/markets/MarketTicker";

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
 *
 * On the copy: this page sells a market terminal, and says the trading is on
 * paper exactly where that is useful information — once in the hero, once on
 * the order-ticket card, once at the close. It used to lead with the simulator
 * in the headline, the stat strip, a step name and the closing CTA, which read
 * as a disclaimer wearing a product's clothes and undersold the charts, the
 * data and the analyst that are the actual reason to be here. The legal
 * position is unchanged and unhedged — `SiteFooter` states it in full on every
 * page, and `/disclaimer` spells it out — so the marketing does not have to
 * carry it four times over.
 */

type Feature = { icon: ComponentType<SVGProps<SVGSVGElement>>; title: string; body: string; href: string };

const FEATURES: Feature[] = [
  {
    icon: CandlestickChart,
    title: "The charts professionals actually use",
    body:
      "The licensed TradingView Advanced Charts engine, running on our own datafeed. Every indicator, every drawing tool, saved layouts — not the free embed widget everyone else ships.",
    href: "/charts",
  },
  {
    icon: SchemaMark,
    title: "Schema AI has read your watchlist",
    body:
      "Ask about any symbol and the answer comes back with your own positions and the day's headlines already in context. Not a generic chatbot bolted onto a stock app.",
    href: "/ai-analyst",
  },
  {
    icon: LineChart,
    title: "A broker's order ticket, minus the broker",
    body:
      "$100,000 to work with, priced off live market data. Market, limit and stop orders, long and short, margin and fractional shares — with commission and slippage modelled, so a good P&L is one you earned.",
    href: "/paper-trading",
  },
  {
    icon: Bell,
    title: "Levels that watch themselves",
    body:
      "Set a price above or below the market and the email arrives when it trades through. Checked about every minute in the background — tab open or not, laptop shut or not.",
    href: "/price-alerts",
  },
  {
    icon: Star,
    title: "One list for everything you follow",
    body:
      "Stocks and crypto, across global exchanges, in a single table — live price, the day's move and the numbers that matter, without switching apps.",
    href: "/watchlist",
  },
  {
    icon: Newspaper,
    title: "News, narrowed to your names",
    body:
      "Per-symbol headlines on the dashboard, plus an optional morning digest covering the tickers you actually follow and nothing else.",
    href: "/dashboard",
  },
];

const STEPS = [
  {
    title: "Look",
    body: "Search any listed symbol, read it on a professional chart, and see the news that is moving it.",
  },
  {
    title: "Ask",
    body: "Put the question to Schema in plain English and get the reasoning, not just a number.",
  },
  {
    title: "Act",
    body: "Place the trade, manage the position, and find out what your call was actually worth.",
  },
];

const STATS = [
  { value: "$100k", label: "Paper buying power" },
  { value: "Live", label: "Global stocks & crypto" },
  { value: "24/7", label: "Alerts, news & AI Analyst" },
];

/**
 * The hero backdrop: one image per theme, plus the scrims that keep the copy
 * readable on top of them.
 *
 * Both images are rendered and one is hidden with `dark:`. That is deliberate
 * rather than lazy — the theme here is a class on `<html>` driven by
 * `next-themes`, not a media query, because a visitor can override their system
 * setting. A `<picture>` with `prefers-color-scheme` would therefore show the
 * wrong image to anyone who had used the theme toggle.
 *
 * Rendering both costs less than it looks: verified in the browser that Chrome
 * skips the `display:none` one entirely, so a visitor fetches only their own
 * theme's art, resized by `next/image` rather than the 3840px original.
 *
 * `eager` but not `priority`, and the distinction matters here. `priority`
 * emits a preload link, and the markup is identical for both themes — so
 * preloading the dark art would push it down the wire to light-mode visitors
 * too, competing with the image they actually need. Eager keeps it off the
 * lazy path without betting on a theme the server cannot see.
 *
 * The scrims are directional rather than a flat overlay. A wash across the
 * whole frame is the easy way to guarantee contrast and it reduces both images
 * to texture; these darken only where the copy actually sits.
 */
const HeroArt = () => (
  <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
    {/* Both anchors are off-centre in both axes, and both are load-bearing.
        Horizontal: the subject sits right of centre in both files, so 72% keeps
        the astronaut in frame as the viewport narrows and the crop tightens.
        Vertical: these are 16:9 images in a box nearer 2.25:1, so about 170px
        of height is cropped at desktop width — and `center` takes half of that
        off the top, which is precisely where the helmet is. 28% leaves the head
        whole with a little room above it and spends the crop on the legs, which
        carry nothing. */}
    <Image
      src="/assets/images/landing-hero-light.webp"
      alt=""
      fill
      className="object-cover object-[72%_28%] dark:hidden"
      sizes="100vw"
      loading="eager"
    />
    <Image
      src="/assets/images/landing-hero-dark.webp"
      alt=""
      fill
      className="hidden object-cover object-[72%_28%] dark:block"
      sizes="100vw"
      loading="eager"
    />

    {/* One directional scrim, not a wash over the whole frame. It is opaque
        only across the column the copy occupies and has cleared entirely by
        about two thirds, so the astronaut and the nebula are seen rather than
        hinted at. A flat overlay would have been easier and would have turned
        both images into texture. */}
    <div className="absolute inset-0 bg-gradient-to-r from-surface-0 from-20% via-surface-0/75 via-45% to-transparent to-72%" />

    {/* Mobile only. Portrait crops the frame down to roughly the astronaut, so
        the copy sits on the busiest part of the picture and needs more behind
        it than the horizontal scrim alone provides. */}
    <div className="absolute inset-0 bg-surface-0/45 sm:hidden" />

    {/* Bottom: hands off to the page background under the ticker rather than
        ending the art on a hard edge. */}
    <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-surface-0 to-transparent" />
  </div>
);

/**
 * The inflation map and the copy introducing it, as one unit.
 *
 * They are together because the heading is a promise the map has to keep. When
 * the two were siblings and `InflationMap` returned null, production shipped
 * "Every price you see sits on top of this — hover any country for its latest
 * inflation estimate" above an empty gap, which is worse than showing nothing:
 * it tells a visitor there is something to hover over and then doesn't give
 * them one.
 *
 * Asking `getGlobalInflation` here as well as inside the map costs nothing —
 * since the figures moved to a committed snapshot it is a module read, not a
 * fetch.
 */
const MacroSection = async () => {
  const snapshot = await getGlobalInflation().catch(() => null);
  if (!snapshot) return null;

  return (
    <>
      <div className="mx-auto mb-7 max-w-2xl text-center">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
          The wider picture
        </p>
        <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Every price you see sits on top of this
        </h2>
        <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
          A 6% return is a gain in one country and a quiet loss in another. Hover any
          country for its latest inflation estimate — the kind of context WOWS puts
          around every symbol you follow.
        </p>
      </div>

      <InflationMap />
    </>
  );
};

const LandingHome = () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="flex w-full flex-col pb-16">

      {/* ── Hero ──
          Full-bleed art with the copy held to the left half.
          Both hero images put their subject on the right and open space on the
          left, so the layout follows the art instead of fighting it: a centred
          headline would sit on the astronaut's chest. */}
      {/* Height is budgeted, not chosen. The live ticker sits directly below
          this section and is the page's proof that any of this is real, so the
          hero has to end early enough that a laptop sees it without scrolling.
          Measured: at 44rem plus py-20 the strip's card ended at 872px, which
          is off-screen on the 830px viewport a 13" MacBook actually has. */}
      <section className="relative isolate flex min-h-[30rem] items-center overflow-hidden sm:min-h-[34rem] lg:min-h-[38rem]">
        <HeroArt />

        <div className="container relative py-10 sm:py-12">
          <div className="max-w-xl lg:max-w-2xl">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-hairline bg-surface-1/70 px-3 py-1 text-xs font-medium text-gray-400 shadow-elev-1 backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
              MVP Beta preview · charts open to all
            </p>

            <h1 className="text-balance text-4xl font-bold leading-[1.05] tracking-tight text-gray-100 sm:text-5xl lg:text-6xl">
              A trading desk that fits in a{" "}
              <span className="bg-gradient-to-br from-yellow-300 to-yellow-600 bg-clip-text text-transparent">
                browser tab
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-gray-300 sm:text-lg">
              Licensed TradingView charts, live global prices, alerts that hold the level
              while you sleep, and Schema AI has already read your watchlist.
              Then place the trade — on a $100,000 account that cannot cost you a thing.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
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
                className="h-11 w-full border border-hairline bg-surface-1/50 px-6 text-sm text-gray-300 backdrop-blur hover:bg-tint-strong hover:text-gray-100 sm:w-auto"
              >
                <Link href="/dashboard">Look around first</Link>
              </Button>
            </div>

            <p className="mt-4 max-w-md text-xs text-gray-400">
              The dashboard, markets, charts and search are open to everyone — no account needed.
            </p>

            {/* Stat strip */}
            <dl className="mt-8 grid max-w-lg grid-cols-3 gap-px overflow-hidden rounded-xl border border-hairline bg-hairline shadow-elev-1">
              {STATS.map((stat) => (
                <div key={stat.label} className="bg-surface-1/85 px-3 py-4 backdrop-blur">
                  <dt className="sr-only">{stat.label}</dt>
                  <dd>
                    <span className="block text-lg font-bold tracking-tight text-gray-100 sm:text-xl">
                      {stat.value}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-tight text-gray-400">
                      {stat.label}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Live ticker — proof the product is real, not a mockup, and the reason
          the hero above is kept short enough to leave room for it. A strip of
          moving prices does nothing for anyone who has to scroll to learn it is
          there. */}
      <section className="container pb-10 sm:pb-14">
        <MarketTicker />
      </section>

      <StaggerContainer className="container flex flex-col gap-12 sm:gap-16">

        {/* ── Live product preview ── */}
        <MotionSection className="w-full">
          <div className="mx-auto mb-7 max-w-2xl text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
              Not a screenshot
            </p>
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Keep reading and the prices move
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              The two panels below are pulling real quotes while you sit on this page.
              They are the same components the dashboard runs. Nothing here is a mockup.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
            <Panel className="neu-card md:col-span-1 p-2 sm:p-3 rounded-2xl sm:rounded-3xl overflow-hidden">
              <PanelHeader title="Market Overview" subtitle="Commodities & sectors" />
              <PanelBody height="lg" className="pt-1.5 sm:pt-2">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl={`${scriptUrl}market-overview.js`}
                    config={MARKET_OVERVIEW_WIDGET_CONFIG}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                  />
                </div>
              </PanelBody>
            </Panel>

            <Panel className="neu-card md:col-span-2 p-2 sm:p-3 rounded-2xl sm:rounded-3xl overflow-hidden">
              <PanelHeader title="Stock Heatmap" subtitle="S&P 500 by sector & market cap" />
              <PanelBody height="lg" className="pt-1.5 sm:pt-2">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl={`${scriptUrl}stock-heatmap.js`}
                    config={HEATMAP_WIDGET_CONFIG}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                  />
                </div>
              </PanelBody>
            </Panel>
          </div>
        </MotionSection>

        {/* ── Features ── */}
        <MotionSection className="w-full">
          <div className="mx-auto mb-8 max-w-2xl text-center sm:mb-10">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-ink">
              One tab, not five
            </p>
            <h2 className="text-balance text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
              Everything you had four tabs open for
            </h2>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              A charting site, a news feed, a chatbot and a broker account. WOWS is all
              four — and unlike four tabs, they know about each other.
            </p>
          </div>

          {/* Each card links to that feature's own page — before this they
              were static, so the homepage (the highest-authority page on the
              site) passed no internal link equity to /charts, /ai-analyst,
              /paper-trading, /price-alerts or /watchlist at all. */}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {FEATURES.map(({ icon: Icon, title, body, href }) => (
              <li key={title}>
                <Link
                  href={href}
                  className="group relative block h-full overflow-hidden rounded-xl border border-hairline bg-surface-1 p-5 shadow-elev-1 transition-colors hover:border-hairline-strong sm:rounded-2xl sm:p-6"
                >
                  <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-hairline bg-surface-2 text-accent-ink transition-colors group-hover:bg-tint-strong">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mb-2 text-base font-semibold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-gray-400">{body}</p>
                </Link>
              </li>
            ))}
          </ul>
        </MotionSection>

        {/* ── Macro context ──
            Sits after the feature list rather than before it: the features
            claim the product gives you context, and this is that claim made
            good on the same screen. */}
        <MotionSection className="w-full">
          <Suspense fallback={<InflationMapSkeleton />}>
            <MacroSection />
          </Suspense>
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
                  Read it, question it, then act on it
                </h2>
                <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
                  Reading about markets and trading in them are usually separate worlds,
                  and the second one is where the lesson lands. Here they are one screen.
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
              The market is already moving
            </h2>
            <p className="mx-auto mt-3 max-w-md text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
              Charts, markets and search are open to everyone — walk in and look. An
              account adds the watchlist, the alerts, Schema AI and the $100,000 to
              put your ideas through.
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
