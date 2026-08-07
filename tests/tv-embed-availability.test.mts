/**
 * This verdict decides whether a visitor sees a TradingView widget or a
 * first-party substitute, and it has been wrong in both directions already —
 * once caching a VPN-era success so a blocked network never fell back, once
 * caching a block so a recovered network never came back. Both were invisible
 * in the happy path and only showed up on a real filtered connection, which is
 * expensive to reproduce.
 *
 * So the transitions are pinned here rather than reasoned about. The load-bearing
 * cases are the two marked REGRESSION and the two about what may overrule what:
 * a guess must never blank a working panel, and observed proof must always be
 * able to correct a stale verdict.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const MODULE = '../lib/tv-embed-availability.ts';

const store = new Map<string, string>();

/** Listeners the module binds for network-change recovery, so tests can fire them. */
const windowListeners = new Map<string, () => void>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = globalThis as any;
g.window = g;
// `navigator` is left alone: Node defines it as a getter-only global, and the
// module feature-detects `navigator.connection` anyway, so the Chromium-only
// path is simply absent here — which is exactly its behaviour in Safari.
g.addEventListener = (type: string, listener: () => void) => { windowListeners.set(type, listener); };
g.sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
};

let bust = 0;

/**
 * A fresh instance of the module — its verdict and "probe already ran" flag live
 * at module scope, so every case needs its own copy — wired to a fetch stub that
 * refuses whichever hosts the case names.
 */
async function load(
  opts: { cached?: string; failCdn?: boolean; failData?: boolean; timeout?: boolean } = {},
) {
  store.clear();
  windowListeners.clear();
  if (opts.cached) store.set('wows.tv-embeds', opts.cached);

  // Mutable so a test can change what the network does partway through, which
  // is the whole point of the WiFi↔cellular case below.
  const net = { ...opts };

  g.fetch = (url: string) => {
    const shouldFail = url.includes('s3.tradingview.com') ? net.failCdn : net.failData;
    if (!shouldFail) return Promise.resolve({ type: 'opaque' });
    return Promise.reject(
      net.timeout
        ? new DOMException('timed out', 'TimeoutError')
        : new TypeError('Failed to fetch'),
    );
  };

  const mod = await import(`${MODULE}?v=${bust++}`);
  return { ...mod, net, fireOnline: () => windowListeners.get('online')?.() };
}

/** The probe settles on a microtask; give it a turn. */
const settle = () => new Promise((r) => setTimeout(r, 10));

describe('embed reachability verdict', () => {
  test('a healthy network resolves to ok', async () => {
    const m = await load();
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'ok');
  });

  test('a refused CDN resolves to blocked, and is remembered', async () => {
    const m = await load({ failCdn: true });
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'blocked');
    assert.equal(store.get('wows.tv-embeds'), 'blocked');
  });

  test('a reachable CDN with a refused data host still blocks', async () => {
    // The subtle failure: the script downloads and the iframe paints, so the
    // panel looks alive while staying permanently empty.
    const m = await load({ failData: true });
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'blocked');
  });

  test('REGRESSION: a remembered block is overturned once the hosts answer', async () => {
    const m = await load({ cached: 'blocked' });
    // Drives first paint, so a known-blocked visitor skips the broken panel...
    assert.equal(m.getEmbedStatus(), 'blocked');

    m.probeEmbedReachability();
    await settle();

    // ...but it is provisional. Without this the tab is stuck: connect a VPN,
    // reload, and every panel stays substituted with no request even made.
    assert.equal(m.getEmbedStatus(), 'ok');
    assert.equal(store.get('wows.tv-embeds'), undefined, 'the stale verdict must be cleared');
  });

  test('a remembered block stands while the network is still down', async () => {
    const m = await load({ cached: 'blocked', failCdn: true });
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'blocked');
  });

  test('REGRESSION: a script error overturns a standing ok', async () => {
    // A VPN can drop mid-session, after the probe has already said ok.
    const m = await load();
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'ok');

    m.reportEmbedBlocked();
    assert.equal(m.getEmbedStatus(), 'blocked');
  });

  test('a slow widget does not blank panels that are working', async () => {
    const m = await load();
    m.probeEmbedReachability();
    await settle();

    m.reportEmbedSlowToLoad();
    assert.equal(
      m.getEmbedStatus(),
      'ok',
      'a timeout is consistent with a poor connection and must not overrule a probe',
    );
  });

  test('a probe timeout still fills a gap nothing else has filled', async () => {
    const m = await load({ failCdn: true, timeout: true });
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'blocked');
  });

  test('recovers when the connection changes from a filtered network to a clean one', async () => {
    // Real scenario, not hypothetical: this filtering is per-network, so the
    // same device gets reset connections on fixed broadband and working embeds
    // on mobile data. Walking out of WiFi range has to bring the panels back
    // without a reload.
    const m = await load({ failCdn: true });
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'blocked');

    m.net.failCdn = false; // switched to mobile data
    m.fireOnline();
    await settle();

    assert.equal(m.getEmbedStatus(), 'ok');
    assert.equal(store.get('wows.tv-embeds'), undefined);
  });

  test('and the other way, when a clean connection becomes a filtered one', async () => {
    const m = await load();
    m.probeEmbedReachability();
    await settle();
    assert.equal(m.getEmbedStatus(), 'ok');

    m.net.failCdn = true; // joined the filtered WiFi
    m.fireOnline();
    await settle();

    assert.equal(m.getEmbedStatus(), 'blocked');
  });

  test('subscribers are notified once per change', async () => {
    const m = await load({ failCdn: true });
    const seen: string[] = [];
    m.subscribeEmbedStatus((s: string) => seen.push(s));

    m.probeEmbedReachability();
    await settle();

    assert.deepEqual(seen, ['blocked']);
  });
});
