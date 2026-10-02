import { describe, it, expect } from 'vitest';
import {
  getCryptoMarketPulse,
  resolveCanonicalAssetId,
  ensureQuoteFxReady,
  fxRateToUsd,
  isVerifiedCanonical,
  classifyBitgetInstrument,
  getBitgetCryptoSymbols,
  classifyBybitInstrument,
} from '../lib/market-engine/crypto-pulse';

// Live-provider checks are valuable deployment smoke tests, but they must not
// make the deterministic unit suite fail when CI intentionally blocks egress.
// Run them explicitly with RUN_NETWORK_TESTS=1 npm test.
const networkIt = process.env.RUN_NETWORK_TESTS === '1' ? it : it.skip;

describe('Crypto Market Pulse Multi-Exchange Engine', () => {
  networkIt('returns valid market pulse data with global macro indicators', async () => {
    const pulse = await getCryptoMarketPulse();
    expect(pulse).toBeDefined();
    expect(pulse.global).toBeDefined();

    const g = pulse.global;
    expect(['fresh', 'stale', 'unavailable'].includes(g.macroStatus)).toBe(true);

    if (g.totalCap !== null) {
      expect(g.totalCap).toBeGreaterThan(1e12); // > $1 Trillion
    }
    if (g.volume24h !== null) {
      expect(g.volume24h).toBeGreaterThan(1e10); // > $10 Billion
    }
    if (g.volumeCapRatio !== null) {
      expect(g.volumeCapRatio).toBeGreaterThan(0);
    }
    if (g.btcDominance !== null) {
      expect(g.btcDominance).toBeGreaterThan(30);
      expect(g.btcDominance).toBeLessThan(90);
    }

    // Verify tracked venues and freshness metadata
    expect(Array.isArray(g.trackedVenues)).toBe(true);
    expect(g.venueStatus).toBeDefined();
    expect(g.venueStatus.Binance).toBeDefined();
    expect(g.venueStatus.OKX).toBeDefined();
    expect(g.venueStatus.Bitget).toBeDefined();
    expect(g.venueStatus.Kraken).toBeDefined();
    expect(g.venueStatus.Bybit).toBeDefined();

    // Verify Breadth: 1 vote per asset
    expect(g.breadth).toBeDefined();
    expect(g.breadth.totalAssets).toBe(g.breadth.up + g.breadth.down + g.breadth.flat);

    // Verify Fear & Greed
    expect(g.fearAndGreed).toBeDefined();
    if (g.fearAndGreed.value !== null) {
      expect(g.fearAndGreed.value).toBeGreaterThanOrEqual(0);
      expect(g.fearAndGreed.value).toBeLessThanOrEqual(100);
    }
  }, 30000);

  networkIt('guarantees unique asset deduplication in movers lists', async () => {
    const pulse = await getCryptoMarketPulse();
    const { movers } = pulse;

    expect(movers).toBeDefined();

    // Verify zero duplicates within each mover list by canonical identity
    for (const [, list] of Object.entries(movers)) {
      const seenCanonicalIds = new Set<string>();
      for (const item of list) {
        const id = item.canonicalId || `${item.primaryVenue || 'venue'}:${item.base}`;
        expect(seenCanonicalIds.has(id)).toBe(false);
        seenCanonicalIds.add(id);

        // Verify valid pricing and authentic observed window values
        expect(item.price).toBeGreaterThan(0);
        expect(Number.isFinite(item.change24h)).toBe(true);
        expect(item.volume24h).toBeGreaterThanOrEqual(0);
        // Honest 1h and 7d values: either real observation or null
        expect(item.change1h === null || Number.isFinite(item.change1h)).toBe(true);
        expect(item.change7d === null || Number.isFinite(item.change7d)).toBe(true);
        // Honest volume multiple: either null or finite positive number
        expect(item.volumeMultiple === null || Number.isFinite(item.volumeMultiple)).toBe(true);
      }
    }
  }, 30000);

  networkIt('provides multi-venue metadata on composite movers', async () => {
    const pulse = await getCryptoMarketPulse();
    const btc = pulse.movers.volume.find(m => m.base === 'BTC');

    if (btc) {
      expect(btc.venues).toBeDefined();
      expect(Array.isArray(btc.venues)).toBe(true);
      expect(btc.primaryVenue).toBeDefined();
      expect(btc.price).toBeGreaterThan(10000);
    }
  }, 30000);

  networkIt('enforces Top Coins integrity with no $0 fallback prices', async () => {
    const pulse = await getCryptoMarketPulse();
    expect(pulse.topCoins).toBeDefined();
    expect(Array.isArray(pulse.topCoins)).toBe(true);

    for (const coin of pulse.topCoins) {
      expect(coin.rank).toBeGreaterThan(0);
      expect(coin.symbol.length).toBeGreaterThan(0);
      // Price must be either a valid positive number or null (never 0)
      if (coin.price !== null) {
        expect(coin.price).toBeGreaterThan(0);
        expect(coin.priceFormatted).not.toBeNull();
      } else {
        expect(coin.priceFormatted).toBeNull();
      }
      // 24h change must be either finite or null
      expect(coin.change24h === null || Number.isFinite(coin.change24h)).toBe(true);
      // Volume must be either >= 0 or null
      expect(coin.volume24h === null || coin.volume24h >= 0).toBe(true);
    }
  }, 30000);

  networkIt('guarantees trackedMarketsCount > uniqueAssetsCount when overlapping venues are active', async () => {
    const pulse = await getCryptoMarketPulse();
    if (pulse.global.trackedVenues.length > 1) {
      // Overlapping exchange markets (e.g. BTC on Binance, OKX, Bitget, Kraken) must collapse
      // resulting in total market pairs strictly exceeding the count of deduplicated unique assets
      expect(pulse.global.trackedMarketsCount).toBeGreaterThan(pulse.global.uniqueAssetsCount);
      expect(pulse.global.breadth.totalPairs).toBe(pulse.global.trackedMarketsCount);
      expect(pulse.global.breadth.totalAssets).toBe(pulse.global.uniqueAssetsCount);
    }
  }, 30000);

  it('correctly maps known canonical assets and isolates unmapped collisions by venue', () => {
    // Known mapped assets collapse into a single canonical ID across venues
    expect(resolveCanonicalAssetId('Binance', 'BTC', 'BTCUSDT')).toBe('bitcoin');
    expect(resolveCanonicalAssetId('OKX', 'BTC', 'BTC-USDT')).toBe('bitcoin');
    expect(resolveCanonicalAssetId('Bitget', 'BTC', 'BTCUSDT')).toBe('bitcoin');
    expect(resolveCanonicalAssetId('Kraken', 'BTC', 'XBTUSDT')).toBe('bitcoin');
    expect(resolveCanonicalAssetId('Bybit', 'BTC', 'BTCUSDT')).toBe('bitcoin');

    expect(resolveCanonicalAssetId('Binance', 'ETH', 'ETHUSDT')).toBe('ethereum');
    expect(resolveCanonicalAssetId('Kraken', 'ETH', 'ETHUSD')).toBe('ethereum');
    expect(resolveCanonicalAssetId('Bybit', 'ETH', 'ETHUSDT')).toBe('ethereum');

    // Unknown assets under-merge safely instead of combining into Frankenstein composites
    const binanceUnknown = resolveCanonicalAssetId('Binance', 'NEW_TOKEN', 'NEW_TOKENUSDT');
    const okxUnknown = resolveCanonicalAssetId('OKX', 'NEW_TOKEN', 'NEW_TOKEN-USDT');
    expect(binanceUnknown).toBe('binance:new_tokenusdt');
    expect(okxUnknown).toBe('okx:new_token-usdt');
    expect(binanceUnknown).not.toBe(okxUnknown);

    // Verify canonical classification: known slugs are verified, namespaced assets are unverified
    expect(isVerifiedCanonical('bitcoin')).toBe(true);
    expect(isVerifiedCanonical('ethereum')).toBe(true);
    expect(isVerifiedCanonical(binanceUnknown)).toBe(false);
    expect(isVerifiedCanonical(okxUnknown)).toBe(false);
  });

  it('classifies Bitget instruments accurately and isolates Reality stock/ETF tokens from crypto', () => {
    // Reality stock/ETF tokens must be classified as tokenized_equity or tokenized_etf, NEVER crypto
    expect(classifyBitgetInstrument({ symbol: 'RIWMUSDT', symbolType: 'stock', isReality: 'yes', baseCoin: 'rIWM' })).toBe('tokenized_etf');
    expect(classifyBitgetInstrument({ symbol: 'RHYGUSDT', symbolType: 'stock', isReality: 'yes', baseCoin: 'rHYG' })).toBe('tokenized_etf');
    expect(classifyBitgetInstrument({ symbol: 'RSOXXUSDT', symbolType: 'stock', isReality: 'yes', baseCoin: 'rSOXX' })).toBe('tokenized_etf');
    expect(classifyBitgetInstrument({ symbol: 'RAAPLUSDT', symbolType: 'stock', isReality: 'yes', baseCoin: 'rAAPL' })).toBe('tokenized_equity');
    expect(classifyBitgetInstrument({ symbol: 'RNVDAUSDT', symbolType: 'stock', isReality: 'yes', baseCoin: 'rNVDA' })).toBe('tokenized_equity');

    // Genuine crypto must be classified as crypto without being blocked by R* prefix
    expect(classifyBitgetInstrument({ symbol: 'RENDERUSDT', symbolType: 'crypto', isReality: 'no', baseCoin: 'RENDER' })).toBe('crypto');
    expect(classifyBitgetInstrument({ symbol: 'RAYUSDT', symbolType: 'crypto', isReality: 'no', baseCoin: 'RAY' })).toBe('crypto');
    expect(classifyBitgetInstrument({ symbol: 'RUNEUSDT', symbolType: 'crypto', isReality: 'no', baseCoin: 'RUNE' })).toBe('crypto');
    expect(classifyBitgetInstrument({ symbol: 'BTCUSDT', symbolType: 'crypto', isReality: 'no', baseCoin: 'BTC' })).toBe('crypto');
    expect(classifyBitgetInstrument({ symbol: 'ETHUSDT', symbolType: 'crypto', isReality: 'no', baseCoin: 'ETH' })).toBe('crypto');
    expect(classifyBitgetInstrument({ symbol: 'PAXGUSDT', symbolType: 'metal', isReality: 'no', baseCoin: 'PAXG' })).toBe('crypto');

    // RWA tokens must be classified as rwa
    expect(classifyBitgetInstrument({ symbol: 'TEST_RWA', isRwa: 'YES', isReality: 'no' })).toBe('rwa');
  });

  it('classifies Bybit instruments accurately and isolates tokenized stocks (xstocks/TradFi) from crypto', () => {
    // Bybit xstocks / tokenized stocks must be classified as tokenized_equity, NEVER crypto
    expect(classifyBybitInstrument({ symbol: 'TSLAXUSDT', symbolType: 'xstocks', baseCoin: 'TSLAX', quoteCoin: 'USDT' })).toBe('tokenized_equity');
    expect(classifyBybitInstrument({ symbol: 'NVDAXUSDT', symbolType: 'xstocks', baseCoin: 'NVDAX', quoteCoin: 'USDT' })).toBe('tokenized_equity');
    expect(classifyBybitInstrument({ symbol: 'AAPLXUSDT', symbolType: 'stock', baseCoin: 'AAPLX', quoteCoin: 'USDT' })).toBe('tokenized_equity');
    expect(classifyBybitInstrument({ symbol: 'SPYXUSDT', symbolType: 'stock', baseCoin: 'SPYX', quoteCoin: 'USDT' })).toBe('tokenized_equity');

    // Bybit commodities must be classified as rwa
    expect(classifyBybitInstrument({ symbol: 'XAUUSDT', symbolType: 'commodity', baseCoin: 'XAU', quoteCoin: 'USDT' })).toBe('rwa');

    expect(classifyBybitInstrument({ symbol: 'AAPLUSDT', symbolType: 'mstocks', baseCoin: 'AAPL', quoteCoin: 'USDT' })).toBe('tokenized_equity');
    expect(classifyBybitInstrument({ symbol: 'SPYUSDT', symbolType: 'ETF', baseCoin: 'SPY', quoteCoin: 'USDT' })).toBe('tokenized_etf');

    // `adventure` is Bybit's documented ordinary spot region.
    expect(classifyBybitInstrument({ symbol: 'BTCUSDT', symbolType: 'adventure', baseCoin: 'BTC', quoteCoin: 'USDT' })).toBe('crypto');
    expect(classifyBybitInstrument({ symbol: 'ETHUSDT', symbolType: 'adventure', baseCoin: 'ETH', quoteCoin: 'USDT' })).toBe('crypto');
    expect(classifyBybitInstrument({ symbol: 'SOLUSDT', symbolType: 'adventure', baseCoin: 'SOL', quoteCoin: 'USDT' })).toBe('crypto');
    expect(classifyBybitInstrument({ symbol: 'MNTUSDT', baseCoin: 'MNT', quoteCoin: 'USDT' })).toBe('crypto');
  });

  networkIt('strictly purges tokenized US equities from Market Pulse and restores genuine crypto volume leaders', async () => {
    const bitgetCryptoSymbols = await getBitgetCryptoSymbols();
    expect(bitgetCryptoSymbols.size).toBeGreaterThan(0);

    // Verify tokenized equities/ETFs are excluded from allowed Bitget crypto symbols
    expect(bitgetCryptoSymbols.has('RIWMUSDT')).toBe(false);
    expect(bitgetCryptoSymbols.has('RHYGUSDT')).toBe(false);
    expect(bitgetCryptoSymbols.has('RSOXXUSDT')).toBe(false);
    expect(bitgetCryptoSymbols.has('RAAPLUSDT')).toBe(false);
    expect(bitgetCryptoSymbols.has('RNVDAUSDT')).toBe(false);

    // Verify legitimate R-prefixed cryptocurrencies are preserved
    expect(bitgetCryptoSymbols.has('RENDERUSDT')).toBe(true);
    expect(bitgetCryptoSymbols.has('RAYUSDT')).toBe(true);
    expect(bitgetCryptoSymbols.has('BTCUSDT')).toBe(true);
    expect(bitgetCryptoSymbols.has('ETHUSDT')).toBe(true);

    // Verify composite Market Pulse contains ZERO tokenized stocks in Volume Movers
    const pulse = await getCryptoMarketPulse();
    const volumeMovers = pulse.movers.volume;
    const tokenizedBases = new Set([
      'RIWM', 'RHYG', 'RTLT', 'RWBD', 'RSOXX', 'RLQD', 'RLLY', 'RTSM', 'RDELL', 'RAAPL', 'RNVDA', 'RSPY', 'RQQQ',
    ]);

    for (const mover of volumeMovers) {
      expect(tokenizedBases.has(mover.base)).toBe(false);
      expect(mover.assetClass === undefined || mover.assetClass === 'crypto').toBe(true);
    }

    // Top volume movers must be genuine crypto assets (BTC, ETH, SOL, USDC, etc.)
    const topSymbols = volumeMovers.slice(0, 5).map(m => m.base);
    const hasMajorCrypto = topSymbols.some(sym => ['BTC', 'ETH', 'SOL', 'USDC', 'USDT'].includes(sym));
    expect(hasMajorCrypto).toBe(true);

    // Tracked spot volume must be honest crypto volume (< $100B), not inflated to $400B+ by synthetic equities
    if (pulse.global.trackedSpotVolume24h !== null) {
      expect(pulse.global.trackedSpotVolume24h).toBeLessThan(100_000_000_000);
      expect(pulse.global.trackedSpotVolume24h).toBeGreaterThan(1_000_000_000);
    }
  }, 30000);

  networkIt('warms FX rates on cold start and strictly rejects unobserved quotes without fabricating 1.0', async () => {
    await ensureQuoteFxReady();

    // USD is exact base reference
    expect(fxRateToUsd('USD')).toBe(1.0);

    // Live observed stablecoin rates must be positive, reasonable numbers
    const usdt = fxRateToUsd('USDT');
    const usdc = fxRateToUsd('USDC');
    expect(usdt).not.toBeNull();
    expect(usdt!).toBeGreaterThan(0.90);
    expect(usdt!).toBeLessThan(1.10);

    expect(usdc).not.toBeNull();
    expect(usdc!).toBeGreaterThan(0.90);
    expect(usdc!).toBeLessThan(1.10);

    await ensureQuoteFxReady('DAI');
    await ensureQuoteFxReady('PYUSD');
    for (const quote of ['DAI', 'PYUSD']) {
      const rate = fxRateToUsd(quote);
      expect(rate, `${quote}/USD must have a market observation`).not.toBeNull();
      expect(rate!).toBeGreaterThan(0.90);
      expect(rate!).toBeLessThan(1.10);
    }

    // Unobserved currency must return null — NEVER silently fall back to 1.0
    expect(fxRateToUsd('NON_EXISTENT_QUOTE_CURRENCY')).toBeNull();
  }, 30000);
});
