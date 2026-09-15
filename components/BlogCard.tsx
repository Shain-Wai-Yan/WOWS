'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';

interface BlogCardProps {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  featuredImage: string;
  publishDate: string;
  author: string;
  categories: string[];
  tags: string[];
  readingTime: string;
}

export default function BlogCard({
  slug,
  title,
  excerpt,
  featuredImage,
  publishDate,
  author,
  categories,
  tags,
  readingTime,
}: BlogCardProps) {
  const displayDate = new Date(publishDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <Link href={`/blogs/${slug}`}>
      <article className="group h-full rounded-lg border border-line overflow-hidden bg-gradient-to-br from-gray-900/50 to-gray-900/30 hover:border-yellow-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-yellow-500/10 flex flex-col hover:-translate-y-1">
        {/* Image Container */}
        <div className="relative h-48 w-full overflow-hidden bg-gray-800">
          <Image
            src={featuredImage}
            unoptimized={/^https?:\/\//i.test(featuredImage)}
            alt={title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
          {categories.length > 0 && (
            <div className="absolute top-3 left-3 z-10">
              <Badge className="bg-yellow-500/90 text-gray-900 hover:bg-yellow-500 text-xs font-semibold">
                {categories[0]}
              </Badge>
            </div>
          )}
        </div>

        {/* Content Container */}
        <div className="flex flex-col flex-1 p-5">
          {/* Title */}
          <h3 className="text-lg font-bold text-gray-100 group-hover:text-accent-ink transition-colors line-clamp-2 mb-2">
            {title}
          </h3>

          {/* Excerpt */}
          <p className="text-sm text-gray-400 line-clamp-3 mb-4 flex-1">
            {excerpt || 'No excerpt available'}
          </p>

          {/* Meta Info */}
          <div className="space-y-3 border-t border-line/50 pt-4">
            {/* Author and Date */}
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>{author}</span>
              <span>{displayDate}</span>
            </div>

            {/* Reading Time */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-400">{readingTime}</span>
            </div>

            {/* Tags */}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tags.slice(0, 2).map((tag, idx) => (
                  <Badge
                    key={idx}
                    variant="secondary"
                    className="text-xs bg-gray-800/50 text-gray-300 hover:bg-gray-800 hover:text-accent-ink transition-colors"
                  >
                    #{tag}
                  </Badge>
                ))}
                {tags.length > 2 && (
                  <Badge variant="secondary" className="text-xs bg-gray-800/50 text-gray-400">
                    +{tags.length - 2}
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
      </article>
    </Link>
  );
}
