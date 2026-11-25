import { SearchTrigger } from "@/components/MarketSearch";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CandlestickChart,
  Globe2,
  LineChart,
  Newspaper,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { ComponentType, ReactNode, SVGProps } from "react";
import SchemaMark from "@/components/SchemaMark";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import InflationMap, { InflationMapSkeleton } from "@/components/markets/InflationMap";
import { getGlobalInflation } from "@/lib/markets/inflation";
import {
  MARKET_OVERVIEW_WIDGET_CONFIG,
} from "@/lib/constants";
import StockHeatmap from "@/components/markets/StockHeatmap";
import {
  HeroArtParallax,
  HeroContentParallax,
  ParallaxImage,
  Reveal,
  RevealGroup,
  RevealItem,
  SpotlightCard,
} from "@/components/home/LandingMotion";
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
 *
 * On the art direction: the page is built as a sequence of cinematic "frames"
 * from the same astronaut series the visitor gate uses, so the brand reads as
 * one world rather than a hero image followed by a generic SaaS template. The
 * image frames are deliberately dark islands in BOTH themes — the art is night
 * sky, and washing it out for light mode would turn it into texture — so text
 * on them uses literal `white` (which this project does not remap) rather than
 * the theme-flipping `gray-*` ramp.
 */

type Feature = {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  body: string;
  href: string;
  cta: string;
};

const FEATURES = {
  charts: {
    icon: CandlestickChart,
    title: "The charts professionals actually use",
    body:
      "The licensed TradingView Advanced Charts engine, running on our own datafeed. Every indicator, every drawing tool, saved layouts — not the free embed widget everyone else ships.",
    href: "/charts",
    cta: "Open the charts",
  },
  ai: {
    icon: SchemaMark,
    title: "Schema AI has read your watchlist",
    body:
      "Ask about any symbol and the answer comes back with your own positions and the day's headlines already in context. Not a generic chatbot bolted onto a stock app.",
    href: "/ai-analyst",
    cta: "Meet Schema",
  },
  paper: {
    icon: LineChart,
    title: "A broker's order ticket, minus the broker",
    body:
      "$100,000 to work with, priced off live market data. Market, limit and stop orders, long and short, margin and fractional shares — with commission and slippage modelled, so a good P&L is one you earned.",
    href: "/paper-trading",
    cta: "Place a trade",
  },
  alerts: {
    icon: Bell,
    title: "Levels that watch themselves",
    body:
      "Set a price above or below the market and the email arrives when it trades through. Checked about every minute in the background — tab open or not, laptop shut or not.",
    href: "/price-alerts",
    cta: "Set an alert",
  },
  watchlist: {
    icon: Star,
    title: "One list for everything you follow",
    body:
      "Stocks and crypto, across global exchanges, in a single table — live price, the day's move and the numbers that matter, without switching apps.",
    href: "/watchlist",
    cta: "Build a watchlist",
  },
  news: {
    icon: Newspaper,
    title: "News, narrowed to your names",
    body:
      "Per-symbol headlines on the dashboard, plus an optional morning digest covering the tickers you actually follow and nothing else.",
    href: "/dashboard",
    cta: "Read today's tape",
  },
} satisfies Record<string, Feature>;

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
 * Crypto venues the market engine actually aggregates — the same logo files
 * `TradeTape` and `VenueLadder` render — so the strip is a statement of fact,
 * not a wall of borrowed logos.
 */
const VENUES = [
  { id: "binance", name: "Binance" },
  { id: "okx", name: "OKX" },
  { id: "bybit", name: "Bybit" },
  { id: "kraken", name: "Kraken" },
  { id: "bitget", name: "Bitget" },
  { id: "cryptocom", name: "Crypto.com" },
  { id: "upbit", name: "Upbit" },
  { id: "bitvavo", name: "Bitvavo" },
  { id: "htx", name: "HTX" },
];

/* ────────────────────────────────────────────────────────────────────────── */
/* Shared bits                                                               */
/* ────────────────────────────────────────────────────────────────────────── */

const Eyebrow = ({ children, onDark = false }: { children: ReactNode; onDark?: boolean }) => (
  <p
    className={
      onDark
        ? "mb-3 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-yellow-400"
        : "mb-3 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-ink"
    }
  >
    <span className={onDark ? "h-px w-6 bg-yellow-400/70" : "h-px w-6 bg-accent-ink/60"} aria-hidden />
    {children}
  </p>
);

