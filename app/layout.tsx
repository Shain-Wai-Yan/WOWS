import React from "react"
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner"
import "./globals.css";
import StructuredData from "@/components/StructuredData";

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
  // Matches --color-surface-0 so the iOS/Android browser chrome blends into
  // the page instead of showing a lighter band above the header.
  themeColor: "#0A0B0E",
  // NO `colorScheme: "dark"` here. That emits <meta name="color-scheme"
  // content="dark">, which sets the scheme at the DOCUMENT level and
  // propagates into child frames in a way a per-iframe `color-scheme`
  // override cannot beat — giving every transparent TradingView widget an
  // opaque white canvas. `html { color-scheme: dark }` in globals.css gives us
  // the same dark scrollbars/form controls and IS overridable per iframe.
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
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <StructuredData />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-dvh antialiased`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
