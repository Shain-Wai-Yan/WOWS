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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/crypto-dashboard`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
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