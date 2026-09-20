/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped Strapi CMS JSON */

/**
 * Strapi blog client.
 *
 * This normaliser existed twice, byte for byte, in `app/api/blogs/route.ts` and
 * `app/api/blogs/[slug]/route.ts` — and the pages then fetched those routes from
 * the browser, so an article's own server render had no access to its text.
 * Living here, it can be called directly from a server component, which is what
 * lets `/blogs/[slug]` ship its body and its BlogPosting JSON-LD in the initial
 * HTML instead of after hydration plus a second round trip.
 *
 * Strapi's shape is version-dependent — v4 nests everything under `attributes`,
 * v5 flattens it, and the field casing varies by model (`Title` vs `title`,
 * `Seo` vs `seo`). Every accessor below tolerates both rather than assuming.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api';
const STRAPI_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

/** Strapi is the slowest thing in an article render; an hour is plenty fresh
 *  for content that is edited by hand. */
const REVALIDATE_SECONDS = 3600;

export interface StrapiPost {
  id: number;
  attributes?: {
    Title?: string;
    title?: string;
    slug: string;
    excerpt?: string;
    content?: string;
    publishDate?: string;
    createdAt?: string;
    updatedAt?: string;
    author?: string;
    category?: string | { name: string };
    categories?:
      | { data: Array<{ attributes?: { name: string }; name?: string }> }
      | Array<string | { name: string }>;
    tags?:
      | { data: Array<{ attributes?: { name: string }; name?: string }> }
      | Array<string | { name: string }>;
    tag?: { name: string };
    featuredImage?: {
      url?: string;
      data?: { attributes?: { url: string } };
      formats?: Record<string, { url: string }>;
    };
    Seo?: Record<string, any>;
    seo?: Record<string, any>;
  };
  [key: string]: any;
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  featuredImage: string;
  featuredImageWidth?: number;
  featuredImageHeight?: number;
  publishDate: string;
  updatedAt?: string;
  author?: string;
  categories?: string[];
  tags?: string[];
  readingTime?: string;
  /** Strapi's own SEO component. Was declared and never read; `getPostBySlug`
   *  callers now use it to override the generated title/description. */
  seo?: Record<string, any>;
}

export const PLACEHOLDER_IMAGE = '/placeholder.svg?height=400&width=600';

function calculateReadingTime(content: string): string {
  if (!content) return '1 min read';
  const wordsPerMinute = 200;
  const textContent = content.replace(/<[^>]*>/g, '');
  const words = textContent.trim().split(/\s+/).length;
  return `${Math.ceil(words / wordsPerMinute)} min read`;
}

/** Pulls `{name}` out of every shape Strapi returns a relation in. */
function extractNames(
  source:
    | { data: Array<{ attributes?: { name: string }; name?: string }> }
    | Array<string | { name: string }>
    | undefined,
): string[] {
  if (!source) return [];

  const list = Array.isArray(source) ? source : source.data;
  if (!Array.isArray(list)) return [];

  return list
    .map((entry: any) => {
      if (typeof entry === 'string') return entry;
      return entry?.attributes?.name ?? entry?.name ?? '';
    })
    .map((name: string) => name.trim())
    .filter(Boolean);
}

function resolveStrapiMediaUrl(url: unknown): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/uploads/')) {
    return `${STRAPI_ORIGIN}${trimmed}`;
  }
  return trimmed;
}

function extractImageUrl(featuredImage: any): string {
  if (!featuredImage) return PLACEHOLDER_IMAGE;

  const direct = resolveStrapiMediaUrl(featuredImage.url);
  if (direct) return direct;

  const nested = resolveStrapiMediaUrl(featuredImage.data?.attributes?.url);
  if (nested) return nested;

  if (featuredImage.formats) {
    for (const format of ['large', 'medium', 'small', 'thumbnail']) {
      const formatted = resolveStrapiMediaUrl(featuredImage.formats[format]?.url);
      if (formatted) return formatted;
    }
  }

  return PLACEHOLDER_IMAGE;
}

