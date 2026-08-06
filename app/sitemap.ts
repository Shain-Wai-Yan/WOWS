import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo';
import { listBlogSlugs } from '@/lib/blog';
import { SYMBOL_UNIVERSE } from '@/lib/seo/symbol-universe';
import { CURATED_PAIRS } from '@/lib/seo/compare-pairs';
import { MOVER_CATEGORIES } from '@/lib/markets/screener';
import { GLOSSARY_TERMS } from '@/lib/glossary';

/** Re-fetch the Strapi index at most hourly rather than on every crawler hit. */
export const revalidate = 3600;

/**
 * Only routes a signed-out crawler actually receives a 200 for belong here.
 *
 * `/ai-analyst` and `/watchlist` now branch on session — a signed-out
 * crawler gets real marketing content at both, the same way it always has at
 * `/`, so both belong here now. They used to redirect every crawler to
 * `/sign-in`, which is a soft 404: the entry advertised a dead end and spent
 * crawl budget doing it.
 *
 * `lastModified` is deliberately absent from the static routes. It was
 * `new Date()` on every entry, so each fetch claimed the entire site had
 * changed that second — which trains Google to stop trusting the field
 * altogether. Google's guidance is to omit it unless the value is accurate, so
 * only blog posts (which have a real `updatedAt`) carry one.
 *
 * `priority` and `changeFrequency` are gone for the same reason: Google has
 * said for years that it ignores both, and they were pure noise here.
 */
const STATIC_ROUTES = [
  '/',
  '/dashboard',
  // Not `/markets` — that path 308s to `/markets/gainers` now that each tab
  // is its own indexable route, and a sitemap entry should be the thing
  // Google lands on, not a redirect to it.
  '/crypto-dashboard',
  '/calendar',
  '/compare',
  '/stocks',
  '/search',
  '/blogs',
  '/about',
  '/data-sources',
  '/paper-trading',
  '/price-alerts',
  '/charts',
  '/glossary',
  '/ai-analyst',
  '/watchlist',
  '/disclaimer',
  '/terms',
  '/privacy',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = STATIC_ROUTES.map((path) => ({
    url: absoluteUrl(path),
  }));

  const posts = await listBlogSlugs();

  for (const post of posts) {
    routes.push({
      url: absoluteUrl(`/blogs/${post.slug}`),
      ...(post.updatedAt ? { lastModified: new Date(post.updatedAt) } : {}),
    });
  }

  // The curated symbol and comparison-pair universes — see
  // lib/seo/symbol-universe.ts and lib/seo/compare-pairs.ts for why these are
  // a verified few hundred entries rather than every ticker Yahoo/Finnhub can
  // resolve. Combined with the routes above this is a few hundred URLs total,
  // nowhere near the 50,000-per-sitemap limit, so there is no need to split
  // this into a sitemap index the way a much larger universe would require.
  for (const symbol of SYMBOL_UNIVERSE) {
    routes.push({ url: absoluteUrl(`/stocks/${symbol}`) });
  }

  for (const pair of CURATED_PAIRS) {
    routes.push({ url: absoluteUrl(`/compare/${pair}`) });
  }

  for (const tab of MOVER_CATEGORIES) {
    routes.push({ url: absoluteUrl(`/markets/${tab}`) });
  }

  for (const term of GLOSSARY_TERMS) {
    routes.push({ url: absoluteUrl(`/glossary/${term.slug}`) });
  }

  return routes;
}
