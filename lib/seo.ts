import type { Metadata } from 'next';

/**
 * Single source of truth for the site's entity graph (Person / Organization /
 * WebSite / SoftwareApplication) and canonical URL helpers.
 *
 * Every page must import `buildMetadata` from here instead of hand-rolling a
 * `Metadata` object. Before this file existed there were three different
 * production URLs in the codebase at once — `wows.shainwaiyan.com` in the root
 * layout, `wows-stock-analyzer.vercel.app` in both blog layouts, and
 * `stock-market-dev.vercel.app` in the outbound email templates — and the blog's
 * canonical tag was pointing crawlers at a Vercel subdomain rather than the
 * brand domain. Inconsistent copies of this data are exactly what break entity
 * reconciliation in Google's Knowledge Graph.
 *
 * This module must stay dependency-free apart from the type-only `Metadata`
 * import: `proxy.ts` runs on the edge runtime and imports CANONICAL_HOST from
 * here.
 */

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://wows.shainwaiyan.com').replace(/\/$/, '');
export const CANONICAL_HOST = SITE_URL.replace(/^https?:\/\//, '');

/** The parent brand. WOWS is a product of Shain Studio, not a standalone company. */
export const PARENT_SITE_URL = 'https://www.shainwaiyan.com';

/**
 * These two `@id`s deliberately point at the parent site, not at this one.
 *
 * `shainwaiyan.com` already emits a full Person and Organization node under
 * exactly these identifiers. Reusing them here makes Google reconcile WOWS's
 * founder and publisher with the entities it has already seen and built
 * confidence in, rather than minting a second, weaker pair that competes with
 * them. A local `#person` would be a different person as far as the Knowledge
 * Graph is concerned.
 *
 * If the parent site ever changes its `@id` scheme, these must change with it —
 * a dangling reference is worse than no reference.
 */
export const PERSON_ID = `${PARENT_SITE_URL}/#person`;
export const PARENT_ORG_ID = `${PARENT_SITE_URL}/#organization`;

/** Local nodes. WOWS's own org is a subOrganization of Shain Studio. */
export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const SOFTWARE_ID = `${SITE_URL}/#software`;

export const SITE_NAME = 'WOWS';
export const SITE_LEGAL_NAME = 'WOWS Stock Analyzer';
export const TITLE_SUFFIX = 'WOWS';

export const DEFAULT_DESCRIPTION =
  'A market terminal in a browser tab: licensed TradingView charts, live prices across global stocks and crypto, price alerts, Schema AI market intelligence, and a $100,000 paper trading account.';

export const PERSON = {
  name: 'Shain Wai Yan',
  alternateName: ['xolbine', 'Xolbine', '明元易'],
  jobTitle: 'Digital Marketing & Brand Strategist',
  sameAs: [
    'https://www.linkedin.com/in/shainwaiyan/',
    'https://github.com/Shain-Wai-Yan',
    'https://www.youtube.com/@shaineditamv',
    'https://www.facebook.com/shainwy',
  ],
} as const;

export const ORGANIZATION = {
  name: 'Shain Studio',
  wowsName: 'WOWS',
} as const;

/**
 * The brand mark for the `Organization` node.
 *
 * The dark-on-transparent variant deliberately: Google renders a publisher
 * logo on its own light surface, so the white-on-transparent one would come
 * back as an invisible rectangle. Transparent rather than the supplied
 * white-boxed original so it also sits correctly anywhere else that consumes
 * this constant.
 */
export const LOGO_IMAGE = `${SITE_URL}/assets/icons/wows-mark-light.png`;

/** Data providers, surfaced on /data-sources and in the SoftwareApplication node. */
export const DATA_PROVIDERS = [
  { name: 'TradingView', role: 'Charting engine (licensed Advanced Charts)', url: 'https://www.tradingview.com/' },
  { name: 'Finnhub', role: 'Company profiles, news, real-time equity trade stream', url: 'https://finnhub.io/' },
  { name: 'Yahoo Finance', role: 'Quotes, historical bars, international coverage', url: 'https://finance.yahoo.com/' },
  { name: 'Nine crypto exchanges', role: 'Public live quotes, trades and order books from Binance, OKX, Bybit, Bitget, Kraken, HTX, Crypto.com, Bitvavo and Upbit, normalized through CCXT Pro', url: 'https://docs.ccxt.com/' },
  { name: 'CoinGecko', role: 'Crypto market capitalisation, supply, rank and asset metadata', url: 'https://www.coingecko.com/' },
  { name: 'Cointelegraph', role: 'Crypto news through its public RSS feed', url: 'https://cointelegraph.com/' },
  { name: 'Decrypt', role: 'Crypto news through its public RSS feed', url: 'https://decrypt.co/' },
  { name: 'CoinDesk', role: 'Crypto and digital-asset news through its public RSS feed', url: 'https://www.coindesk.com/' },
  { name: 'Blockworks', role: 'Crypto market and institutional news through its public RSS feed', url: 'https://blockworks.co/' },
  { name: 'Ad Hoc News', role: 'Crypto-relevant stories filtered from its public markets RSS feed', url: 'https://www.ad-hoc-news.de/rss' },
] as const;

/* ── URL helpers ────────────────────────────────────────────────────────── */

/** Absolute URL for a site-relative path. `absoluteUrl('/about')` → full URL. */
export function absoluteUrl(path = '/'): string {
  if (!path || path === '/') return SITE_URL;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/* ── Metadata ───────────────────────────────────────────────────────────── */

export interface BuildMetadataOptions {
  /** Page title WITHOUT the site suffix — the root template appends it. */
  title: string;
  description: string;
  /** Site-relative path. Becomes the canonical and the OG url. Required: a page
   *  with no explicit canonical inherits the root one and claims to be the
   *  homepage, which is what `/stocks/[symbol]` was doing in production. */
  path: string;
  /** Absolute or site-relative image URL. Defaults to the route's generated
   *  `opengraph-image`, which Next wires up on its own when omitted. */
  image?: string;
  imageAlt?: string;
  type?: 'website' | 'article';
  /** Renders `noindex, follow` — the page stays crawlable for its links but
   *  never enters the index. Also drops the canonical, which is meaningless
   *  on a non-indexable page. */
  noindex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
  keywords?: string[];
}

/**
 * The one way to declare page metadata. Guarantees the title, description,
 * canonical, Open Graph and Twitter card can never disagree with each other,
 * which is how `/blogs` ended up with an OG url on one domain and a canonical
 * on another.
 */
export function buildMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  type = 'website',
  noindex = false,
  publishedTime,
  modifiedTime,
  authors,
  keywords,
}: BuildMetadataOptions): Metadata {
  const url = absoluteUrl(path);

  // Next auto-merges a segment's own `opengraph-image.tsx` into
  // `openGraph.images` ONLY when a page's metadata omits `openGraph` entirely
  // — confirmed directly: returning a bare `{ title, description }` from a
  // route's `generateMetadata` picks up its sibling image file correctly
  // (including Next's own internal hashed filename for a dynamic route nested
  // under a `[param]` segment, which is not otherwise predictable from
  // outside Next). The instant `openGraph` is populated with anything —
  // even just `title`/`description`/`url`, no `images` key at all — that
  // merge stops firing, full stop; this was checked as its own condition, not
  // inferred from the images case alone.
  //
  // Every page here returns a populated `openGraph` object, so this default
  // is resolved explicitly instead of relying on that merge. The trade-off:
  // a route can't have BOTH `buildMetadata`'s other fields (canonical,
  // robots, keywords, …) AND have Next auto-discover its own dynamic
  // `opengraph-image.tsx` — which is why `/stocks/[symbol]` does not have a
  // per-symbol social card despite `getStockQuote`/`getCompanyProfile` having
  // everything needed to build one; the route for it was built and then
  // retired for exactly this reason. Fixing that for real means giving
  // `buildMetadata` a mode that omits `openGraph` altogether and lets Next's
  // file-convention resolution take over — a change to the contract every
  // page here depends on, not attempted in this pass.
  const resolvedImage = image ?? absoluteUrl('/opengraph-image');
  const images = [{ url: resolvedImage, alt: imageAlt ?? title }];

  return {
    title,
    description,
    ...(keywords?.length ? { keywords } : {}),
    ...(noindex
      ? {}
      : { alternates: { canonical: path === '/' ? '/' : path } }),
    openGraph: {
      type,
      locale: 'en_US',
      url,
      title,
      description,
      siteName: SITE_NAME,
      ...(images ? { images } : {}),
      ...(type === 'article'
        ? {
            ...(publishedTime ? { publishedTime } : {}),
            ...(modifiedTime ? { modifiedTime } : {}),
            ...(authors?.length ? { authors } : {}),
          }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [resolvedImage],
    },
    robots: noindex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
          },
        },
  };
}

