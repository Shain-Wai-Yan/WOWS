import sharp from 'sharp';
import { setTimeout as delay } from 'node:timers/promises';
import { identifyLogo, logoSources } from './symbol-logo.ts';
import { TtlCache } from './route-cache.ts';

const IMAGE_HOSTS = new Set([
  'static2.finnhub.io', 'static.finnhub.io', 'cryptologos.cc',
  'financialmodelingprep.com', 'assets.parqet.com', 'assets.coincap.io',
  'static.okx.com', 'bin.bnbstatic.com', 'cdn.jsdelivr.net',
  'logoapi.sh', 'api.dharun.dev', 'assets.coingecko.com', 'coin-images.coingecko.com',
  'iren.com',
]);
// Ticker feeds still carry the pre-rebrand Iris Energy mark and a rotated
// Kymera wordmark. Prioritize the current issuer marks for these listings.
const preferredStockArtwork = new Map([
  ['IREN', ['https://iren.com/icons/logo.svg', 'https://logoapi.sh/ticker/IREN.svg']],
  ['KYMR', ['https://logoapi.sh/ticker/KYMR.svg']],
]);
const MAX_IMAGE_BYTES = 512 * 1024;
const SIZE = 96;

type Artwork = { bytes: Uint8Array<ArrayBuffer>; provider: string };
type Provider = (signal: AbortSignal) => Promise<Artwork | null>;
const hits = new TtlCache<Artwork>(600, 24 * 60 * 60_000);
const misses = new TtlCache<true>(600, 45_000);
const pending = new Map<string, Promise<Artwork | null>>();
let neutralIcon: Promise<Uint8Array<ArrayBuffer>> | undefined;

export function getNeutralChartIcon(): Promise<Uint8Array<ArrayBuffer>> {
  // Render a neutral chart glyph at runtime so a missing logo never becomes
  // the chart library's automatic initial or looks like another issuer.
  neutralIcon ??= sharp(Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#e2e8f0"/><path d="M6 16V8m6 10V6m6 9v-5" fill="none" stroke="#475569" stroke-width="2" stroke-linecap="round"/></svg>',
  )).png().toBuffer().then((png) => new Uint8Array(png)).catch((error: unknown) => {
    neutralIcon = undefined;
    throw error;
  });
  return neutralIcon;
}

export function allowedArtworkUrl(source: string): URL | null {
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !IMAGE_HOSTS.has(url.hostname)) return null;
    if (url.hostname === 'logoapi.sh' && !/^\/(ticker|crypto)\//.test(url.pathname)) return null;
    if (url.hostname === 'api.dharun.dev' && !url.pathname.startsWith('/v1/stock-logos/')) return null;
    if (url.hostname === 'iren.com' && url.pathname !== '/icons/logo.svg') return null;
    if (url.hostname === 'cdn.jsdelivr.net' && !url.pathname.startsWith('/gh/spothq/cryptocurrency-icons@')) return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}

async function readImage(response: Response): Promise<Buffer | null> {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/') ||
      response.headers.get('x-logo-fallback') === 'tile' || Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES) {
    await response.body?.cancel();
    return null;
  }

  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > MAX_IMAGE_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

async function usableImage(bytes: Buffer): Promise<Uint8Array<ArrayBuffer> | null> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 4_194_304, failOn: 'error' })
    .resize(SIZE, SIZE, { fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  // A 200 can still be a transparent spacer or a flat background. White or
  // black artwork on a transparent background still has visible alpha edges.
  let color = -1;
  let visible = 0;
  let variation = false;
  let transparent = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 24) {
      transparent = true;
      continue;
    }
    const pixel = (data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3];
    if (visible++ === 0) color = pixel;
    if (color !== pixel) variation = true;
  }
  if (visible < 8 || !(variation || transparent)) return null;

  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 3 }).toBuffer();
  return new Uint8Array(png);
}

async function fetchImage(source: string, signal: AbortSignal): Promise<Artwork | null> {
  const url = allowedArtworkUrl(source);
  if (!url) return null;
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/*' },
      signal,
      redirect: 'error',
    });
    const bytes = await readImage(response);
    const png = bytes && await usableImage(bytes);
    return png ? { bytes: png, provider: url.hostname } : null;
  } catch {
    return null;
  }
}

async function coinGeckoImage(symbol: string, signal: AbortSignal): Promise<Artwork | null> {
  try {
    const url = `https://api.coingecko.com/api/v3/search?${new URLSearchParams({ query: symbol })}`;
    const response = await fetch(url, { signal, redirect: 'error' });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const payload: { coins?: { symbol?: string; large?: string; thumb?: string }[] } = await response.json();
    if (!Array.isArray(payload.coins)) return null;
    const exact = payload.coins.filter((coin) => coin?.symbol?.toUpperCase() === symbol);
    if (exact.length !== 1) return null;
    const source = exact[0].large || exact[0].thumb;
    return typeof source === 'string' ? fetchImage(source, signal) : null;
  } catch {
    return null;
  }
}

async function fetchFirst(providers: Provider[], deadline: AbortSignal): Promise<Artwork | null> {
  // Start a second independent source after a short head start. A slow TLS
  // handshake or a provider miss can no longer use the entire lookup budget.
  for (let offset = 0; offset < providers.length && !deadline.aborted; offset += 2) {
    const batch = new AbortController();
    const signal = AbortSignal.any([deadline, batch.signal, AbortSignal.timeout(3_600)]);
    try {
      return await Promise.any(providers.slice(offset, offset + 2).map(async (provider, index) => {
        if (index === 1) await delay(150, undefined, { signal });
        const image = await provider(signal);
        if (!image) throw new Error('No artwork');
        return image;
      }));
    } catch {
      // Continue to the next pair of providers.
    } finally {
      batch.abort();
    }
  }
  return null;
}

export function getInstrumentArtwork(symbol: string, type?: string, metadata?: string): Promise<Artwork | null> {
  const identity = identifyLogo(symbol, type);
  const supplied = metadata && allowedArtworkUrl(metadata)?.href;
  const key = `${identity.type}:${identity.symbol}:${supplied || ''}`;
  const cached = hits.get(key);
  if (cached) return Promise.resolve(cached);
  if (misses.get(key)) return Promise.resolve(null);
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const candidates = [...new Set([...(supplied ? [supplied] : []), ...logoSources(symbol, type)])];
  const providers: Provider[] = candidates.map((source) => (signal) => fetchImage(source, signal));
  if (identity.type === 'crypto' && identity.symbol) {
    providers.splice(4, 0, (signal) => coinGeckoImage(identity.symbol, signal));
  }
  const preferred = identity.type === 'stock' ? preferredStockArtwork.get(identity.symbol) : undefined;
  const deadline = AbortSignal.timeout(9_500);
  const fetchArtwork = async () => {
    const preferredImage = preferred && await fetchFirst(preferred.map((source) => (signal) => fetchImage(source, signal)), deadline);
    return preferredImage || fetchFirst(providers, deadline);
  };
  const request = fetchArtwork().then((image) => {
    if (image) hits.set(key, image);
    else misses.set(key, true);
    return image;
  }).finally(() => pending.delete(key));

  pending.set(key, request);
  return request;
}
