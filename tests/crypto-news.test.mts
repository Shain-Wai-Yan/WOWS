import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTitle,
  cleanSummary,
  getCanonicalUrl,
  normalizeRawItem,
} from '../lib/market-engine/crypto-news/normalizer.ts';
import {
  resolveEntities,
  calculateMentionsCount,
} from '../lib/market-engine/crypto-news/entity-resolver.ts';
import {
  tagArticleTaxonomy,
} from '../lib/market-engine/crypto-news/taxonomy-tagger.ts';
import {
  deduplicateAndClusterArticles,
} from '../lib/market-engine/crypto-news/clusterer.ts';
import type { RawNewsItem } from '../lib/market-engine/crypto-news/types.ts';
import { parseRssXml } from '../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts';

// ── 1. Normalizer Tests ──

test('normalizeTitle decodes HTML entities and normalizes whitespace', () => {
  const raw = 'Bitcoin&#39;s surge &amp; &quot;massive&quot; breakout continues';
  const cleaned = normalizeTitle(raw);
  assert.equal(cleaned, 'Bitcoin\'s surge & "massive" breakout continues');
});

test('cleanSummary strips HTML tags and limits length', () => {
  const raw = '<p>Spot Bitcoin ETF inflows hit new highs. <a href="#">Read more</a></p>';
  const cleaned = cleanSummary(raw);
  assert.equal(cleaned, 'Spot Bitcoin ETF inflows hit new highs. Read more');
});

test('getCanonicalUrl sanitizes URLs, strips UTM params and hashes', () => {
  const rawUrl = 'https://coindesk.com/markets/btc-breakout/?utm_source=twitter&utm_medium=social&ref=partner#top';
  const canonical = getCanonicalUrl(rawUrl);
  assert.equal(canonical, 'https://coindesk.com/markets/btc-breakout');
});

test('getCanonicalUrl rejects executable and malformed links', () => {
  assert.equal(getCanonicalUrl('javascript:alert(1)'), '');
  assert.equal(getCanonicalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(getCanonicalUrl('not a url'), '');
});

test('normalizeRawItem creates deterministic IDs and valid intermediate object', () => {
  const raw: RawNewsItem = {
    title: '  Bitcoin Surges Past $90,000 on Institutional Inflows   ',
    summary: 'Investors poured money into spot ETFs as BTC reached new highs.',
    url: 'https://example.com/news/btc-surge?utm_source=feed',
    source: 'CoinDesk',
    publishedAt: 1710000000000,
  };

  const item = normalizeRawItem(raw);
  assert.equal(item.title, 'Bitcoin Surges Past $90,000 on Institutional Inflows');
  assert.equal(item.canonicalUrl, 'https://example.com/news/btc-surge');
  assert.equal(item.source, 'CoinDesk');
  assert.ok(item.id.length >= 16);
});

test('publisher feed parser supports RSS and filters broad feeds to crypto stories', () => {
  const xml = `
    <rss><channel>
      <item><title>Bitcoin rallies after ETF inflows</title><link>https://news.test/btc</link><description>BTC and crypto markets gained.</description><pubDate>Mon, 01 Sep 2025 10:00:00 GMT</pubDate></item>
      <item><title>Airline reports quarterly earnings</title><link>https://news.test/airline</link><description>Passenger revenue increased.</description><pubDate>Mon, 01 Sep 2025 09:00:00 GMT</pubDate></item>
    </channel></rss>`;
  const parsed = parseRssXml(xml, 'Broad Publisher', true);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Bitcoin rallies after ETF inflows');
  assert.equal(parsed[0].source, 'Broad Publisher');
});

test('publisher feed parser supports Atom link and updated fields', () => {
  const xml = `
    <feed>
      <entry><title>Ethereum upgrade reaches mainnet</title><link href="https://news.test/eth"/><summary>Ethereum validators adopted the release.</summary><updated>2025-09-01T10:00:00Z</updated></entry>
    </feed>`;
  const parsed = parseRssXml(xml, 'Atom Publisher');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].url, 'https://news.test/eth');
  assert.equal(parsed[0].source, 'Atom Publisher');
});

// ── 2. Entity Resolver Tests ──

test('resolveEntities identifies crypto assets by symbol and name', () => {
  const title = 'Bitcoin jumps while Ethereum holds support';
  const summary = 'Traders are watching BTC and ETH closely.';
  const { primaryAsset, relatedAssets } = resolveEntities(title, summary);
  assert.equal(primaryAsset, 'BTC');
  assert.ok(relatedAssets.includes('BTC'));
  assert.ok(relatedAssets.includes('ETH'));
});

test('resolveEntities disambiguates collision words from genuine tokens', () => {
  // Common english words like "near" or "maker" without crypto context
  const text1 = 'Prices were near the resistance band as maker volume declined';
  const res1 = resolveEntities(text1, '');
  assert.equal(res1.primaryAsset, null);
  assert.ok(!res1.relatedAssets.includes('NEAR'));
  assert.ok(!res1.relatedAssets.includes('MKR'));

  // Genuine token mention with explicit context
  const text2 = 'NEAR protocol token rallies 15% following mainnet upgrade';
  const res2 = resolveEntities(text2, 'Layer 1 blockchain near foundation announces update.');
  assert.equal(res2.primaryAsset, 'NEAR');
  assert.ok(res2.relatedAssets.includes('NEAR'));
});