function extractImageDimensions(featuredImage: any): { width?: number; height?: number } {
  if (!featuredImage) return {};
  const raw = featuredImage.data?.attributes || featuredImage;
  const width = raw?.width ?? featuredImage?.width;
  const height = raw?.height ?? featuredImage?.height;
  return {
    width: typeof width === 'number' && width > 0 ? width : undefined,
    height: typeof height === 'number' && height > 0 ? height : undefined,
  };
}

export function transformPostData(strapiPost: StrapiPost): BlogPost | null {
  try {
    const data = strapiPost.attributes || strapiPost;

    const categories = extractNames(data.categories);
    // Some entries use a singular `category` string or object instead.
    if (categories.length === 0 && data.category) {
      const single = typeof data.category === 'string' ? data.category : data.category.name;
      if (single) categories.push(single.trim());
    }

    const tags = extractNames(data.tags);
    if (tags.length === 0 && data.tag?.name) tags.push(data.tag.name.trim());

    const content = data.content || '';
    const imgDimensions = extractImageDimensions(data.featuredImage);

    return {
      id: strapiPost.id,
      title: data.Title || data.title || 'Untitled Post',
      slug: data.slug || `post-${strapiPost.id}`,
      excerpt: data.excerpt || '',
      content,
      featuredImage: extractImageUrl(data.featuredImage),
      featuredImageWidth: imgDimensions.width,
      featuredImageHeight: imgDimensions.height,
      publishDate: data.publishDate || data.createdAt || new Date().toISOString(),
      updatedAt: data.updatedAt,
      author: data.author || undefined,
      categories,
      tags,
      readingTime: calculateReadingTime(content),
      seo: data.Seo || data.seo || {},
    };
  } catch (error) {
    console.error('[blog] Failed to transform post data:', error);
    return null;
  }
}

async function fetchStrapi(endpoint: string): Promise<any | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: REVALIDATE_SECONDS },
    });

    if (!response.ok) {
      console.error(`[blog] Strapi ${response.status} for ${endpoint}`);
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error(`[blog] Strapi request failed for ${endpoint}:`, error);
    return null;
  }
}

export interface ListPostsResult {
  posts: BlogPost[];
  total: number;
  pageCount: number;
}

export async function listPosts(page = 1, pageSize = 100): Promise<ListPostsResult> {
  const data = await fetchStrapi(
    `/wows-blogs?pagination[page]=${page}&pagination[pageSize]=${pageSize}&populate=*&sort=publishDate:desc`,
  );

  if (!data) return { posts: [], total: 0, pageCount: 1 };

  const posts = (data.data || [])
    .map(transformPostData)
    .filter((post: BlogPost | null): post is BlogPost => post !== null);

  return {
    posts,
    total: data.meta?.pagination?.total ?? posts.length,
    pageCount: data.meta?.pagination?.pageCount ?? 1,
  };
}

export async function getPostBySlug(slug: string): Promise<BlogPost | null> {
  const data = await fetchStrapi(
    `/wows-blogs?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=*`,
  );

  if (!data?.data?.length) return null;

  return transformPostData(data.data[0]);
}

/** Slug + last-modified only, for the sitemap. */
export async function listBlogSlugs(): Promise<Array<{ slug: string; updatedAt?: string }>> {
  const data = await fetchStrapi(
    '/wows-blogs?pagination[pageSize]=1000&fields[0]=slug&fields[1]=updatedAt&sort=publishDate:desc',
  );

  if (!data?.data) return [];

  return data.data
    .map((post: StrapiPost) => {
      const attributes = post.attributes || post;
      return attributes.slug ? { slug: attributes.slug, updatedAt: attributes.updatedAt } : null;
    })
    .filter(Boolean) as Array<{ slug: string; updatedAt?: string }>;
}
