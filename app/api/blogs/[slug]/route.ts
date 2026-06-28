/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped Strapi CMS JSON */
import { NextRequest, NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api';

interface StrapiPost {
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
    categories?: {
      data: Array<{ attributes?: { name: string }; name?: string }>;
    } | Array<string | { name: string }>;
    tags?: {
      data: Array<{ attributes?: { name: string }; name?: string }>;
    } | Array<string | { name: string }>;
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

interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  featuredImage: string;
  publishDate: string;
  updatedAt?: string;
  author?: string;
  categories?: string[];
  tags?: string[];
  readingTime?: string;
  seo?: Record<string, any>;
}

function calculateReadingTime(content: string): string {
  if (!content) return '1 min read';
  const wordsPerMinute = 200;
  const textContent = content.replace(/<[^>]*>/g, '');
  const words = textContent.trim().split(/\s+/).length;
  return `${Math.ceil(words / wordsPerMinute)} min read`;
}

function transformPostData(strapiPost: StrapiPost): BlogPost | null {
  try {
    const data = strapiPost.attributes || strapiPost;

    const title = data.Title || data.title || 'Untitled Post';
    const slug = data.slug || `post-${strapiPost.id}`;
    const excerpt = data.excerpt || '';
    const publishDate = data.publishDate || data.createdAt || new Date().toISOString();
    const updatedAt = data.updatedAt;
    const author = data.author || 'Stock Analyzer';
    const content = data.content || '';

    // Extract featured image URL
    let featuredImageUrl = '/placeholder.svg?height=400&width=600';
    if (data.featuredImage) {
      if (data.featuredImage.url) {
        featuredImageUrl = data.featuredImage.url;
      } else if (data.featuredImage.data?.attributes?.url) {
        featuredImageUrl = data.featuredImage.data.attributes.url;
      } else if (data.featuredImage.formats) {
        const formats = ['large', 'medium', 'small', 'thumbnail'];
        for (const format of formats) {
          if (data.featuredImage.formats[format]?.url) {
            featuredImageUrl = data.featuredImage.formats[format].url;
            break;
          }
        }
      }
    }

    // Extract categories
    const postCategories: string[] = [];
    if (data.categories?.data && Array.isArray(data.categories.data)) {
      data.categories.data.forEach((cat: any) => {
        if (cat.attributes?.name) {
          postCategories.push(cat.attributes.name.trim());
        }
      });
    } else if (data.category && typeof data.category === 'object' && data.category.name) {
      postCategories.push(data.category.name.trim());
    } else if (data.category && typeof data.category === 'string') {
      postCategories.push(data.category.trim());
    } else if (data.categories && Array.isArray(data.categories)) {
      data.categories.forEach((cat: any) => {
        if (typeof cat === 'string') {
          postCategories.push(cat.trim());
        } else if (cat && cat.name) {
          postCategories.push(cat.name.trim());
        }
      });
    }

    // Extract tags
    const postTags: string[] = [];
    if (data.tags?.data && Array.isArray(data.tags.data)) {
      data.tags.data.forEach((tag: any) => {
        if (tag.attributes?.name) {
          postTags.push(tag.attributes.name.trim());
        }
      });
    } else if (data.tags && Array.isArray(data.tags)) {
      data.tags.forEach((tag: any) => {
        if (typeof tag === 'string') {
          postTags.push(tag.trim());
        } else if (tag && tag.name) {
          postTags.push(tag.name.trim());
        }
      });
    } else if (data.tag && typeof data.tag === 'object' && data.tag.name) {
      postTags.push(data.tag.name.trim());
    }

    return {
      id: strapiPost.id,
      title,
      slug,
      excerpt,
      content,
      featuredImage: featuredImageUrl,
      publishDate,
      updatedAt,
      author,
      categories: postCategories,
      tags: postTags,
      readingTime: calculateReadingTime(content),
      seo: data.Seo || data.seo || {},
    };
  } catch (error) {
    console.error('[v0] Error transforming post data:', error);
    return null;
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;

    if (!slug) {
      return NextResponse.json(
        { error: 'Slug is required' },
        { status: 400 }
      );
    }

    const endpoint = `/wows-blogs?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=*`;
    const url = `${API_BASE_URL}${endpoint}`;

    console.log('[v0] Fetching blog post from:', url);

    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      console.error('[v0] API error:', response.status, response.statusText);
      return NextResponse.json(
        { error: 'Blog post not found' },
        { status: 404 }
      );
    }

    const data = await response.json();

    if (!data.data || data.data.length === 0) {
      return NextResponse.json(
        { error: 'Blog post not found' },
        { status: 404 }
      );
    }

    const post = transformPostData(data.data[0]);

    if (!post) {
      return NextResponse.json(
        { error: 'Failed to process blog post' },
        { status: 500 }
      );
    }

    return NextResponse.json({ post });
  } catch (error) {
    console.error('[v0] Error in blog post API:', error);
    return NextResponse.json(
      { error: 'Failed to fetch blog post' },
      { status: 500 }
    );
  }
}
