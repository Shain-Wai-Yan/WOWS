import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/**
 * `Disallow` here means "never fetch this", which is a blunter instrument than
 * it looks. Only paths that should not be crawled *at all* belong in this list.
 *
 * Anything that should merely stay out of the index uses `robots: { index:
 * false }` in its page metadata instead. A crawler has to fetch a page to see
 * that tag, so disallowing a page you also marked `noindex` guarantees Google
 * never learns about the `noindex` and can keep a URL-only entry in the index
 * indefinitely. The two mechanisms do not stack, and picking the wrong one is
 * how pages get stuck.
 *
 * `/_next/` and `/static/` used to be here. `/_next/` holds the CSS and JS
 * Google needs in order to render the page it is judging, so blocking it
 * degrades how the whole site is evaluated for no privacy benefit at all.
 * `/static/` never existed.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          // Data endpoints. Nothing here renders as a page.
          '/api/',
          // Auth surfaces — no content, and every crawl of them is wasted.
          '/sign-in',
          '/sign-up',
          // Per-user, and unreachable without a session anyway.
          '/settings',
          // One URL per subscriber: an unbounded token space.
          '/unsubscribe',
          // Result pages are an unbounded, low-value URL space. The /search
          // landing page itself stays crawlable.
          '/search?',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
