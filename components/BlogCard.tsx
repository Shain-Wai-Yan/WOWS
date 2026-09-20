'use client';

import Link from 'next/link';
import Image from 'next/image';

interface BlogCardProps {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  featuredImage: string;
  featuredImageWidth?: number;
  featuredImageHeight?: number;
  publishDate: string;
  author: string;
  categories: string[];
  tags: string[];
  readingTime: string;
}

function formatCardDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function BlogCard({
  slug,
  title,
  featuredImage,
  featuredImageWidth,
  featuredImageHeight,
  publishDate,
  categories,
}: BlogCardProps) {
  const displayDate = formatCardDate(publishDate);
  const primaryCategory = categories?.[0];

  return (
    <Link href={`/blogs/${slug}`} className="group block focus-visible:outline-none">
      <article className="flex flex-col">
        {/* Full-size Thumbnail without cropping, no hover scale */}
        <div className="relative w-full overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-sm">
          <Image
            src={featuredImage}
            unoptimized={/^https?:\/\//i.test(featuredImage)}
            alt={title}
            width={featuredImageWidth || 1200}
            height={featuredImageHeight || 800}
            className="w-full h-auto block"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          />
          {primaryCategory && (
            <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none sm:bottom-3 sm:left-3">
              <span className="inline-block rounded-md bg-black/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md backdrop-blur-md border border-white/10 sm:text-[11px]">
                {primaryCategory}
              </span>
            </div>
          )}
        </div>

        {/* Text Details beneath thumbnail */}
        <div className="mt-3.5 flex flex-col sm:mt-4">
          <h3 className="line-clamp-2 text-base font-bold leading-snug text-foreground transition-colors group-hover:text-accent-ink sm:text-lg">
            {title}
          </h3>
          {displayDate && (
            <time
              dateTime={publishDate}
              className="mt-1.5 text-xs font-medium text-muted-foreground sm:mt-2 sm:text-sm"
            >
              {displayDate}
            </time>
          )}
        </div>
      </article>
    </Link>
  );
}
