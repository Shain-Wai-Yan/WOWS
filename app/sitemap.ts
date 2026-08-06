import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo';
import { listBlogSlugs } from '@/lib/blog';

/** Re-fetch the Strapi index at most hourly rather than on every crawler hit. */
export const revalidate = 3600;

/**
 * Only routes a signed-out crawler actually receives a 200 for belong here.
 *
 * `/ai-analyst` used to be listed as a "headline feature worth a landing entry"
 * despite being auth-gated. It answered `307 → /sign-in` for every crawler,
 * which is a soft 404: the entry advertised a dead end and spent crawl budget
 * doing it. It earns its place back in Phase 4, once it serves real marketing
 * content to signed-out visitors the way `/` already does.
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
  '/markets',
  '/crypto-dashboard',
  '/calendar',
  '/compare',
  '/stocks',
  '/search',
  '/blogs',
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

  return routes;
}
