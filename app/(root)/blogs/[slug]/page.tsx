'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ArrowLeft, Calendar, Clock, User, AlertCircle } from 'lucide-react';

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

// Enhanced HTML sanitization and styling - Remove inline colors and apply theme
function sanitizeAndRenderHTML(html: string): string {
  if (typeof document === 'undefined') return html;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // Remove inline color styles from all elements to prevent black-on-black text
    const allElements = doc.querySelectorAll('*');
    allElements.forEach((el) => {
      const style = el.getAttribute('style') || '';
      // Remove color properties but keep other styles
      const cleanedStyle = style
        .split(';')
        .filter(rule => !rule.includes('color:') && rule.trim())
        .join(';');
      
      if (cleanedStyle.trim()) {
        el.setAttribute('style', cleanedStyle);
      } else {
        el.removeAttribute('style');
      }
    });

    // Style all paragraphs and spans
    doc.querySelectorAll('p').forEach((p) => {
      p.className = 'text-gray-300 leading-relaxed mb-4 text-base';
    });

    doc.querySelectorAll('span').forEach((span) => {
      span.className = 'text-gray-300';
    });

    // Style all headings
    doc.querySelectorAll('h1').forEach((h) => {
      h.className = 'text-4xl font-bold text-gray-100 mt-8 mb-4 text-balance';
    });

    doc.querySelectorAll('h2').forEach((h) => {
      h.className = 'text-3xl font-bold text-gray-100 mt-8 mb-4';
    });

    doc.querySelectorAll('h3').forEach((h) => {
      h.className = 'text-2xl font-bold text-gray-100 mt-6 mb-3';
    });

    doc.querySelectorAll('h4').forEach((h) => {
      h.className = 'text-xl font-bold text-gray-100 mt-5 mb-2';
    });

    // Style lists
    doc.querySelectorAll('ul, ol').forEach((list) => {
      list.className = 'my-4 ml-6 space-y-2';
    });

    doc.querySelectorAll('li').forEach((li) => {
      li.className = 'text-gray-300 leading-relaxed';
    });

    // Style blockquotes
    doc.querySelectorAll('blockquote').forEach((bq) => {
      bq.className =
        'border-l-4 border-yellow-500 pl-4 py-2 my-4 italic text-gray-300 bg-gray-800/30 rounded';
    });

    // Style code blocks
    doc.querySelectorAll('code').forEach((code) => {
      if (!code.parentElement?.tagName.toLowerCase().includes('pre')) {
        code.className = 'bg-gray-800 text-yellow-400 px-2 py-1 rounded text-sm font-mono';
      }
    });

    doc.querySelectorAll('pre').forEach((pre) => {
      pre.className = 'bg-gray-900 border border-gray-700 p-4 rounded-lg overflow-x-auto my-4';
      pre.style.whiteSpace = 'pre-wrap';
      pre.style.wordWrap = 'break-word';
    });

    // Style links with proper styling
    doc.querySelectorAll('a').forEach((a) => {
      a.className = 'text-yellow-400 hover:text-yellow-300 underline transition-colors';
      a.rel = 'nofollow noopener noreferrer';
      if (!a.hasAttribute('target')) {
        a.target = '_blank';
      }
    });

    // Style images
    doc.querySelectorAll('img').forEach((img) => {
      img.className = 'max-w-full h-auto rounded-lg my-6 border border-gray-700';
      img.loading = 'lazy';
      img.alt = img.alt || 'Blog content image';
      
      // Add fallback for failed images
      img.onerror = function() {
        this.style.display = 'none';
        const placeholder = document.createElement('div');
        placeholder.className = 'bg-gray-800 rounded-lg border border-gray-700 h-96 flex items-center justify-center my-6';
        placeholder.textContent = '📸 Image not available';
        this.parentElement?.replaceChild(placeholder, this);
      };
    });

    // Style tables
    doc.querySelectorAll('table').forEach((table) => {
      table.className = 'w-full border-collapse my-4';
    });

    doc.querySelectorAll('th, td').forEach((cell) => {
      cell.className = 'border border-gray-700 px-3 py-2 text-left text-gray-300';
    });

    doc.querySelectorAll('th').forEach((th) => {
      th.className = 'bg-gray-800 text-yellow-400 font-bold border border-gray-700 px-3 py-2';
    });

    // Style strong and em tags
    doc.querySelectorAll('strong, b').forEach((tag) => {
      tag.className = 'font-bold text-gray-100';
    });

    doc.querySelectorAll('em, i').forEach((tag) => {
      tag.className = 'italic text-gray-300';
    });

    return doc.body.innerHTML;
  } catch (error) {
    console.error('[v0] HTML parsing error:', error);
    return html;
  }
}

