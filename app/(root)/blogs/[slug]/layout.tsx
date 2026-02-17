export const generateMetadata = async (props: {
  params: Promise<{ slug: string }>;
}) => {
  const params = await props.params;
  
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api'}/blogs?filters[slug][$eq]=${params.slug}&populate=*`,
      { next: { revalidate: 3600 } }
    );
    
    if (!res.ok) {
      return {
        title: 'Blog - WOWS Stock Analyzer',
        description: 'Read insights about stock trading and market analysis',
      };
    }

    const data = await res.json();
    const post = data.data?.[0];

    if (!post) {
      return {
        title: 'Blog - WOWS Stock Analyzer',
        description: 'Read insights about stock trading and market analysis',
      };
    }

    const attributes = post.attributes || post;
    const title = attributes.Title || attributes.title || 'Blog Post';
    const excerpt = attributes.excerpt || 'Read this insightful article';
    const content = attributes.content || '';
    const slug = attributes.slug;
    
    // Strip HTML from excerpt for meta
    const plainExcerpt = excerpt.replace(/<[^>]*>/g, '').substring(0, 160);

    return {
      title: `${title} | WOWS Stock Analyzer`,
      description: plainExcerpt,
      keywords: [
        'stock analyzer',
        'market dashboard',
        'trading insights',
        attributes.category || 'finance',
      ].filter(Boolean),
      openGraph: {
        title: title,
        description: plainExcerpt,
        type: 'article',
        url: `https://wows-stock-analyzer.vercel.app/blogs/${slug}`,
        images: [
          {
            url: attributes.featuredImage?.url || '/og-image.jpg',
            width: 1200,
            height: 630,
            alt: title,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: title,
        description: plainExcerpt,
        images: [attributes.featuredImage?.url || '/og-image.jpg'],
      },
      robots: {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          'max-snippet': -1,
          'max-image-preview': 'large',
          'max-video-preview': -1,
        },
      },
      alternates: {
        canonical: `https://wows-stock-analyzer.vercel.app/blogs/${slug}`,
      },
    };
  } catch (error) {
    console.error('[v0] Error generating metadata:', error);
    return {
      title: 'Blog - WOWS Stock Analyzer',
      description: 'Read insights about stock trading and market analysis',
    };
  }
};

const Layout = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

export default Layout;