const SectionHeading = ({
  eyebrow,
  title,
  body,
}: {
  eyebrow?: string;
  title: ReactNode;
  body: ReactNode;
}) => (
  <Reveal className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
    {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
    <h2 className="text-balance text-3xl font-bold tracking-tight text-gray-100 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
      {title}
    </h2>
    <p className="mx-auto mt-4 max-w-xl text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
      {body}
    </p>
  </Reveal>
);

const PrimaryCta = ({ href, children }: { href: string; children: ReactNode }) => (
  <Button
    asChild
    className="group relative h-12 w-full overflow-hidden rounded-xl bg-gradient-to-b from-yellow-300 to-yellow-500 px-7 text-sm font-bold text-ink shadow-[0_10px_40px_-10px_rgb(240_190_60/0.7)] transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.97] hover:from-yellow-400 hover:to-yellow-600 hover:shadow-[0_18px_50px_-10px_rgb(240_190_60/0.9)] sm:w-auto"
  >
    <Link href={href}>
      {/* A light sweep that crosses the button every few seconds and on hover. */}
      <span className="landing-shine" aria-hidden />
      <span className="relative">{children}</span>
      <ArrowRight className="relative ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  </Button>
);

/* ────────────────────────────────────────────────────────────────────────── */
/* Hero                                                                      */
/* ────────────────────────────────────────────────────────────────────────── */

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
 *
 * Motion is layered: `HeroArtParallax` sinks the art as you scroll away, and
 * inside it a slow Ken Burns drift (`landing-kenburns`) keeps the still frame
 * alive. Both sit on wrappers, not the `<Image>`, so the object-position
 * anchors below stay exactly as measured.
 */
const HeroArt = () => (
  <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
    <HeroArtParallax>
      <div className="landing-kenburns absolute inset-0">
        {/* Both anchors are off-centre in both axes, and both are load-bearing.
            Horizontal: the subject sits right of centre in both files, so 72%
            keeps the astronaut in frame as the viewport narrows and the crop
            tightens. Vertical: 28% leaves the helmet whole with a little room
            above it and spends the crop on the legs, which carry nothing. */}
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
      </div>
    </HeroArtParallax>

    {/* Drifting dust: two sparse star layers at different speeds give the
        flat image a sense of depth. Dark mode only — on the bright light-mode
        nebula they would read as specks of dirt. */}
    <div className="landing-stars landing-stars-1 hidden dark:block" />
    <div className="landing-stars landing-stars-2 hidden md:dark:block" />

    {/* A slow gold aurora breathing behind the copy column, tying the hero to
        the brand colour without putting a flat tint over the art. */}
    {/* No `blur-*` here on purpose: a radial gradient is already soft, and a
        blur filter on a layer this size is what made the first pass stutter. */}
    <div className="landing-aurora absolute -left-[10%] top-[10%] h-[70%] w-[60%] rounded-full bg-[radial-gradient(closest-side,rgb(240_190_60/0.16),transparent)] max-md:-left-[30%] max-md:top-[5%] max-md:h-[55%] max-md:w-[120%] dark:bg-[radial-gradient(closest-side,rgb(240_190_60/0.14),transparent)]" />

    {/* One directional scrim, not a wash over the whole frame. It is opaque
        only across the column the copy occupies and has cleared entirely by
        about two thirds, so the astronaut and the nebula are seen rather than
        hinted at. */}
    <div className="absolute inset-0 bg-gradient-to-r from-surface-0 from-15% via-surface-0/75 via-45% to-transparent to-75% dark:via-surface-0/70" />

    {/* Mobile only. Portrait crops the frame down to roughly the astronaut, so
        the copy sits on the busiest part of the picture and needs more behind
        it than the horizontal scrim alone provides. */}
    <div className="absolute inset-0 bg-surface-0/60 sm:hidden dark:bg-surface-0/50" />

    {/* A faint film grain keeps the large flat scrim from banding on 8-bit
        panels. Dark only: on the pale light-mode art it reads as dust. */}
    <div className="landing-grain absolute inset-0 hidden dark:block" />

    {/* Top: a soft vignette under the sticky header. Bottom: hands off to the
        page background under the docked ticker rather than ending the art on a
        hard edge. */}
    <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-surface-0/60 to-transparent" />
    <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-surface-0 via-surface-0/70 to-transparent" />
  </div>
);

/** Headline words, revealed one at a time (see `.landing-word`). */
const HEADLINE_WORDS = ["A", "trading", "desk", "that", "fits", "in", "a"];
const WORD_STEP_MS = 70;

const Hero = ({ sampleData }: { sampleData: boolean }) => (
  <section className="relative isolate flex min-h-[calc(100svh-3.5rem)] flex-col overflow-hidden sm:min-h-[calc(100svh-4rem)] lg:max-h-[60rem]">
    <HeroArt />

    <HeroContentParallax className="container relative flex flex-1 items-center pb-8 pt-12 sm:pt-16 lg:pt-20">
      <div className="w-full min-w-0 max-w-xl lg:max-w-2xl">
        <p className="landing-rise mb-6 inline-flex items-center gap-2 rounded-full border border-hairline bg-surface-1/90 py-1 pl-1.5 pr-3.5 text-xs font-medium text-gray-300 shadow-elev-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ink/60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ink" />
            </span>
            Beta
          </span>
          {sampleData ? "Local preview with sample data" : "Market data and charts open to all"}
        </p>

        {/* Word-by-word entrance. The full sentence stays in the DOM as real
            text, so crawlers and screen readers read one ordinary heading. */}
        <h1 className="text-balance text-[2.6rem] font-bold leading-[1.04] tracking-[-0.035em] text-gray-100 sm:text-6xl lg:text-7xl">
          {HEADLINE_WORDS.map((word, i) => (
            <span key={i}>
              <span className="landing-word" style={{ animationDelay: `${120 + i * WORD_STEP_MS}ms` }}>
                {word}
              </span>{" "}
            </span>
          ))}
          <span
            className="landing-word"
            style={{ animationDelay: `${120 + HEADLINE_WORDS.length * WORD_STEP_MS}ms` }}
          >
            <span className="landing-shimmer bg-clip-text text-transparent">browser tab</span>
          </span>
        </h1>

        <p className="landing-rise mt-6 max-w-xl text-pretty text-base leading-relaxed text-gray-300 [animation-delay:700ms] sm:text-lg">
          Licensed TradingView charts, global market prices, alerts that hold the level
          while you sleep, and Schema AI has already read your watchlist.
          Then place the trade — on a $100,000 account that cannot cost you a thing.
        </p>

        <div className="landing-rise mt-9 flex flex-col gap-3 [animation-delay:820ms] sm:flex-row">
          <SearchTrigger label="Search stocks or crypto" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-bold text-amber-950 shadow-elev-2 transition-colors hover:bg-amber-300 sm:w-auto" />
          <Button
            asChild
            variant="ghost"
            className="group h-12 w-full rounded-xl border border-hairline-strong bg-surface-1/80 px-7 text-sm font-semibold text-gray-200 shadow-elev-1 transition-all duration-300 hover:-translate-y-0.5 hover:bg-surface-1/80 hover:text-gray-100 sm:w-auto"
          >
            <Link href="/sign-up">
              Create a free account
              <ArrowUpRight className="ml-1 h-4 w-4 opacity-70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </Button>
        </div>

        <p className="landing-rise mt-4 flex items-center gap-1.5 text-xs text-gray-400 [animation-delay:900ms]">
          <ShieldCheck className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
          Dashboard, markets, charts and search are open to everyone — no account needed.
        </p>

        {/* Stat strip — each figure rises in on its own beat. */}
        <dl className="mt-10 grid max-w-lg grid-cols-3 divide-x divide-hairline-strong">
          {STATS.map((stat, i) => (
            <div
              key={stat.label}
              className="landing-rise min-w-0 px-2 first:pl-0 sm:px-4"
              style={{ animationDelay: `${1000 + i * 110}ms` }}
            >
              <dt className="sr-only">{stat.label}</dt>
              <dd>
                <span className="block text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
                  {sampleData && stat.value === "Live" ? "Sample" : stat.value}
                </span>
                <span className="mt-1 block text-[11px] leading-tight text-gray-400 sm:text-xs">
                  {stat.label}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </HeroContentParallax>

    {/* Live ticker, docked into the bottom of the hero frame. It is the page's
        proof that any of this is real, so it lives inside the first screenful
        by construction rather than by a height budget that one more line of
        copy could break. */}
    <div className="landing-rise container relative pb-6 [animation-delay:1250ms] sm:pb-8">
      <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-400">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        Market overview
      </div>
      <MarketTicker />
    </div>

    {/* Scroll cue */}
    <div className="landing-rise pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 [animation-delay:1600ms] lg:block" aria-hidden>
      <div className="flex h-8 w-5 justify-center rounded-full border border-hairline-strong pt-1.5">
        <span className="landing-scroll-dot h-1.5 w-1 rounded-full bg-gray-400" />
      </div>
    </div>
  </section>
);

/* ────────────────────────────────────────────────────────────────────────── */
/* Venue strip                                                               */
/* ────────────────────────────────────────────────────────────────────────── */

const VenueStrip = () => {
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-8 pr-8 sm:gap-14 sm:pr-14" aria-hidden={hidden || undefined}>
      {VENUES.map((venue) => (
        <li key={venue.id} className="flex items-center gap-2.5 opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0">
          <Image
            src={`/venues/${venue.id}.png`}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-lg"
          />
          <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-gray-300">
            {venue.name}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="container py-8 sm:py-14" aria-label="Crypto venues aggregated by WOWS">
      <p className="mb-6 text-center text-xs font-medium uppercase tracking-[0.2em] text-gray-500">
        Crypto quotes aggregated across the venues that set the price
      </p>
      <div className="landing-marquee-pause relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
        <div className="landing-marquee flex w-max">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Live product preview                                                      */
/* ────────────────────────────────────────────────────────────────────────── */

const LivePreview = ({ sampleData }: { sampleData: boolean }) => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="mx-auto w-full max-w-[1600px] px-2.5 sm:px-6 lg:px-8">
      <SectionHeading
        title={sampleData ? "Explore the dashboard with sample prices" : "Explore the market dashboard"}
        body={sampleData ? "The stock heatmap uses simulated quotes for testing." : "Browse market charts and compare stock performance by sector. Quotes may be delayed."}
      />

      <Reveal variant="screen" className="relative">
        {/* Ambient glow so the window sits in light rather than on a flat page. */}
        <div
          className="pointer-events-none absolute inset-x-0 -top-10 bottom-10 -z-10 rounded-[3rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(240_190_60/0.18),transparent_70%)] blur-2xl sm:-inset-x-4"
          aria-hidden
        />

        <div className="overflow-hidden rounded-2xl border border-hairline-strong bg-surface-0 shadow-elev-2 sm:rounded-3xl">
          <div className="flex items-center justify-between gap-2 border-b border-hairline bg-surface-1 px-3 py-2.5 sm:px-5 sm:py-3">
            <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-text-primary sm:text-sm">
              <LineChart className="size-4 shrink-0 text-accent-ink" aria-hidden />
              Dashboard preview
            </span>
            <Link
              href="/dashboard"
              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1 text-right text-xs font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent-ink"
            >
              Open dashboard <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2 p-1.5 sm:gap-4 sm:p-4 lg:grid-cols-3">
            <Panel className="min-w-0 overflow-hidden rounded-xl bg-surface-1">
              <PanelHeader title="Market Overview" subtitle="Commodities & sectors" />
              <PanelBody className="h-[300px] px-1.5 pb-1.5 sm:px-3.5 sm:pb-3.5 lg:h-[580px]">
                <div className="h-full w-full overflow-hidden rounded-lg border border-hairline">
                  <TradingViewWidget
                    scriptUrl={`${scriptUrl}market-overview.js`}
                    config={MARKET_OVERVIEW_WIDGET_CONFIG}
                    className="h-full w-full rounded-lg overflow-hidden"
                    hideAttribution
                  />
                </div>
              </PanelBody>
            </Panel>

            <Panel className="min-w-0 overflow-hidden rounded-xl bg-surface-1 lg:col-span-2">
              <PanelHeader title="Stock Heatmap" subtitle="Curated stocks by sector" />
              <PanelBody height="lg" className="px-1.5 pb-1.5 sm:px-3.5 sm:pb-3.5">
                <StockHeatmap hideHeaderTitle className="rounded-lg" />
              </PanelBody>
            </Panel>
          </div>
        </div>
      </Reveal>
    </div>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Feature bento                                                             */
/* ────────────────────────────────────────────────────────────────────────── */

/**
 * A feature card set on cinematic art. Always a dark island (see the file
 * header), so every colour inside is literal white/gold.
 */
const ImageFeatureCard = ({
  feature,
  image,
  imagePosition = "center",
  className = "",
  wide = false,
}: {
  feature: Feature;
  image: string;
  imagePosition?: string;
  className?: string;
  wide?: boolean;
}) => {
  const Icon = feature.icon;
  return (
    <Link
      href={feature.href}
      className={`group relative isolate flex min-h-[19rem] flex-col justify-end active:scale-[0.985] sm:min-h-[22rem] overflow-clip rounded-2xl border border-white/10 bg-[#07080b] p-6 shadow-elev-2 transition-[border-color,box-shadow,transform] duration-500 hover:border-yellow-400/30 hover:shadow-[0_30px_80px_-30px_rgb(240_190_60/0.45)] sm:rounded-3xl sm:p-8 ${className}`}
    >
      <ParallaxImage strength={14}>
        <Image
          src={image}
          alt=""
          fill
          sizes={wide ? "(min-width: 1024px) 66vw, 100vw" : "(min-width: 1024px) 33vw, 100vw"}
          className="object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-110"
          style={{ objectPosition: imagePosition }}
        />
      </ParallaxImage>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/60 to-black/0" aria-hidden />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/50 to-transparent" aria-hidden />

      <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/40 text-yellow-400 transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-6deg]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h3 className={`max-w-md text-balance font-bold tracking-tight text-white ${wide ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"}`}>
        {feature.title}
      </h3>
      <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-white/75">{feature.body}</p>
      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-yellow-400">
        {feature.cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
      </span>
    </Link>
  );
};

const PlainFeatureCard = ({ feature }: { feature: Feature }) => {
  const Icon = feature.icon;
  return (
    <SpotlightCard className="h-full rounded-2xl transition-transform duration-300 hover:-translate-y-1 active:scale-[0.985] sm:rounded-3xl">
    <Link
      href={feature.href}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-hairline bg-surface-1 px-4 py-4 shadow-elev-1 transition-[border-color,box-shadow] duration-300 hover:border-hairline-strong hover:shadow-elev-2 sm:rounded-3xl sm:p-7"
    >
      {/* Gold corner bloom that wakes on hover. */}
      <div
        className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-yellow-500/0 blur-3xl transition-colors duration-500 group-hover:bg-yellow-500/20"
        aria-hidden
      />
      <div className="mb-2 flex items-center gap-3 sm:mb-0 sm:block">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface-2 text-accent-ink transition-all duration-500 group-hover:-translate-y-0.5 group-hover:rotate-[-6deg] group-hover:border-yellow-500/40 group-hover:bg-yellow-500/10 sm:mb-5 sm:h-11 sm:w-11 sm:rounded-xl">
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
        </span>
        <h3 className="text-[15px] leading-snug font-semibold tracking-tight text-gray-100 sm:mb-2 sm:text-lg">{feature.title}</h3>
      </div>
      <p className="text-xs leading-relaxed text-gray-400 sm:text-sm">{feature.body}</p>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-xs font-semibold text-accent-ink sm:pt-5 sm:text-sm">
        {feature.cta}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 sm:h-4 sm:w-4" aria-hidden />
      </span>
    </Link>
    </SpotlightCard>
  );
};

/**
 * Every card links to that feature's own page — the homepage is the
 * highest-authority page on the site, and before the cards were links it
 * passed no internal link equity to /charts, /ai-analyst, /paper-trading,
 * /price-alerts or /watchlist at all.
 */
const FeatureBento = () => (
  <div className="container relative">
    {/* Soft grid behind the heading: gives the light page some structure
        where dark mode gets it from contrast alone. */}
    <div className="grid-texture pointer-events-none absolute inset-x-0 -top-10 -z-10 h-80 opacity-80 dark:opacity-40" aria-hidden />
    <SectionHeading
      eyebrow="One tab, not five"
      title="Everything you had four tabs open for"
      body="A charting site, a news feed, a chatbot and a broker account. WOWS is all four — and unlike four tabs, they know about each other."
    />

    <RevealGroup className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
      <RevealItem className="md:col-span-2">
        <ImageFeatureCard
          feature={FEATURES.charts}
          image="/assets/images/gate/astronaut-wormhole.webp"
          imagePosition="60% 30%"
          className="h-full lg:min-h-[26rem]"
          wide
        />
      </RevealItem>
      <RevealItem>
        <ImageFeatureCard
          feature={FEATURES.ai}
          image="/assets/images/gate/astronaut-gargantua.webp"
          imagePosition="50% 35%"
          className="h-full lg:min-h-[26rem]"
        />
      </RevealItem>
      <RevealItem>
        <PlainFeatureCard feature={FEATURES.paper} />
      </RevealItem>
      <RevealItem>
        <PlainFeatureCard feature={FEATURES.alerts} />
      </RevealItem>
      <RevealItem className="md:col-span-2 lg:col-span-1">
        <PlainFeatureCard feature={FEATURES.watchlist} />
      </RevealItem>
      <RevealItem className="md:col-span-2 lg:col-span-3">
        <ImageFeatureCard
          feature={FEATURES.news}
          image="/assets/images/gate/astronaut-relaxing.webp"
          imagePosition="50% 60%"
          className="min-h-[20rem] lg:min-h-[18rem]"
          wide
        />
      </RevealItem>
    </RevealGroup>
  </div>
);

/* ────────────────────────────────────────────────────────────────────────── */
/* The loop — full-bleed cinematic band                                      */
/* ────────────────────────────────────────────────────────────────────────── */

/**
 * Full-bleed in dark mode, where the band melts into the page. In light mode a
 * black slab running edge to edge reads as a hole in the page, so it is inset
 * as a rounded frame with a soft shadow — a window onto the art, matching the
 * image cards above it.
 */
const TheLoop = () => (
  <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 dark:max-w-none dark:px-0">
  <div className="relative isolate overflow-clip rounded-3xl bg-[#07080b] py-10 shadow-elev-2 sm:rounded-[2rem] sm:py-28 dark:rounded-none dark:shadow-none">
    <ParallaxImage strength={24}>
      <Image
        src="/assets/images/gate/astronaut-horizon.webp"
        alt=""
        fill
        sizes="100vw"
        className="object-cover object-[35%_50%]"
      />
    </ParallaxImage>
    <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/80 via-black/30 to-black/90" aria-hidden />
    <div className="landing-grain absolute inset-0 -z-10" aria-hidden />

    <div className="container">
      <Reveal className="mx-auto mb-7 max-w-2xl text-center sm:mb-20">
        <Eyebrow onDark>The loop</Eyebrow>
        <h2 className="text-balance text-2xl font-bold tracking-tight text-white sm:text-5xl">
          Read it. Question it. <span className="text-yellow-400">Act on it.</span>
        </h2>
        <p className="mx-auto mt-2.5 max-w-xl text-pretty text-xs leading-relaxed text-white/75 sm:mt-4 sm:text-base">
          Reading about markets and trading in them are usually separate worlds,
          and the second one is where the lesson lands. Here they are one screen.
        </p>
      </Reveal>

      <RevealGroup as="ol" className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-5">
        {STEPS.map(({ title, body }, i) => (
          <RevealItem
            key={title}
            className="group relative flex items-start gap-3.5 rounded-2xl border border-white/15 bg-black/60 p-4 text-white transition-colors duration-500 hover:border-yellow-400/40 hover:bg-black/70 sm:block sm:p-7"
          >
            <div className="mt-0.5 flex shrink-0 items-center gap-3 sm:mt-0 sm:mb-5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-yellow-400 text-xs font-bold text-ink shadow-[0_0_0_4px_rgb(240_190_60/0.15)] transition-shadow duration-500 group-hover:shadow-[0_0_0_8px_rgb(240_190_60/0.2)] sm:h-9 sm:w-9 sm:text-sm sm:shadow-[0_0_0_6px_rgb(240_190_60/0.15)] sm:group-hover:shadow-[0_0_0_10px_rgb(240_190_60/0.2)]">
                {i + 1}
              </span>
              {i < STEPS.length - 1 && (
                <span className="landing-beam hidden h-px flex-1 sm:block" aria-hidden />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="mb-1 text-base font-semibold tracking-tight sm:mb-2 sm:text-xl">{title}</h3>
              <p className="text-xs leading-relaxed text-white/75 sm:text-sm">{body}</p>
            </div>
          </RevealItem>
        ))}
      </RevealGroup>
    </div>
  </div>
  </div>
);

/* ────────────────────────────────────────────────────────────────────────── */
/* Macro context                                                             */
/* ────────────────────────────────────────────────────────────────────────── */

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
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <Eyebrow>
          <Globe2 className="h-3.5 w-3.5" aria-hidden /> The wider picture
        </Eyebrow>
        <h2 className="text-balance text-3xl font-bold tracking-tight text-gray-100 sm:text-4xl">
          Every price you see sits on top of this
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-pretty text-sm leading-relaxed text-gray-400 sm:text-base">
          A 6% return is a gain in one country and a quiet loss in another. Hover any
          country for its latest inflation estimate — the kind of context WOWS puts
          around every symbol you follow.
        </p>
      </div>

      <InflationMap />
    </>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Closing CTA                                                               */
/* ────────────────────────────────────────────────────────────────────────── */

const ClosingCta = () => (
  <div className="container">
    <div className="relative isolate flex min-h-[32rem] flex-col items-center justify-end overflow-clip rounded-3xl border border-white/10 bg-[#07080b] px-5 pb-10 pt-40 text-center shadow-elev-2 sm:min-h-[36rem] sm:px-6 sm:pt-48 sm:pb-16 sm:rounded-[2rem]">
      <ParallaxImage strength={18}>
        <Image
          src="/assets/images/gate/astronaut-beacon.webp"
          alt=""
          fill
          sizes="(min-width: 1600px) 1600px, 100vw"
          className="object-cover object-[50%_35%]"
        />
      </ParallaxImage>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/55 to-black/10" aria-hidden />
      <div className="landing-grain absolute inset-0 -z-10" aria-hidden />

      <Reveal className="flex w-full flex-col items-center">
      <h2 className="mx-auto max-w-2xl text-balance text-3xl font-bold tracking-tight text-white sm:text-5xl">
        The market is already moving
      </h2>
      <p className="mx-auto mt-4 max-w-lg text-pretty text-sm leading-relaxed text-white/75 sm:text-base">
        Charts, markets and search are open to everyone — walk in and look. An
        account adds the watchlist, the alerts, Schema AI and the $100,000 to
        put your ideas through.
      </p>
      <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
        <PrimaryCta href="/sign-up">Create your free account</PrimaryCta>
        <Button
          asChild
          variant="ghost"
          className="h-12 w-full rounded-xl border border-white/25 bg-black/30 px-7 text-sm font-semibold text-white hover:bg-white/15 hover:text-white sm:w-auto"
        >
          <Link href="/sign-in">I already have one</Link>
        </Button>
      </div>
      </Reveal>
    </div>
  </div>
);

/* ────────────────────────────────────────────────────────────────────────── */
/* Page                                                                      */
/* ────────────────────────────────────────────────────────────────────────── */

const LandingHome = () => {
  const sampleData = process.env.WOWS_SAMPLE_MARKET_DATA === "1";

  return (
    <div className="flex w-full flex-col pb-16 sm:pb-24">
      <Hero sampleData={sampleData} />
      <Reveal>
        <VenueStrip />
      </Reveal>

      <div className="flex flex-col gap-16 sm:gap-24 lg:gap-28">
        <section className="w-full">
          <LivePreview sampleData={sampleData} />
        </section>

        <section className="w-full">
          <FeatureBento />
        </section>

        {/* Full-bleed: no container, the art runs edge to edge. */}
        <section className="w-full">
          <TheLoop />
        </section>

        {/* Sits after the feature list and the loop: the features claim the
            product gives you context, and this is that claim made good. */}
        <section className="container w-full">
          <Reveal>
            <Suspense fallback={<InflationMapSkeleton />}>
              <MacroSection />
            </Suspense>
          </Reveal>
        </section>

        <section className="w-full">
          <ClosingCta />
        </section>
      </div>
    </div>
  );
};

export default LandingHome;
