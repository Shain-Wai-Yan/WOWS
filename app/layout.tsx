import React from "react"
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner"
import "./globals.css";
import StructuredData from "@/components/StructuredData";
import ThemeProvider from "@/components/ThemeProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteConfig = {
  name: "WOWS - Stock Analyzer",
  description: "Advanced market terminal for stocks, crypto, and global assets. Powered by TradingView and Shain Studio.",
  url: "https://wows.shainwaiyan.com",
  ogImage: "https://wows.shainwaiyan.com/assets/images/og-image.jpg",
  author: "Shain Wai Yan",
}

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

export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: ["stock analyzer", "tradingview", "crypto dashboard", "market terminal", "shain studio", "financial data", "stock tracking"],
  authors: [{ name: siteConfig.author, url: "https://www.shainwaiyan.com" }],
  creator: siteConfig.author,
  metadataBase: new URL(siteConfig.url),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteConfig.url,
    title: siteConfig.name,
    description: siteConfig.description,
    siteName: siteConfig.name,
    images: [
      {
        url: siteConfig.ogImage,
        width: 2000,
        height: 1414,
        alt: siteConfig.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    images: [siteConfig.ogImage],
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
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/favicon.ico",
  },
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
    <html lang="en" suppressHydrationWarning>
      <head>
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
      </body>
    </html>
  );
}
