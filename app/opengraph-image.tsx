import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_DESCRIPTION, SITE_NAME, CANONICAL_HOST } from '@/lib/seo';

/**
 * Default social-share card, generated at build time rather than shipped as a
 * static file.
 *
 * The image it replaces — `public/assets/images/og-image.jpg` — was
 * 2000×1414 (a 1.41:1 "document" ratio) at 491KB. Every consumer that matters
 * — Facebook, X/Twitter, LinkedIn, Slack, iMessage — crops OG images to 1.91:1,
 * so that file was never displayed as authored; it was always cropped
 * unpredictably depending on which edge each platform trims. It was also
 * referenced under a second, nonexistent path (`/og-image.jpg` instead of
 * `/assets/images/og-image.jpg`) in the blog metadata this branch deleted, so
 * some of those cards were broken outright.
 *
 * `opengraph-image.tsx` at the app root is a Next.js file convention: any page
 * without its own `image` in `buildMetadata` falls back to this automatically,
 * and Next wires up the correct `<meta property="og:image">` (and, absent a
 * sibling `twitter-image.tsx`, the Twitter card too) on its own. A route that
 * needs a different card — a blog post with a featured image, a symbol page —
 * passes `image` explicitly and this file is never consulted for it.
 */
export const runtime = 'nodejs';
export const alt = SITE_NAME;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const GOLD_FROM = '#FDD458';
const GOLD_TO = '#F0BE3C';
const BACKGROUND = '#0A0B0E';

export default async function Image() {
  const [semibold, bold] = await Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/Geist-SemiBold.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/Geist-Bold.ttf')),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '80px 96px',
          backgroundColor: BACKGROUND,
          backgroundImage:
            // A faint radial glow behind the wordmark — brand warmth without
            // depending on any logo file, which is still undecided.
            'radial-gradient(circle at 15% 20%, rgba(240,190,60,0.16), transparent 55%)',
          fontFamily: 'Geist',
        }}
      >
        {/* A minimal four-candle motif, standing in for a final logo. Built
            from primitives rather than importing the brand mark SVG so this
            card doesn't need to be regenerated the moment that mark changes —
            only this file would, and only if the motif itself changes. */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, marginBottom: 44 }}>
          {[
            { h: 64, up: true },
            { h: 40, up: false },
            { h: 84, up: true },
            { h: 108, up: true },
          ].map((candle, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: 3, height: 16, backgroundColor: GOLD_TO }} />
              <div
                style={{
                  width: 20,
                  height: candle.h,
                  backgroundColor: candle.up ? GOLD_FROM : BACKGROUND,
                  border: `3px solid ${GOLD_TO}`,
                  borderRadius: 3,
                }}
              />
              <div style={{ width: 3, height: 16, backgroundColor: GOLD_TO }} />
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', fontSize: 96, fontWeight: 700, color: '#F4F6FA', letterSpacing: '-0.02em' }}>
          {SITE_NAME}
        </div>

        <div
          style={{
            display: 'flex',
            marginTop: 20,
            fontSize: 34,
            fontWeight: 600,
            color: '#A8ADB8',
            maxWidth: 920,
            lineHeight: 1.35,
          }}
        >
          A trading desk that fits in a browser tab
        </div>

        <div
          style={{
            display: 'flex',
            marginTop: 56,
            fontSize: 26,
            fontWeight: 600,
            color: GOLD_FROM,
          }}
        >
          {CANONICAL_HOST}
        </div>

        {/* Kept out of the visible card but present for context if this ever
            renders somewhere that surfaces alt-style text near the image. */}
        <div style={{ display: 'none' }}>{DEFAULT_DESCRIPTION}</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Geist', data: semibold, weight: 600, style: 'normal' },
        { name: 'Geist', data: bold, weight: 700, style: 'normal' },
      ],
    },
  );
}
