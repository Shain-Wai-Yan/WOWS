import { NextRequest, NextResponse } from 'next/server';
import { getPostBySlug } from '@/lib/blog';

/** Thin wrapper over `lib/blog`. See the note in `../route.ts`. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  if (!slug) {
    return NextResponse.json({ error: 'Slug is required' }, { status: 400 });
  }

  const post = await getPostBySlug(slug);

  if (!post) {
    return NextResponse.json({ error: 'Blog post not found' }, { status: 404 });
  }

  return NextResponse.json({ post });
}
