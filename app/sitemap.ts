import { MetadataRoute } from 'next';

const API_BASE_URL = process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api';
const SITE_URL = 'https://wows.shainwaiyan.com';

interface BlogPost {
  id: number;
  attributes?: {
    slug: string;
    updatedAt?: string;
  };
  slug?: string;
  updatedAt?: string;
}

/**
 * Only routes a signed-out crawler can actually reach belong here — they must
 * match the `publicRoutes` allowlist in `proxy.ts`. Anything
 * auth-gated (`/trade`, `/watchlist`, `/alerts`, `/settings`) would be served a
 * redirect to `/sign-in`, so listing it advertises a dead end.
 *
 * `/ai-analyst` is the one deliberate exception: it is auth-gated, but it is a
 * headline feature worth a landing entry, and the redirect is a soft one.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/dashboard`,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/markets`,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/crypto-dashboard`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/calendar`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/compare`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/search`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/ai-analyst`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/blogs`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/disclaimer`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  try {
    // Fixed: Changed /blogs to /wows-blogs and fixed fetch syntax
    const response = await fetch(
      `${API_BASE_URL}/wows-blogs?pagination[pageSize]=1000&populate=*`,
      {
        next: { revalidate: 3600 },
      }
    );

    if (response.ok) {
      const data = await response.json();
      const blogPosts = data.data || [];

      blogPosts.forEach((post: BlogPost) => {
        const attributes = post.attributes || post;
        const slug = attributes.slug || `post-${post.id}`;
        const lastModified = attributes.updatedAt
          ? new Date(attributes.updatedAt)
          : new Date();

        routes.push({
          url: `${SITE_URL}/blogs/${slug}`,
          lastModified,
          changeFrequency: 'monthly',
          priority: 0.8,
        });
      });
    } else {
      console.error(
        '[v0] Error fetching blogs for sitemap:',
        response.status,
        response.statusText
      );
    }
  } catch (error) {
    console.error('[v0] Error fetching blogs for sitemap:', error);
  }

  return routes;
}