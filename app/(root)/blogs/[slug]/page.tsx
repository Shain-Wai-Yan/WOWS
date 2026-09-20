import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BlogPost from "@/components/BlogPost";
import { getPostBySlug, listBlogSlugs, listPosts } from "@/lib/blog";
import { buildMetadata, PERSON } from "@/lib/seo";

/** Strapi is the slow part of this render and posts change by hand. */
export const revalidate = 3600;

/**
 * Pre-render the posts that exist at build time; anything published afterwards
 * is rendered on first request and then cached (`dynamicParams` defaults to
 * true). Without this every article was rendered per request behind the
 * `(root)` layout's `force-dynamic`.
 */
export async function generateStaticParams() {
  const posts = await listBlogSlugs();
  return posts.map((post) => ({ slug: post.slug }));
}

/** Strapi's own SEO component, when the author filled it in, wins over the
 *  values derived from the post body. It was declared on the type and never
 *  read until now. */
function seoOverrides(seo: Record<string, unknown> | undefined) {
  const title = typeof seo?.metaTitle === "string" ? seo.metaTitle : undefined;
  const description =
    typeof seo?.metaDescription === "string" ? seo.metaDescription : undefined;
  return { title, description };
}

function plainText(html: string, limit = 160): string {
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  // Calling notFound() HERE, rather than returning "not found" metadata and
  // leaving the 404 to the page body below, is load-bearing. `app/(root)/
  // loading.tsx` wraps every route in this group in an implicit Suspense
  // boundary, so once the page component's own `await getPostBySlug()`
  // suspends, Next has already streamed the loading fallback — with a 200
  // status line already committed — before that fetch resolves and the page
  // discovers the post doesn't exist. Every unknown slug shipped as HTTP 200.
  //
  // `generateMetadata` runs to completion before Next decides how to stream
  // the response at all, so calling `notFound()` from here sets the real
  // status before any byte is sent. The page component keeps its own check as
  // a defensive fallback, not as the mechanism.
  if (!post) notFound();

  const overrides = seoOverrides(post.seo);
  const description =
    overrides.description || post.excerpt?.trim() || plainText(post.content);

  return buildMetadata({
    title: overrides.title || post.title,
    description,
    path: `/blogs/${post.slug}`,
    image: post.featuredImage,
    imageAlt: post.title,
    type: "article",
    publishedTime: post.publishDate,
    modifiedTime: post.updatedAt,
    authors: [post.author || PERSON.name],
    keywords: post.tags?.length ? post.tags : undefined,
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  // Previously any unknown slug returned HTTP 200 with a client-side "not
  // found" message — a soft 404, which Google treats as a quality problem
  // across the whole section rather than a missing page.
  if (!post) notFound();

  // Neighbours for prev/next. Same cached Strapi call the listing uses, so this
  // costs nothing extra.
  const { posts } = await listPosts();
  const index = posts.findIndex((entry) => entry.slug === slug);
  const pick = (entry: (typeof posts)[number] | undefined) =>
    entry
      ? {
          slug: entry.slug,
          title: entry.title,
          excerpt: entry.excerpt,
          featuredImage: entry.featuredImage,
          featuredImageWidth: entry.featuredImageWidth,
          featuredImageHeight: entry.featuredImageHeight,
          categories: entry.categories,
          publishDate: entry.publishDate,
          readingTime: entry.readingTime,
        }
      : null;

  return (
    <BlogPost
      post={post}
      // `posts` is sorted newest first, so the *next* item in the array is the
      // older article — which reads as "previous" to someone working backwards.
      previous={index >= 0 ? pick(posts[index + 1]) : null}
      next={index > 0 ? pick(posts[index - 1]) : null}
    />
  );
}
