import React from "react"
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { GoogleAnalytics } from '@next/third-parties/google';
import MicrosoftClarity from "@/components/MicrosoftClarity";
import { Toaster } from "@/components/ui/sonner"
import "./globals.css";
import StructuredData from "@/components/StructuredData";
import ThemeProvider from "@/components/ThemeProvider";
import { DEFAULT_DESCRIPTION, SITE_NAME, SITE_URL, TITLE_SUFFIX, PARENT_SITE_URL, PERSON } from "@/lib/seo";

// Vercel sets NODE_ENV=production for preview deployments too, so use
// VERCEL_ENV to keep preview and local traffic out of the production GA4
// property. Set the measurement ID only on the Production environment.
const GA_MEASUREMENT_ID =
  process.env.VERCEL_ENV === "production"
    ? process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
    : undefined;

// Microsoft Clarity: Production telemetry only. Keeps preview builds and local
// development out of the production Clarity project.
const CLARITY_PROJECT_ID =
  process.env.VERCEL_ENV === "production"
    ? process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID
    : undefined;

const geistSans = localFont({
  src: "../assets/fonts/Geist-SemiBold.ttf",
  variable: "--font-geist-sans",
  display: "swap",
});

export const viewport: Viewport = {
  // Matches --surface-0 in each theme, so the iOS/Android browser chrome blends
  // into the page instead of showing a mismatched band above the header.
  // These follow the OS preference rather than the in-app toggle — the tag is
  // static, and a user who picks light on a dark-mode phone gets dark chrome.
  // That's the standard trade-off; the alternative is mutating the tag from JS
  // on every theme change, which flickers on iOS.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F6FA" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0B0E" },
  ],
  // NO `colorScheme` here. That emits <meta name="color-scheme">, which sets
  // the scheme at the DOCUMENT level and propagates into child frames in a way
  // a per-iframe `color-scheme` override cannot beat — giving every transparent
  // TradingView widget an opaque white canvas. `html { color-scheme }` in
  // globals.css gives the same native scrollbars/form controls per theme and IS
  // overridable per iframe.
  width: "device-width",
  initialScale: 1,
  // Lets the layout paint under the notch/home indicator; components opt into
  // the inset with the `pb-safe` / `pt-safe` utilities.
  viewportFit: "cover",
}

/**
 * Root metadata: defaults only.
 *
 * There is deliberately NO `alternates.canonical` here. Next merges metadata
 * down the tree, so a canonical declared at the root is inherited by every page
 * that does not set its own — which is how `/stocks/AAPL` shipped a
 * `<link rel="canonical" href="https://wows.shainwaiyan.com">` telling Google it
 * *was* the homepage. Every indexable page now declares its own via
 * `buildMetadata({ path })`, and `tests/canonical-coverage.test.mts` fails the
 * build if one forgets.
 *
 * Icons are likewise absent: `app/icon.svg`, `app/apple-icon.png` and
 * `app/favicon.ico` are file conventions Next discovers and links on its own.
 * The old manual block pointed `apple` at a 32px `.ico`, which iOS cannot use
 * as a touch icon at all.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — a trading desk that fits in a browser tab`,
    template: `%s | ${TITLE_SUFFIX}`,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: PERSON.name, url: PARENT_SITE_URL }],
  creator: PERSON.name,
  publisher: "Shain Studio",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — a trading desk that fits in a browser tab`,
    description: DEFAULT_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — a trading desk that fits in a browser tab`,
    description: DEFAULT_DESCRIPTION,
    creator: "@shainwaiyan",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
    : {}),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // No `className="dark"`: next-themes stamps `class="light"` or `"dark"` onto
    // <html> from a blocking inline script before first paint, so there is no
    // flash of the wrong theme. `suppressHydrationWarning` is required because
    // that script mutates the element the server just rendered.
    // `data-scroll-behavior="smooth"` tells Next that the `scroll-behavior:
    // smooth` in globals.css is deliberate. Without it, Next 16 warns on every
    // page load, and its router restores scroll position through the smooth
    // animation rather than jumping — so a back navigation visibly scrolls.
    <html lang="en" data-style="tactile" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* TradingView's embed widgets are requested from a third origin the
            preload scanner cannot discover until a widget component mounts.
            Warming the connection here saves the DNS + TLS round trips off the
            critical path of every chart on the page. */}
        <link rel="preconnect" href="https://s3.tradingview.com" />
        <link rel="dns-prefetch" href="https://s3.tradingview.com" />
        <StructuredData />
        {/* Anti-Flicker Boot Script for Interface Style (Tactile vs Tactical vs Standard):
            Reads cookie / localStorage and stamps `data-style` onto <html> prior to first paint.
            Follows Next.js preventing-flash-before-hydration documentation. */}
        <script
          id="wows-interface-style-boot"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=document.cookie.match(/(?:^|; )wows-interface-style=([^;]*)/);var s=m?decodeURIComponent(m[1]):localStorage.getItem('wows-interface-style');var style=(s==='tactical'||s==='standard'||s==='tactile')?s:'tactile';document.documentElement.setAttribute('data-style',style);}catch(e){document.documentElement.setAttribute('data-style','tactile');}})();`,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} min-h-dvh antialiased`}
      >
        <ThemeProvider
          attribute="class"
          // Follows the OS by default. Anyone who picks a theme explicitly has
          // it persisted to localStorage and `system` stops applying.
          defaultTheme="system"
          enableSystem
          // Suppresses every transition for the duration of the swap. Without
          // it, elements with a `transition-colors` animate at different rates
          // and the flip passes through a muddy in-between state.
          disableTransitionOnChange
        >
          {children}
          <Toaster />
        </ThemeProvider>
        {/* Vercel Analytics and Speed Insights remain enabled independently;
            GA4 is deliberately production-only so preview and local traffic
            cannot pollute the production property. */}
        <Analytics />
        <SpeedInsights />
        {GA_MEASUREMENT_ID ? <GoogleAnalytics gaId={GA_MEASUREMENT_ID} /> : null}
        {CLARITY_PROJECT_ID ? <MicrosoftClarity projectId={CLARITY_PROJECT_ID} /> : null}
      </body>
    </html>
  );
}
