import { unstable_cache } from 'next/cache';
import { NextResponse } from 'next/server';
import { allowedArtworkUrl, getInstrumentArtwork, getNeutralChartIcon } from '@/lib/instrument-logo-fetch';
import { SCREENER_CURATED_SYMBOLS } from '@/lib/markets/screener-universe';
import { identifyLogo } from '@/lib/symbol-logo';

export const runtime = 'nodejs';

const LOGO_CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000';
// Both share-class spellings are curated, with their own provider lookup order.
const curatedLogos = new Set<string>([...SCREENER_CURATED_SYMBOLS, 'BRK.B']);

class LogoUnavailable extends Error {}

const readCuratedLogo = unstable_cache(async (symbol: string) => {
  const artwork = await getInstrumentArtwork(symbol, 'stock');
  if (!artwork) throw new LogoUnavailable();
  const { buffer, byteOffset, byteLength } = artwork.bytes;
  return { png: Buffer.from(buffer, byteOffset, byteLength).toString('base64'), provider: artwork.provider };
}, ['curated-screener-logo-png-v1'], { revalidate: 86400 });

const readCryptoLogo = unstable_cache(async (symbol: string) => {
  const artwork = await getInstrumentArtwork(symbol, 'crypto');
  if (!artwork) throw new LogoUnavailable();
  const { buffer, byteOffset, byteLength } = artwork.bytes;
  return { png: Buffer.from(buffer, byteOffset, byteLength).toString('base64'), provider: artwork.provider };
}, ['runtime-crypto-logo-png-v1'], { revalidate: 86400 });

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol')?.trim() ?? '';
  const type = searchParams.get('type')?.slice(0, 24);
  const raw = searchParams.get('u');
  const source = raw && raw.length <= 1024 ? raw : undefined;

  if ((symbol && !/^[A-Za-z0-9^=._:/-]{1,64}$/.test(symbol)) || (!symbol && !source)) {
    return NextResponse.json({ error: 'invalid logo request' }, { status: 400 });
  }

  const identity = identifyLogo(symbol, type);
  const metadata = source ? allowedArtworkUrl(source)?.href : undefined;
  const artwork = !metadata && identity.type === 'stock' && curatedLogos.has(identity.symbol)
    ? await readCuratedLogo(identity.symbol).then(({ png, provider }) => ({
        bytes: Buffer.from(png, 'base64'),
        provider,
      })).catch((error: unknown) => error instanceof LogoUnavailable ? null : getInstrumentArtwork(symbol, type))
    : !metadata && identity.type === 'crypto' && /^[A-Z0-9._-]{1,24}$/.test(identity.symbol)
      ? await readCryptoLogo(identity.symbol).then(({ png, provider }) => ({
          bytes: Buffer.from(png, 'base64'),
          provider,
        })).catch((error: unknown) => error instanceof LogoUnavailable ? null : getInstrumentArtwork(symbol, type))
      : await getInstrumentArtwork(symbol, type, metadata);
  if (!artwork) {
    if (searchParams.get('placeholder') === '1') {
      return new NextResponse(await getNeutralChartIcon(), {
        headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=45', 'X-Logo-Provider': 'placeholder' },
      });
    }
    return NextResponse.json({ error: 'logo unavailable' }, { status: 404, headers: { 'Cache-Control': 'public, max-age=45' } });
  }

  return new NextResponse(artwork.bytes, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': LOGO_CACHE_CONTROL,
      'X-Logo-Provider': artwork.provider,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
