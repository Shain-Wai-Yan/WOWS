import BlogPost from "@/components/BlogPost";
import { Metadata } from "next";

const API_BASE_URL = process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api';

async function getPost(slug: string) {
  try {
    const response = await fetch(`${API_BASE_URL}/wows-blogs?filters[slug][$eq]=${slug}&populate=*`, {
      next: { revalidate: 3600 },
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data.data || data.data.length === 0) return null;
    
    const post = data.data[0];
    const attributes = post.attributes || post;
    
    return {
      title: attributes.title,
      excerpt: attributes.excerpt || attributes.title,
      featuredImage: attributes.featuredImage?.data?.attributes?.url || '/assets/images/og-image.jpg',
    };
  } catch (error) {
    console.error("Error fetching post for metadata:", error);
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);

  if (!post) {
    return {
      title: "Blog Post Not Found",
    };
  }

  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      images: [post.featuredImage],
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
      images: [post.featuredImage],
    },
    alternates: {
      canonical: `/blogs/${slug}`,
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <BlogPost slug={slug} />;
}
