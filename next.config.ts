import type { NextConfig } from "next";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { BUNDLES_DIR, findLibraryBundle } from "./lib/charting-library-manifest.ts";
import { SITE_URL } from "./lib/seo.ts";

const isPreview = process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_ENV === 'development';
const canonical = new URL(SITE_URL);
const canonicalHostPattern = canonical.hostname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The charting library's main bundle, resolved by its content hash at build time.
 *
 * Resolved here rather than at request time on purpose: `public/` is uploaded to
 * the CDN and is not guaranteed to exist inside a serverless function's
 * filesystem, so reading it per request would work locally and return nothing in
 * production. See lib/charting-library-manifest.ts for why the hash is never
 * hard-coded.
 */
function resolveLibraryBundle(): string {
  try {
    return findLibraryBundle(readdirSync(join(__dirname, ...BUNDLES_DIR)));
  } catch {
    // No charting library checked out (a fresh clone, CI without the private
    // repo). The preload is skipped and the chart still works.
    return "";
  }
}

const nextConfig: NextConfig = {
  devIndicators: false,
  env: {
    NEXT_PUBLIC_CL_LIBRARY_BUNDLE: resolveLibraryBundle(),
  },
  // Pin the workspace root to this project so Turbopack resolves node_modules
  // (tailwindcss, etc.) here and never from the parent folder.
  turbopack: {
    root: __dirname,
  },
  typescript: {
    // Type errors now fail the build (type safety enforced).
    ignoreBuildErrors: false
  },
  images: {
    // CMS images are delivered directly by their CDN (see BlogCard). Keeping
    // remote optimization closed prevents arbitrary tenant images from being
    // decoded by this server. Local application assets remain optimized.
    remotePatterns: [],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60,
  },
  async redirects() {
    return [
      ...(!isPreview ? [{
        source: '/:path((?!api(?:/|$)|_next(?:/|$)).*)',
        has: [{ type: 'host' as const, value: `(?!(?:${canonicalHostPattern}|localhost|127\\.0\\.0\\.1|\\[.*)$).+` }],
        destination: `${canonical.origin}/:path`,
        permanent: true,
      }] : []),
      {
        source: '/trade/leaderboard/:traderId',
        destination: '/trader/:traderId',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      // Safari and some password-manager browsers still probe the legacy
      // filenames instead of following Next's generated apple-icon metadata.
      { source: '/apple-touch-icon.png', destination: '/apple-icon.png' },
      { source: '/apple-touch-icon-precomposed.png', destination: '/apple-icon.png' },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          ...(isPreview ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
        ],
      },
      {
        // Files under bundles/ carry a content hash in the filename
        // (library.9fddf5dcc….js), so a given URL can never change meaning and
        // is safe to cache forever. Next serves public/ as `max-age=0,
        // must-revalidate` by default, which put a revalidation round trip for
        // 2.1MB in front of the chart on every single reload.
        //
        // Deliberately scoped to bundles/ — charting_library.standalone.js has
        // no hash in its name, so it must keep revalidating or a library
        // upgrade would never reach a returning visitor.
        source: '/charting_library/bundles/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
};

export default nextConfig;