/* ── JSON-LD ────────────────────────────────────────────────────────────── */

/** Reference-only nodes. Use these everywhere except the one page that owns the
 *  full definition — repeating a full node dilutes it into an ambiguous set of
 *  near-duplicates. */
export const personRef = () => ({ '@id': PERSON_ID });
export const orgRef = () => ({ '@id': ORG_ID });
export const parentOrgRef = () => ({ '@id': PARENT_ORG_ID });

/**
 * The canonical Person entity, emitted in full ONLY on /about.
 * Mirrors the node on shainwaiyan.com under the same `@id` so the two
 * descriptions reinforce one entity instead of describing two.
 */
export function personJsonLd() {
  return {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: PERSON.name,
    alternateName: [...PERSON.alternateName],
    url: `${PARENT_SITE_URL}/about`,
    jobTitle: PERSON.jobTitle,
    sameAs: [...PERSON.sameAs],
    worksFor: parentOrgRef(),
  };
}

export function organizationJsonLd() {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: ORGANIZATION.wowsName,
    legalName: SITE_LEGAL_NAME,
    url: SITE_URL,
    logo: { '@type': 'ImageObject', url: LOGO_IMAGE },
    founder: personRef(),
    parentOrganization: {
      '@type': 'Organization',
      '@id': PARENT_ORG_ID,
      name: ORGANIZATION.name,
      url: PARENT_SITE_URL,
    },
    sameAs: [...PERSON.sameAs],
  };
}

