import { NextRequest, NextResponse } from 'next/server';
import { listPosts } from '@/lib/blog';

/**
 * Thin wrapper over `lib/blog`. The Strapi normaliser used to live here in full
 * and be duplicated byte-for-byte in `[slug]/route.ts`; both copies now share
 * the one in `lib/blog.ts`, which server components can also call directly.
 *
 * This route still exists for client-side pagination and filtering on /blogs.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const page = Number(searchParams.get('page')) || 1;
  const pageSize = Number(searchParams.get('pageSize')) || 100;

  const result = await listPosts(page, pageSize);

  return NextResponse.json(result);
}
