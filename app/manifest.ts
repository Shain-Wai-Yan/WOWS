import type { MetadataRoute } from 'next';
import { DEFAULT_DESCRIPTION, SITE_LEGAL_NAME, SITE_NAME } from '@/lib/seo';

/**
 * Web app manifest. There was none at all before, so Android had no install
 * prompt, no maskable icon and no name to show on a home screen.
 *
 * `background_color` and `theme_color` match `--surface-0` in the dark theme,
 * which is what the app opens in unless the OS says otherwise — same values as
 * the `themeColor` viewport entry in the root layout.
 *
 * Served at `/manifest.webmanifest`. `tests/proxy-matcher.test.mts` already
 * knows about that path and asserts the route gate does not swallow it.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_LEGAL_NAME,
    short_name: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0A0B0E',
    theme_color: '#0A0B0E',
    categories: ['finance', 'business', 'education'],
    icons: [
      {
        src: '/assets/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/assets/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/assets/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
