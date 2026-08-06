import React from "react"
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Toaster } from "@/components/ui/sonner"
import "./globals.css";
import StructuredData from "@/components/StructuredData";
import ThemeProvider from "@/components/ThemeProvider";
import { DEFAULT_DESCRIPTION, SITE_NAME, SITE_URL, TITLE_SUFFIX, PARENT_SITE_URL, PERSON } from "@/lib/seo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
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
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* TradingView's embed widgets are requested from a third origin the
            preload scanner cannot discover until a widget component mounts.
            Warming the connection here saves the DNS + TLS round trips off the
            critical path of every chart on the page. */}
        <link rel="preconnect" href="https://s3.tradingview.com" />
        <link rel="dns-prefetch" href="https://s3.tradingview.com" />
        <StructuredData />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-dvh antialiased`}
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
        {/* Zero analytics existed anywhere in the app before this — every
            change in this branch shipped with no way to measure whether it
            actually moved anything. Both are no-ops off Vercel (they only
            report when the collection endpoint is reachable), so this is
            safe to ship regardless of where the app is currently hosted. */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
