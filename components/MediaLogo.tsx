'use client';

import React, { useState, useMemo, useEffect } from 'react';

/**
 * Curated registry of publisher domains for instant, crisp favicon resolution.
 */
const KNOWN_DOMAINS: Record<string, string> = {
  // Institutional Media & Financial Press
  bloomberg: 'bloomberg.com',
  'bloomberg markets': 'bloomberg.com',
  'bloomberg economics': 'bloomberg.com',
  reuters: 'reuters.com',
  'reuters business': 'reuters.com',
  wsj: 'wsj.com',
  'wsj markets': 'wsj.com',
  'wsj business': 'wsj.com',
  'wall street journal': 'wsj.com',
  'the wall street journal': 'wsj.com',
  'financial times': 'ft.com',
  ft: 'ft.com',
  cnbc: 'cnbc.com',
  'cnbc finance': 'cnbc.com',
  marketwatch: 'marketwatch.com',
  nyt: 'nytimes.com',
  'nyt economy': 'nytimes.com',
  'nyt business': 'nytimes.com',
  'new york times': 'nytimes.com',
  'the new york times': 'nytimes.com',
  fortune: 'fortune.com',
  'fortune business': 'fortune.com',
  thestreet: 'thestreet.com',
  'the street': 'thestreet.com',
  'seeking alpha': 'seekingalpha.com',
  seekingalpha: 'seekingalpha.com',
  yahoo: 'finance.yahoo.com',
  'yahoo finance': 'finance.yahoo.com',
  benzinga: 'benzinga.com',
  'benzinga wire': 'benzinga.com',
  bbc: 'bbc.co.uk',
  'bbc business': 'bbc.co.uk',
  'investing.com': 'investing.com',
  investing: 'investing.com',
  oilprice: 'oilprice.com',
  'oilprice.com': 'oilprice.com',
  "barron's": 'barrons.com',
  barrons: 'barrons.com',
  forbes: 'forbes.com',
  "investor's business daily": 'investors.com',
  'the motley fool': 'fool.com',
  'motley fool': 'fool.com',
  'fox business': 'foxbusiness.com',
  cnn: 'cnn.com',
  'business wire': 'businesswire.com',
  businesswire: 'businesswire.com',
  'pr newswire': 'prnewswire.com',
  prnewswire: 'prnewswire.com',
  globenewswire: 'globenewswire.com',
  'globe newswire': 'globenewswire.com',

  // Crypto Media & Native Wires
  coindesk: 'coindesk.com',
  cointelegraph: 'cointelegraph.com',
  decrypt: 'decrypt.co',
  'the block': 'theblock.co',
  theblock: 'theblock.co',
  blockworks: 'blockworks.co',
  'bitcoin magazine': 'bitcoinmagazine.com',
  cryptoslate: 'cryptoslate.com',
  'dl news': 'dlnews.com',
  dlnews: 'dlnews.com',
  beincrypto: 'beincrypto.com',
  coinbureau: 'coinbureau.com',
  bankless: 'bankless.com',
  unchained: 'unchainedcrypto.com',
  cryptonews: 'cryptonews.com',
  finnhub: 'finnhub.io',

  // Regulatory, Central Banks & Official Bodies
  sec: 'sec.gov',
  'sec press releases': 'sec.gov',
  'federal reserve': 'federalreserve.gov',
  fed: 'federalreserve.gov',
  ecb: 'ecb.europa.eu',
  'european central bank': 'ecb.europa.eu',
  'un news': 'un.org',
  'united nations': 'un.org',
  cftc: 'cftc.gov',
  'bank of england': 'bankofengland.co.uk',
  'bank of japan': 'boj.or.jp',
  treasury: 'home.treasury.gov',
};

/**
 * Resolves canonical publisher domain from publisher name or article URL.
 */
export function resolvePublisherDomain(sourceName?: string, url?: string): string {
  const norm = (sourceName || '').toLowerCase().trim();
  if (norm && KNOWN_DOMAINS[norm]) {
    return KNOWN_DOMAINS[norm];
  }

  // Substring match in known domains
  if (norm) {
    for (const [key, domain] of Object.entries(KNOWN_DOMAINS)) {
      if (norm === key || norm.includes(key) || (norm.length >= 3 && key.includes(norm))) {
        return domain;
      }
    }
  }

  // Fallback to URL domain
  if (url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./i, '');
      if (host && host.includes('.')) {
        return host;
      }
    } catch {
      // invalid URL
    }
  }

  return '';
}

/**
 * Graceful monogram fallback when logo image cannot be loaded.
 */
function getSourceMonogram(sourceName?: string): string {
  if (!sourceName) return 'NW';
  const clean = sourceName.trim();
  const upper = clean.toUpperCase();

  if (upper.includes('BLOOMBERG')) return 'B';
  if (upper.includes('REUTERS')) return 'R';
  if (upper.includes('WSJ') || upper.includes('WALL STREET')) return 'W';
  if (upper.includes('FINANCIAL TIMES') || upper === 'FT') return 'FT';
  if (upper.includes('COINDESK')) return 'CD';
  if (upper.includes('COINTELEGRAPH')) return 'CT';
  if (upper.includes('CNBC')) return 'CN';
  if (upper.includes('FEDERAL RESERVE') || upper === 'FED') return 'FED';
  if (upper.includes('SEC')) return 'SEC';
  if (upper.includes('DECRYPT')) return 'D';
  if (upper.includes('MARKETWATCH')) return 'MW';
  if (upper.includes('FORTUNE')) return 'F';
  if (upper.includes('THESTREET')) return 'TS';
  if (upper.includes('YAHOO')) return 'Y';

  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

const SIZES = {
  xs: {
    box: 'h-4 w-4',
    text: 'text-[8px]',
    iconSize: 16,
  },
  sm: {
    box: 'h-5 w-5',
    text: 'text-[9px]',
    iconSize: 20,
  },
  md: {
    box: 'h-6 w-6',
    text: 'text-[10px]',
    iconSize: 24,
  },
} as const;

export interface MediaLogoProps {
  sourceName?: string;
  url?: string;
  size?: keyof typeof SIZES;
  className?: string;
}

/**
 * Small circular media publisher logo with crisp Google Favicon CDN and
 * graceful monogram fallback.
 */
export default function MediaLogo({
  sourceName,
  url,
  size = 'xs',
  className = '',
}: MediaLogoProps) {
  const [hasError, setHasError] = useState(false);
  const domain = useMemo(() => resolvePublisherDomain(sourceName, url), [sourceName, url]);
  const monogram = useMemo(() => getSourceMonogram(sourceName), [sourceName]);
  const sizeConfig = SIZES[size] || SIZES.xs;

  // Use Google's reliable favicon service at retina 64px resolution
  const faviconUrl = domain
    ? `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=http://${domain}&size=64`
    : null;

  useEffect(() => {
    setHasError(false);
  }, [faviconUrl]);

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden select-none bg-surface-2 border border-hairline/80 shadow-[0_1px_2px_rgba(0,0,0,0.06)] ${sizeConfig.box} ${className}`}
      aria-hidden="true"
    >
      {faviconUrl && !hasError ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          key={faviconUrl}
          src={faviconUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover rounded-full"
          onError={() => setHasError(true)}
        />
      ) : (
        <span className={`font-mono font-bold text-text-muted leading-none tracking-tight ${sizeConfig.text}`}>
          {monogram}
        </span>
      )}
    </span>
  );
}