/**
 * WebSite node carrying the sitelinks search box action.
 * Absent before this — Google had no declared way to search the site.
 */
export function websiteJsonLd() {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    inLanguage: 'en-US',
    publisher: orgRef(),
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function softwareApplicationJsonLd() {
  return {
    '@type': 'SoftwareApplication',
    '@id': SOFTWARE_ID,
    name: SITE_LEGAL_NAME,
    url: SITE_URL,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    browserRequirements: 'Requires JavaScript. Modern browser required.',
    description: DEFAULT_DESCRIPTION,
    author: personRef(),
    publisher: orgRef(),
    // Google treats SoftwareApplication without `offers` as incomplete. WOWS is
    // free, and "free" has to be stated explicitly as a zero-price offer.
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
    featureList: [
      'Licensed TradingView Advanced Charts',
      'Live global stock and crypto quotes',
      'Schema AI market intelligence with watchlist context',
      'Email price alerts',
      'Paper trading with a $100,000 virtual account',
      'Stock comparison and market screener',
    ],
  };
}

/**
 * Article node for a blog post.
 *
 * `author` and `publisher` are `@id` references rather than inline objects, so
 * every post reinforces the one Person and one Organization the rest of the
 * site declares. The previous version inlined a bare
 * `{ '@type': 'Person', name: 'Stock Analyzer' }` on each post — a placeholder
 * author name that matched no entity anywhere, on a YMYL finance article, which
 * is the single worst place to have an unattributable byline.
 */
export function blogPostingJsonLd(post: {
  title: string;
  slug: string;
  excerpt?: string;
  featuredImage?: string;
  publishDate: string;
  updatedAt?: string;
}) {
  const url = absoluteUrl(`/blogs/${post.slug}`);

  return {
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: post.title,
    description: post.excerpt || post.title,
    ...(post.featuredImage ? { image: post.featuredImage } : {}),
    datePublished: post.publishDate,
    dateModified: post.updatedAt || post.publishDate,
    author: personRef(),
    publisher: orgRef(),
    isPartOf: { '@id': WEBSITE_ID },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
  };
}

/** Breadcrumbs. Absent sitewide before this. */
export function breadcrumbJsonLd(trail: Array<{ name: string; path: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/**
 * The company a `/stocks/[symbol]` page is about.
 *
 * The original plan for this page called for `FinancialProduct` schema. On
 * closer reading, schema.org's `FinancialProduct` covers things a bank or
 * insurer offers a customer — accounts, loans, deposits — not a
 * publicly-traded equity, and marking a stock page up as one would be
 * structurally wrong in a way Google's own validators can flag. `Corporation`
 * (an `Organization` subtype) carries `tickerSymbol` specifically for this:
 * "The exchange traded instrument associated with a Corporation object." That
 * is the accurate fit, so that's what this emits.
 */
export function corporationJsonLd(company: {
  name: string;
  tickerSymbol: string;
  url?: string;
  description?: string;
}) {
  return {
    '@type': 'Corporation',
    name: company.name,
    tickerSymbol: company.tickerSymbol,
    ...(company.url ? { url: company.url } : {}),
    ...(company.description ? { description: company.description } : {}),
  };
}

/** A glossary entry. `inDefinedTermSet` ties it back to the glossary index
 *  it belongs to, which is what makes the individual pages read as one
 *  reference work rather than a set of disconnected definitions. */
export function definedTermJsonLd(term: { term: string; short: string; path: string }) {
  return {
    '@type': 'DefinedTerm',
    name: term.term,
    description: term.short,
    url: absoluteUrl(term.path),
    inDefinedTermSet: { '@id': `${absoluteUrl('/glossary')}#set` },
  };
}

export function definedTermSetJsonLd(terms: Array<{ term: string; path: string }>) {
  return {
    '@type': 'DefinedTermSet',
    '@id': `${absoluteUrl('/glossary')}#set`,
    name: `${SITE_NAME} Finance Glossary`,
    description: 'Plain-language definitions of the trading and market terms used across WOWS.',
    hasDefinedTerm: terms.map((t) => ({
      '@type': 'DefinedTerm',
      name: t.term,
      url: absoluteUrl(t.path),
    })),
  };
}

/** Wraps nodes in a single `@graph` so they can cross-reference by `@id`.
 *  Separate <script> blocks force Google to guess the nodes are related. */
export function jsonLdGraph(...nodes: Array<Record<string, unknown>>) {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes,
  };
}
