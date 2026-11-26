import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { getInstrumentArtwork, getNeutralChartIcon } from '../lib/instrument-logo-fetch.ts';

const blank = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>';
const mark = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M3 4h24L3 28z" fill="white"/></svg>';
const image = (body: string, headers?: Record<string, string>) => new Response(body, {
  headers: { 'Content-Type': 'image/svg+xml', ...headers },
});
const missing = () => new Response(null, { status: 404 });

test('skips blank artwork and returns a normalized PNG from an independent source', async (context) => {
  const mock = context.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const host = new URL(input).hostname;
    if (host === 'financialmodelingprep.com') return image(blank);
    if (host === 'api.dharun.dev') return image(mark);
    return missing();
  });

  const first = getInstrumentArtwork('LOGOTESTA', 'stock');
  assert.equal(first, getInstrumentArtwork('LOGOTESTA', 'stock'));
  const artwork = await first;
  assert.equal(artwork?.provider, 'api.dharun.dev');
  const { data, info } = await sharp(Buffer.from(mark)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const expectedPixels = await sharp(data, { raw: info }).resize(96, 96, { fit: 'contain' }).raw().toBuffer();
  const actualPixels = await sharp(artwork!.bytes).raw().toBuffer();
  assert.deepEqual(actualPixels, expectedPixels);
  assert.equal(await getInstrumentArtwork('LOGOTESTA', 'stock'), artwork);
  assert.equal(mock.mock.callCount(), 2);
});

test('rejects generated provider tiles and ambiguous crypto matches', async (context) => {
  let coinImagesRequested = 0;
  context.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    switch (new URL(input).hostname) {
      case 'logoapi.sh': return image(mark, { 'X-Logo-Fallback': 'tile' });
      case 'api.coingecko.com': return Response.json({ coins: [
        { symbol: 'LOGOTESTC', large: 'https://coin-images.coingecko.com/coins/first.png' },
        { symbol: 'LOGOTESTC', large: 'https://coin-images.coingecko.com/coins/other.png' },
      ] });
      case 'coin-images.coingecko.com': coinImagesRequested++; return image(mark);
      default: return missing();
    }
  });
  assert.equal(await getInstrumentArtwork('LOGOTESTC-USD', 'crypto'), null);
  assert.equal(coinImagesRequested, 0);
  assert.equal(await getInstrumentArtwork('LOGOTESTB', 'stock'), null);
});

test('retries the shared placeholder render after an image processing failure', async (context) => {
  const failure = new Error('temporary image processing failure');
  const render = context.mock.method(sharp.prototype, 'toBuffer', async () => {
    throw failure;
  }, { times: 1 });

  const first = getNeutralChartIcon();
  assert.equal(getNeutralChartIcon(), first);
  await assert.rejects(first, failure);
  assert.equal(render.mock.callCount(), 1);

  const retry = getNeutralChartIcon();
  assert.notEqual(retry, first);
  assert.deepEqual([...(await retry).slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(getNeutralChartIcon(), retry);
});

test('uses CoinGecko artwork for an exact asset even when ticker CDNs miss it', async (context) => {
  context.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const url = new URL(input);
    if (url.hostname === 'api.coingecko.com') {
      assert.equal(url.searchParams.get('query'), 'LOGOTESTD');
      return Response.json({ coins: [
        { symbol: 'LOGOTESTDIFF', large: 'https://coin-images.coingecko.com/coins/wrong.png' },
        { symbol: 'logotestd', large: 'https://coin-images.coingecko.com/coins/correct.png' },
      ] });
    }
    return url.pathname === '/coins/correct.png' ? image(mark) : missing();
  });
  assert.equal((await getInstrumentArtwork('LOGOTESTD-USD', 'crypto'))?.provider, 'coin-images.coingecko.com');
});

test('prefers current issuer artwork over stale ticker metadata', async (context) => {
  context.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const url = new URL(input);
    if (url.hostname === 'iren.com' && url.pathname === '/icons/logo.svg') return image(mark);
    return image(blank);
  });
  const artwork = await getInstrumentArtwork('NASDAQ:IREN', 'stock', 'https://static2.finnhub.io/old.png');
  assert.equal(artwork?.provider, 'iren.com');
});

test('ignores metadata URLs outside the supported logo repository on shared CDNs', async (context) => {
  const mock = context.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    return new URL(input).hostname === 'financialmodelingprep.com' ? image(mark) : missing();
  });
  const result = await getInstrumentArtwork('LOGOTESTE', 'stock', 'https://cdn.jsdelivr.net/gh/other/project@main/logo.svg');
  assert.equal(result?.provider, 'financialmodelingprep.com');
  assert.ok(mock.mock.calls.every(({ arguments: [url] }) => new URL(url).hostname !== 'cdn.jsdelivr.net'));
});
