import { NextResponse } from 'next/server';

/**
 * Same-origin proxy for symbol logos.
 *
 * The charting library requests logos cross-origin, and the upstream CDNs send no
 * `Access-Control-Allow-Origin` header, so the browser blocks every one and logs a
 * CORS error per symbol. Serving them from our own origin sidesteps that.
 *
 * Deliberately not a general URL proxy: `host` is checked against an allowlist and
 * the response must actually be an image, so this cannot be pointed at internal
 * addresses or used to launder arbitrary traffic through this domain.
 */

/** Only these hosts may be fetched. Anything else is refused. */
const ALLOWED_HOSTS = new Set([
  'static2.finnhub.io',
  'static.finnhub.io',
  'cryptologos.cc',
]);

const UPSTREAM_TIMEOUT_MS = 5000;
/** Logos are effectively immutable — let the browser and CDN keep them. */
const LOGO_CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('u');

  if (!raw) {
    return NextResponse.json({ error: 'missing u' }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: 'invalid url' }, { status: 400 });
  }

  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
    return NextResponse.json({ error: 'host not allowed' }, { status: 403 });
  }

  try {
    const upstream = await fetch(target.toString(), {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      // A redirect could land on a host outside the allowlist, so refuse them
      // rather than following.
      redirect: 'error',
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: 'upstream failed' }, { status: 502 });
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'not an image' }, { status: 415 });
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': LOGO_CACHE_CONTROL,
      },
    });
  } catch {
    return NextResponse.json({ error: 'upstream failed' }, { status: 502 });
  }
}
