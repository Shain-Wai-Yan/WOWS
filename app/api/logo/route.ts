import { NextResponse } from 'next/server';
import { logoSources, getCryptoLogoSources } from '@/lib/symbol-logo';
import { isCryptoAsset } from '@/lib/instruments/crypto-symbol';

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
  'financialmodelingprep.com',
  'assets.coincap.io',
  'assets.parqet.com',
  'cdn.jsdelivr.net',
  'static.okx.com',
  'bin.bnbstatic.com',
  'raw.githubusercontent.com',
]);

const UPSTREAM_TIMEOUT_MS = 5000;
/** Logos are effectively immutable — let the browser and CDN keep them. */
const LOGO_CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('u');
  const symbol = searchParams.get('symbol')?.trim().slice(0, 64) || '';
  const candidates: string[] = [];

  if (symbol && /^[A-Za-z0-9^=._:/-]+$/.test(symbol)) {
    if (isCryptoAsset(symbol)) {
      candidates.push(...getCryptoLogoSources(symbol));
    }
    candidates.push(...logoSources(symbol));
  }
  // Resolver artwork remains a last fallback, after the same providers used
  // by screener and watchlist icons.
  if (raw) candidates.push(raw);
  if (candidates.length === 0) {
    return NextResponse.json({ error: 'missing logo source' }, { status: 400 });
  }

  for (const candidate of [...new Set(candidates)]) {
    let target: URL;
    try {
      target = new URL(candidate);
    } catch {
      continue;
    }
    if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) continue;

    try {
      const upstream = await fetch(target.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        // A redirect could land on a host outside the allowlist, so refuse it.
        redirect: 'error',
      });
      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !contentType.startsWith('image/')) continue;

      return new NextResponse(upstream.body, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': LOGO_CACHE_CONTROL,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      // Try the next provider in the symbol's dynamic source chain.
    }
  }

  return NextResponse.json({ error: 'logo unavailable' }, { status: 404 });
}
