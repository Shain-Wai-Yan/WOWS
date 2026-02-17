import React from 'react';

export const metadata = {
  title: 'Blog | WOWS Stock Analyzer - Market Insights & Trading Guides',
  description:
    'Discover insightful articles about stock trading, market analysis, crypto dashboards, and investment strategies. Read expert guides on building professional trading platforms.',
  keywords: [
    'stock analyzer',
    'market analysis',
    'trading guides',
    'crypto dashboard',
    'investment strategies',
    'TradingView',
    'financial dashboard',
  ],
  openGraph: {
    title: 'Blog | WOWS Stock Analyzer',
    description:
      'Read expert insights on stock trading, market analysis, and building professional trading platforms.',
    type: 'website',
    url: 'https://wows-stock-analyzer.vercel.app/blogs',
    siteName: 'WOWS Stock Analyzer',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'WOWS Stock Analyzer Blog',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Blog | WOWS Stock Analyzer',
    description: 'Read expert insights on stock trading and market analysis.',
    images: ['/og-image.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  },
  alternates: {
    canonical: 'https://wows-stock-analyzer.vercel.app/blogs',
  },
};

const Layout = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

export default Layout;