export default function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [post, setPost] = useState<BlogPost | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadPost = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/blogs/${slug}`);

        if (!response.ok) {
          throw new Error('Blog post not found');
        }

        const data = await response.json();
        setPost(data.post);
      } catch (err) {
        console.error('[v0] Error loading post:', err);
        setError('Failed to load blog post');
      } finally {
        setIsLoading(false);
      }
    };

    loadPost();
  }, [slug]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 flex items-center justify-center">
        <div className="text-center">
          <Spinner className="w-8 h-8 text-yellow-500 mx-auto mb-3" />
          <p className="text-gray-400">Loading article...</p>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100">
        <div className="max-w-4xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
          <div className="text-center py-12">
            <div className="flex justify-center mb-4">
              <AlertCircle className="w-12 h-12 text-red-400" />
            </div>
            <p className="text-red-400 text-lg mb-6">{error || 'Blog post not found'}</p>
            <Link href="/blogs">
              <Button className="gap-2 bg-yellow-500 text-gray-900 hover:bg-yellow-600">
                <ArrowLeft className="w-4 h-4" />
                Back to Articles
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const formattedDate = new Date(post.publishDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const updatedDate = post.updatedAt
    ? new Date(post.updatedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  const sanitizedContent = sanitizeAndRenderHTML(post.content);

  // Generate JSON-LD structured data for better SEO
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt || post.title,
    image: post.featuredImage,
    datePublished: post.publishDate,
    dateModified: post.updatedAt || post.publishDate,
    author: {
      '@type': 'Person',
      name: post.author || 'Stock Analyzer',
    },
    publisher: {
      '@type': 'Organization',
      name: 'WOWS Stock Analyzer',
      logo: {
        '@type': 'ImageObject',
        url: 'https://wows-stock-analyzer.vercel.app/logo.png',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://wows-stock-analyzer.vercel.app/blogs/${post.slug}`,
    },
  };

  return (
    <>
      {/* JSON-LD for SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="min-h-screen bg-gray-950 text-gray-100">
        {/* Sticky Header */}
        <div className="bg-gradient-to-br from-gray-900/60 to-gray-900/30 border-b border-gray-700/50 backdrop-blur-sm sticky top-0 z-40">
          <div className="max-w-4xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
            <Link href="/blogs">
              <Button
                variant="outline"
                size="sm"
                className="gap-2 bg-gray-800 border-gray-700 text-gray-300 hover:bg-gray-700 hover:text-gray-100"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Articles
              </Button>
            </Link>
          </div>
        </div>

        {/* Main Content */}
        <div className="max-w-4xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
          {/* Title and Meta */}
          <article className="mb-12">
            {/* Categories */}
            {post.categories && post.categories.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {post.categories.map((category) => (
                  <Badge
                    key={category}
                    className="bg-yellow-500/90 text-gray-900 hover:bg-yellow-500"
                  >
                    {category}
                  </Badge>
                ))}
              </div>
            )}

            {/* Title - H1 for SEO */}
            <h1 className="text-4xl md:text-5xl font-bold text-gray-100 mb-6 text-balance">
              {post.title}
            </h1>

            {/* Meta Info */}
            <div className="flex flex-col gap-4 text-sm text-gray-400 border-t border-b border-gray-700/50 py-4 mb-8">
              <div className="flex flex-wrap gap-6">
                {post.author && (
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-yellow-500" />
                    <span>{post.author}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-yellow-500" />
                  <time dateTime={post.publishDate}>Published on {formattedDate}</time>
                </div>

                {updatedDate && (
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-yellow-500" />
                    <time dateTime={post.updatedAt}>Updated {updatedDate}</time>
                  </div>
                )}

                {post.readingTime && (
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-yellow-500" />
                    <span>{post.readingTime}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Excerpt */}
            {post.excerpt && (
              <p className="text-lg text-gray-300 mb-8 italic leading-relaxed">
                {post.excerpt}
              </p>
            )}

            {/* Article Content - Full HTML Rendering */}
            <div
              className="prose prose-invert max-w-none mb-12 text-gray-300 space-y-4"
              dangerouslySetInnerHTML={{ __html: sanitizedContent }}
            />

            {/* Tags */}
            {post.tags && post.tags.length > 0 && (
              <div className="mb-8 pt-8 border-t border-gray-700/50">
                <h2 className="text-sm font-semibold text-gray-400 mb-3">Tags</h2>
                <div className="flex flex-wrap gap-2">
                  {post.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="bg-gray-800/50 text-gray-300 hover:bg-gray-800 hover:text-yellow-400"
                    >
                      #{tag}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </article>

          {/* Back to Articles */}
          <div className="pt-8 border-t border-gray-700/50">
            <Link href="/blogs">
              <Button className="gap-2 bg-yellow-500 text-gray-900 hover:bg-yellow-600">
                <ArrowLeft className="w-4 h-4" />
                Back to Articles
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
