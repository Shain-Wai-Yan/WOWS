export interface BlogPage<T> {
  featured: T | null;
  items: T[];
  page: number;
  totalPages: number;
}

/**
 * Paginates the editorial grid while reserving the first result for the hero.
 * The reservation applies to every page so the page boundary never moves.
 */
export function paginateBlogPosts<T>(
  posts: readonly T[],
  requestedPage: number,
  pageSize: number,
  searchActive: boolean,
): BlogPage<T> {
  const featured = !searchActive ? posts[0] ?? null : null;
  const gridPosts = featured ? posts.slice(1) : posts.slice();
  const totalPages = Math.max(1, Math.ceil(gridPosts.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);

  return {
    featured: page === 1 ? featured : null,
    items: gridPosts.slice((page - 1) * pageSize, page * pageSize),
    page,
    totalPages,
  };
}