test('calculateMentionsCount accurately counts intersections with user watchlist', () => {
  const watchlist = new Set(['BTC', 'ETH', 'SOL']);
  assert.equal(calculateMentionsCount(['BTC'], watchlist), 1);
  assert.equal(calculateMentionsCount(['BTC', 'ETH', 'DOGE'], watchlist), 2);
  assert.equal(calculateMentionsCount(['ADA', 'XRP'], watchlist), 0);
});

// ── 3. Taxonomy Tagger Tests ──

test('tagArticleTaxonomy correctly tags MACRO events', () => {
  const title = 'Fed Signals Interest Rate Cuts as Inflation Cools and Treasury Yields Slide';
  const res = tagArticleTaxonomy(title, 'Federal reserve chair powell remarks on rate cut.');
  assert.ok(res.categories.includes('MACRO'));
});

test('tagArticleTaxonomy correctly tags CRYPTO_POLICY events', () => {
  const title = 'SEC Files Lawsuit Against Crypto Exchange Over Staking Program';
  const res = tagArticleTaxonomy(title, 'Regulatory crackdown and legal compliance in congress.');
  assert.ok(res.categories.includes('CRYPTO_POLICY'));
});

test('tagArticleTaxonomy correctly tags MARKET_STRUCTURE events', () => {
  const title = '$500M in Liquidations as Flash Crash Hits Crypto Derivatives Exchanges';
  const res = tagArticleTaxonomy(title, 'Binance and Bybit saw massive futures open interest unwind.');
  assert.ok(res.categories.includes('MARKET_STRUCTURE'));
});

test('tagArticleTaxonomy evaluates directional bullish vs bearish sentiment', () => {
  const bullish = tagArticleTaxonomy('Bitcoin skyrockets to all-time high amid massive ETF inflows', 'Record bull market rally.');
  assert.equal(bullish.sentiment, 'bullish');
  assert.ok(bullish.sentimentScore > 0);

  const bearish = tagArticleTaxonomy('DeFi protocol hacked for $80 million in flash loan exploit, tokens plunge', 'Worst crash of the quarter.');
  assert.equal(bearish.sentiment, 'bearish');
  assert.ok(bearish.sentimentScore < 0);

  const neutral = tagArticleTaxonomy('Federal Reserve meeting scheduled for Wednesday afternoon', 'Routine policy announcement.');
  assert.equal(neutral.sentiment, 'neutral');
});

// ── 4. Clusterer & Deduplication Tests ──

test('deduplicateAndClusterArticles merges syndicated news across multiple sources within 24h', () => {
  const now = Date.now();
  const rawItems = [
    {
      id: 'news-1',
      title: 'Bitcoin Rises as Spot ETF Inflows Reach New Weekly Record',
      summary: 'BTC gained 3% on Monday following $1B inflows.',
      url: 'https://source-a.com/bitcoin-rises-etf',
      canonicalUrl: 'https://source-a.com/bitcoin-rises-etf',
      source: 'Source A',
      publishedAt: now - 3600000,
    },
    {
      id: 'news-2',
      title: 'Bitcoin rises after spot ETF inflows hit new weekly record',
      summary: 'Spot ETF inflows hit record highs pushing BTC up.',
      url: 'https://source-b.com/bitcoin-etf-record',
      canonicalUrl: 'https://source-b.com/bitcoin-etf-record',
      source: 'Source B',
      publishedAt: now - 1800000,
    },
    {
      id: 'news-3',
      title: 'Ethereum Staking Participation Reaches All-Time High',
      summary: 'Over 30 million ETH is now deposited in proof of stake.',
      url: 'https://source-c.com/eth-staking-ath',
      canonicalUrl: 'https://source-c.com/eth-staking-ath',
      source: 'Source C',
      publishedAt: now - 1000000,
    },
  ];

  const clustered = deduplicateAndClusterArticles(rawItems);
  // News 1 and 2 should be clustered together into 1 story with clusterSize 2
  assert.equal(clustered.length, 2);

  const btcCluster = clustered.find((c) => c.primaryAsset === 'BTC');
  assert.ok(btcCluster);
  assert.equal(btcCluster.clusterSize, 2);
  assert.equal(btcCluster.sources.length, 2);
  assert.ok(btcCluster.sources.some((s) => s.source === 'Source A'));
  assert.ok(btcCluster.sources.some((s) => s.source === 'Source B'));

  const ethCluster = clustered.find((c) => c.primaryAsset === 'ETH');
  assert.ok(ethCluster);
  assert.equal(ethCluster.clusterSize, 1);
});

test('symbol extraction normalizes pair and exchange-prefixed queries', () => {
  const sanitize = (symbol: string) => {
    const cleanSym = symbol.trim().toUpperCase().replace(/^[A-Z0-9]+:/, '');
    const stripped = cleanSym.replace(/[-/_]/g, '').replace(/USDT$|USD$|USDC$/i, '');
    return stripped || cleanSym.replace(/[-/_]/g, '');
  };

  assert.equal(sanitize('BTC'), 'BTC');
  assert.equal(sanitize('BTC-USDT'), 'BTC');
  assert.equal(sanitize('BINANCE:BTCUSDT'), 'BTC');
  assert.equal(sanitize('OKX:SOL-USDC'), 'SOL');
  assert.equal(sanitize('USDT'), 'USDT');
  assert.equal(sanitize('USDC'), 'USDC');
});
