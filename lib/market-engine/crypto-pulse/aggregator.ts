import {
  CryptoMarketPulseData,
  MarketPulseGlobal,
  MoverItem,
  TopCryptoItem,
  CompositeCryptoAsset,
  VenueTickerItem,
  PulseVenue,
} from './types';
import {
  CRYPTO_TAGS,
  CRYPTO_NAMES,
  FAST_CRYPTO_LOGOS,
  LEGACY_COINS,
  STABLECOIN_BASES,
} from './constants';
import { state } from './state';
import { isVerifiedCanonical, resolveCanonicalAssetId } from './canonical';
import {
  formatCurrencyCompact,
  formatCryptoPrice,
  calculateTurnover,
  calculateMedianTurnover,
  calculateVolatilityScore,
} from './analytics';
import { ensureStablecoinFxReady, fxRateToUsd } from './fx';
import { fetchBinanceTickers, getBinanceLogoMap } from './venues/binance';
import { fetchOkxTickers, getOkxNewListings } from './venues/okx';
import { fetchBitgetTickers } from './venues/bitget';
import { fetchKrakenTickers } from './venues/kraken';
import { fetchBybitTickers } from './venues/bybit';
import { fetchGlobalMacroMetrics } from './aggregators/macro';
import { fetchFearAndGreed } from './aggregators/sentiment';
import { getBinanceMultiTimeframe } from './aggregators/multi-timeframe';
import { fetchTopCoinsSnapshot } from './aggregators/top-coins';

/**
 * Core Aggregator: pull and normalize exchange data across five CEX venues,
 * with separately attributed aggregate-market and metadata providers.
 */
export async function refreshCryptoMarketPulse(): Promise<CryptoMarketPulseData> {
  const now = Date.now();

  try {
    // Phase 0: Only stablecoin FX is required by the contributing venues.
    // Fiat pairs remain lazy so unrelated Yahoo lookups cannot delay this page.
    await ensureStablecoinFxReady();

    const [
      fngData,
      binanceTickers,
      okxTickers,
      bitgetTickers,
      krakenTickers,
      bybitTickers,
      globalMacro,
      exchangeLogos,
      okxNewListings,
      topCoinsSnapshot,
    ] = await Promise.all([
      fetchFearAndGreed(),
      fetchBinanceTickers(),
      fetchOkxTickers(),
      fetchBitgetTickers(),
      fetchKrakenTickers(),
      fetchBybitTickers(),
      fetchGlobalMacroMetrics(),
      getBinanceLogoMap(),
      getOkxNewListings(),
      fetchTopCoinsSnapshot(),
    ]);

    // Active venues tracking based on actual snapshot status (only 'fresh' venues contribute)
    const trackedVenues: PulseVenue[] = [];
    const venueStatus: MarketPulseGlobal['venueStatus'] = {
      Binance: {
        status: state.venueSnapshots.Binance.status,
        marketsCount: binanceTickers.length,
        lastSuccessAt: state.venueSnapshots.Binance.fetchedAt,
      },
      OKX: {
        status: state.venueSnapshots.OKX.status,
        marketsCount: okxTickers.length,
        lastSuccessAt: state.venueSnapshots.OKX.fetchedAt,
      },
      Bitget: {
        status: state.venueSnapshots.Bitget.status,
        marketsCount: bitgetTickers.length,
        lastSuccessAt: state.venueSnapshots.Bitget.fetchedAt,
      },
      Kraken: {
        status: state.venueSnapshots.Kraken.status,
        marketsCount: krakenTickers.length,
        lastSuccessAt: state.venueSnapshots.Kraken.fetchedAt,
      },
      Bybit: {
        status: state.venueSnapshots.Bybit.status,
        marketsCount: bybitTickers.length,
        lastSuccessAt: state.venueSnapshots.Bybit.fetchedAt,
      },
    };

    if (state.venueSnapshots.Binance.status === 'fresh' && binanceTickers.length > 0) trackedVenues.push('Binance');
    if (state.venueSnapshots.OKX.status === 'fresh' && okxTickers.length > 0) trackedVenues.push('OKX');
    if (state.venueSnapshots.Bitget.status === 'fresh' && bitgetTickers.length > 0) trackedVenues.push('Bitget');
    if (state.venueSnapshots.Kraken.status === 'fresh' && krakenTickers.length > 0) trackedVenues.push('Kraken');
    if (state.venueSnapshots.Bybit.status === 'fresh' && bybitTickers.length > 0) trackedVenues.push('Bybit');

    // Combine ONLY fresh contributing tickers
    const contributingTickers: VenueTickerItem[] = [
      ...binanceTickers,
      ...okxTickers,
      ...bitgetTickers,
      ...krakenTickers,
      ...bybitTickers,
    ];

    // Group tickers by canonical asset ID (resolving symbol collisions before aggregation)
    const assetMap = new Map<string, VenueTickerItem[]>();
    let totalMarketsCount = 0;
    let totalTrackedCexVolumeUsd = 0;

    for (const t of contributingTickers) {
      // Invariant: Non-crypto asset classes (tokenized equities/ETFs, RWA) must NEVER enter Crypto Market Pulse
      if (t.assetClass !== 'crypto') continue;

      totalMarketsCount++;
      if (t.quoteVolume24hUsd !== null && t.quoteVolume24hUsd > 0) {
        totalTrackedCexVolumeUsd += t.quoteVolume24hUsd;
      }

      let list = assetMap.get(t.canonicalId);
      if (!list) {
        list = [];
        assetMap.set(t.canonicalId, list);
      }
      list.push(t);
    }

    // Deduplicate into CompositeCryptoAsset map with Volume-Weighted composite change
    const compositeMap = new Map<string, CompositeCryptoAsset>();
    const compositeBySymbol = new Map<string, CompositeCryptoAsset>();
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;

    for (const [canonicalId, tickers] of assetMap.entries()) {
      // Invariant: Native currency must NEVER silently become "USD".
      // Only tickers with valid observed FX rates can participate in USD composites.
      const usableTickers = tickers.filter(
        t => t.priceUsd !== null && t.priceUsd > 0 && t.quoteVolume24hUsd !== null && t.quoteVolume24hUsd >= 0
      );

      // If no ticker can be normalized to USD via observed FX, exclude from USD composites
      if (usableTickers.length === 0) continue;

      let assetUsdVol = 0;
      let weightedChangeSum = 0;
      let maxVenueVolUsd = -1;
      let primaryTicker = usableTickers[0];
      const venuesSet = new Set<PulseVenue>();

      for (const t of usableTickers) {
        venuesSet.add(t.venue);
        if (t.quoteVolume24hUsd !== null && t.quoteVolume24hUsd > 0) {
          assetUsdVol += t.quoteVolume24hUsd;
          weightedChangeSum += t.change24h * t.quoteVolume24hUsd;
          if (t.quoteVolume24hUsd > maxVenueVolUsd) {
            maxVenueVolUsd = t.quoteVolume24hUsd;
            primaryTicker = t;
          }
        }
      }

      // Volume-weighted change across normalized USD volume
      const compositeChange = assetUsdVol > 0
        ? weightedChangeSum / assetUsdVol
        : usableTickers.reduce((acc, t) => acc + t.change24h, 0) / usableTickers.length;

      // Primary venue price strictly in USD — NEVER unnormalized native number
      const finalPrice = primaryTicker.priceUsd!;
      const primaryFx = fxRateToUsd(primaryTicker.quote);
      const finalHigh = (primaryFx !== null && primaryTicker.high24h > 0) ? primaryTicker.high24h * primaryFx : finalPrice;
      const finalLow = (primaryFx !== null && primaryTicker.low24h > 0) ? primaryTicker.low24h * primaryFx : finalPrice;

      // Authentic Breadth: Exactly 1 vote per unique asset
      if (compositeChange > 0.05) upCount++;
      else if (compositeChange < -0.05) downCount++;
      else flatCount++;

      const upperBase = primaryTicker.base.toUpperCase();
      const isVerified = isVerifiedCanonical(canonicalId);
      const topCoin = isVerified
        ? (topCoinsSnapshot.get(canonicalId) || topCoinsSnapshot.get(upperBase))
        : undefined;
      // Real market cap from aggregator only — NO arbitrary supply multiplier
      const coinMcap = topCoin && topCoin.marketCap > 0 ? topCoin.marketCap : null;

      const officialLogo = FAST_CRYPTO_LOGOS[upperBase]
        || exchangeLogos.get(upperBase)
        || topCoin?.logoUrl
        || `https://static.okx.com/cdn/oksupport/asset/currency/icon/${primaryTicker.base.toLowerCase()}.png`;

      const compAsset: CompositeCryptoAsset = {
        base: primaryTicker.base,
        canonicalId,
        primaryQuote: primaryTicker.quote,
        assetClass: 'crypto',
        price: finalPrice,
        priceFormatted: formatCryptoPrice(finalPrice),
        change24h: compositeChange,
        high24h: finalHigh,
        low24h: finalLow,
        volume24h: assetUsdVol,
        volumeFormatted: formatCurrencyCompact(assetUsdVol),
        primaryVenue: primaryTicker.venue,
        venues: Array.from(venuesSet),
        tag: CRYPTO_TAGS[upperBase],
        logoUrl: officialLogo,
        marketCap: coinMcap,
      };

      compositeMap.set(canonicalId, compAsset);
      if (!compositeBySymbol.has(upperBase)) {
        compositeBySymbol.set(upperBase, compAsset);
      }
    }

    state.compositesByCanonical = compositeMap;
    state.compositesByBase = compositeBySymbol;

    // ── Global Macro Metrics ───────────────────────────────────────────
    let totalCap: number | null = null;
    let capChange24h: number | null = null;
    let volume24h: number | null = null;
    let btcDominance: number | null = null;
    let macroStatus: MarketPulseGlobal['macroStatus'] = 'unavailable';
    let macroUpdatedAt: number | null = null;

    if (globalMacro && globalMacro.totalCap > 0 && globalMacro.volume24h > 0) {
      totalCap = globalMacro.totalCap;
      volume24h = globalMacro.volume24h;
      btcDominance = globalMacro.btcDominance;
      capChange24h = globalMacro.capChange24h;
      macroStatus = globalMacro.status;
      macroUpdatedAt = globalMacro.fetchedAt;
    }

    const volumeCapRatio = totalCap && volume24h && totalCap > 0
      ? Number(((volume24h / totalCap) * 100).toFixed(1))
      : null;

    const btcAsset = compositeMap.get('bitcoin') || compositeBySymbol.get('BTC');

    const global: MarketPulseGlobal = {
      totalCap,
      totalCapFormatted: totalCap !== null ? formatCurrencyCompact(totalCap) : null,
      capChange24h,
      volume24h,
      volume24hFormatted: volume24h !== null ? formatCurrencyCompact(volume24h) : null,
      volumeCapRatio,
      btcDominance,
      macroStatus,
      macroUpdatedAt,
      btc: {
        price: btcAsset?.price ?? null,
        priceFormatted: btcAsset?.priceFormatted ?? null,
        change24h: btcAsset ? Number(btcAsset.change24h.toFixed(2)) : null,
        venue: (btcAsset?.primaryVenue?.toLowerCase() as 'binance' | 'okx' | 'bitget' | 'kraken' | 'bybit') ?? null,
      },
      trackedVenues,
      venueStatus,
      trackedSpotVolume24h: totalTrackedCexVolumeUsd > 0 ? totalTrackedCexVolumeUsd : null,
      trackedSpotVolume24hFormatted: totalTrackedCexVolumeUsd > 0 ? formatCurrencyCompact(totalTrackedCexVolumeUsd) : null,
      trackedMarketsCount: totalMarketsCount,
      uniqueAssetsCount: compositeMap.size,
      breadth: {
        totalAssets: compositeMap.size,
        totalPairs: totalMarketsCount,
        up: upCount,
        down: downCount,
        flat: flatCount,
        source: trackedVenues.length > 0
          ? `${trackedVenues.join(' + ')} spot markets`
          : 'Exchange breadth unavailable',
      },
      fearAndGreed: fngData,
    };

    // ── Build Movers Lists (1 Row Per Unique Coin) ──────────────────────
    const allComposites = Array.from(compositeMap.values());
    // Minimum 24h volume floor ($500k) to eliminate micro-cap, thin-liquidity pump-and-dump pairs (e.g. 2U2, B3, SNEK) from hijacking top movers
    const MIN_MOVER_VOLUME_USD = 500_000;
    const rawLiquidComposites = allComposites.filter(c => c.volume24h >= MIN_MOVER_VOLUME_USD && c.price > 0);
    const candidatePool = rawLiquidComposites.length >= 50
      ? rawLiquidComposites
      : allComposites.filter(c => c.volume24h >= 100_000 && c.price > 0);

    // Group by base symbol (e.g. 'PUMP', 'BTC', 'ETH') so each coin has exactly 1 row.
    // Pick the composite from the highest-volume venue or verified canonical ID,
    // and combine venues and aggregate volume across venues.
    const baseToBestComposite = new Map<string, CompositeCryptoAsset>();
    for (const c of candidatePool) {
      const baseKey = c.base.toUpperCase();
      const existing = baseToBestComposite.get(baseKey);
      if (!existing) {
        baseToBestComposite.set(baseKey, { ...c, venues: [...c.venues] });
      } else {
        const mergedVenues = Array.from(new Set([...existing.venues, ...c.venues]));
        const totalVol = existing.volume24h + c.volume24h;
        if (c.volume24h > existing.volume24h) {
          baseToBestComposite.set(baseKey, {
            ...c,
            volume24h: totalVol,
            volumeFormatted: formatCurrencyCompact(totalVol),
            venues: mergedVenues,
          });
        } else {
          existing.volume24h = totalVol;
          existing.volumeFormatted = formatCurrencyCompact(totalVol);
          existing.venues = mergedVenues;
        }
      }
    }
    const liquidComposites = Array.from(baseToBestComposite.values());

    // Multi-timeframe rolling window from exchange klines/ticker API
    const binanceSymbolsSet = new Set(binanceTickers.map(t => t.symbol));
    const sortedBy24h = [...liquidComposites].sort((a, b) => b.change24h - a.change24h);
    const topGainersCandidates = sortedBy24h.slice(0, 35);
    const topLosersCandidates = sortedBy24h.slice(-35).reverse();
    const topVolumeCandidates = [...liquidComposites].sort((a, b) => b.volume24h - a.volume24h).slice(0, 20);

    const candidateSymbols: string[] = [];
    const tryAddBase = (base: string, quote?: string) => {
      const bUpper = base.toUpperCase();
      if (quote && binanceSymbolsSet.has(`${bUpper}${quote.toUpperCase()}`)) {
        candidateSymbols.push(`${bUpper}${quote.toUpperCase()}`);
        return;
      }
      if (binanceSymbolsSet.has(`${bUpper}USDT`)) {
        candidateSymbols.push(`${bUpper}USDT`);
        return;
      }
      if (binanceSymbolsSet.has(`${bUpper}USDC`)) {
        candidateSymbols.push(`${bUpper}USDC`);
      }
    };

    const majorBases = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'SUI', 'BCH', 'NEAR', 'LTC'];
    for (const b of majorBases) tryAddBase(b);
    for (const c of topGainersCandidates) tryAddBase(c.base, c.primaryQuote);
    for (const c of topLosersCandidates) tryAddBase(c.base, c.primaryQuote);
    for (const c of topVolumeCandidates) tryAddBase(c.base, c.primaryQuote);
    for (const i of okxNewListings.slice(0, 10)) tryAddBase(i.base);

    const uniqueCandidateSymbols = Array.from(new Set(candidateSymbols)).slice(0, 100);
    const multiTf = await getBinanceMultiTimeframe(uniqueCandidateSymbols);

    // Calculate median turnover across liquid non-stablecoin assets with REAL market caps
    const liquidTurnovers: number[] = [];
    for (const c of liquidComposites) {
      if (STABLECOIN_BASES.has(c.base)) continue;
      const t = calculateTurnover(c.volume24h, c.marketCap);
      if (t !== null && t > 0) {
        liquidTurnovers.push(t);
      }
    }
    const medianTurnover = calculateMedianTurnover(liquidTurnovers);

    const buildMoverItem = (c: CompositeCryptoAsset, rank: number, customMultiple?: number): MoverItem => {
      const topCoin = topCoinsSnapshot.get(c.canonicalId) || topCoinsSnapshot.get(c.base);
      const isStable = STABLECOIN_BASES.has(c.base);

      // Real 1h / 7d observation or null — NEVER synthetic 0.08 / 1.8 multiplier
      const real1h = multiTf.map1h.get(c.base) ?? topCoin?.change1h ?? null;
      const real7d = multiTf.map7d.get(c.base) ?? topCoin?.change7d ?? null;

      // Turnover multiple against median (only when marketCap is confirmed)
      let multiple: number | null = null;
      if (customMultiple !== undefined) {
        multiple = customMultiple;
      } else if (!isStable && c.marketCap !== null && c.marketCap > 0 && c.volume24h > 0 && medianTurnover !== null && medianTurnover > 0) {
        const t = calculateTurnover(c.volume24h, c.marketCap);
        if (t !== null && t > 0) {
          multiple = Number((t / medianTurnover).toFixed(1));
        }
      }

      return {
        rank,
        pair: `${c.base}-${c.primaryQuote}`,
        base: c.base,
        quote: c.primaryQuote,
        canonicalId: c.canonicalId,
        assetClass: c.assetClass,
        tag: c.tag,
        logoUrl: c.logoUrl,
        price: c.price,
        priceFormatted: c.priceFormatted,
        change1h: real1h,
        change24h: Number(c.change24h.toFixed(2)),
        change7d: real7d,
        volume24h: c.volume24h,
        volumeFormatted: c.volumeFormatted,
        volumeMultiple: multiple !== null ? Math.max(0.1, Math.min(99.9, multiple)) : null,
        primaryVenue: c.primaryVenue,
        venues: c.venues,
      };
    };

    // Gainers: 24h, 1h, 7d
    const gainers24h = [...liquidComposites]
      .filter(c => c.change24h > 0)
      .sort((a, b) => b.change24h - a.change24h)
      .slice(0, 50)
      .map((c, idx) => buildMoverItem(c, idx + 1));

    // 1h and 7d only rank assets with ACTUAL 1h/7d observations
    const observed1h = [...liquidComposites]
      .map(c => {
        const topCoin = topCoinsSnapshot.get(c.canonicalId) || topCoinsSnapshot.get(c.base);
        const r1h = multiTf.map1h.get(c.base) ?? topCoin?.change1h ?? null;
        return { c, change1h: r1h };
      })
      .filter((x): x is { c: CompositeCryptoAsset; change1h: number } => x.change1h !== null);

    const gainers1h = observed1h
      .filter(x => x.change1h > 0)
      .sort((a, b) => b.change1h - a.change1h)
      .slice(0, 50)
      .map((x, idx) => buildMoverItem(x.c, idx + 1));

    const observed7d = [...liquidComposites]
      .map(c => {
        const topCoin = topCoinsSnapshot.get(c.canonicalId) || topCoinsSnapshot.get(c.base);
        const r7d = multiTf.map7d.get(c.base) ?? topCoin?.change7d ?? null;
        return { c, change7d: r7d };
      })
      .filter((x): x is { c: CompositeCryptoAsset; change7d: number } => x.change7d !== null);

    const gainers7d = observed7d
      .filter(x => x.change7d > 0)
      .sort((a, b) => b.change7d - a.change7d)
      .slice(0, 50)
      .map((x, idx) => buildMoverItem(x.c, idx + 1));

    // Losers: 24h, 1h, 7d
    const losers24h = [...liquidComposites]
      .filter(c => c.change24h < 0)
      .sort((a, b) => a.change24h - b.change24h)
      .slice(0, 50)
      .map((c, idx) => buildMoverItem(c, idx + 1));

    const negative1h = observed1h.filter(x => x.change1h < 0).sort((a, b) => a.change1h - b.change1h);
    const losers1hCandidates = negative1h.length >= 10
      ? negative1h
      : observed1h.sort((a, b) => a.change1h - b.change1h);

    const losers1h = losers1hCandidates
      .slice(0, 50)
      .map((x, idx) => buildMoverItem(x.c, idx + 1));

    const negative7d = observed7d.filter(x => x.change7d < 0).sort((a, b) => a.change7d - b.change7d);
    // If fewer than 10 coins are strictly negative (e.g. broad market 7d uptrend),
    // show lowest 7d performers (ascending) so the Losers table remains informative
    const losers7dCandidates = negative7d.length >= 10
      ? negative7d
      : observed7d.sort((a, b) => a.change7d - b.change7d);

    const losers7d = losers7dCandidates
      .slice(0, 50)
      .map((x, idx) => buildMoverItem(x.c, idx + 1));

    // Volume Leaders: Highest aggregate 24h volume across all venues
    const volumeMovers = [...liquidComposites]
      .sort((a, b) => b.volume24h - a.volume24h)
      .slice(0, 50)
      .map((c, idx) => buildMoverItem(c, idx + 1));

    // Volatility: largest move based only on observed values
    const volatilityMovers = [...liquidComposites]
      .map(c => {
        const isVerified = isVerifiedCanonical(c.canonicalId);
        const topCoin = isVerified ? (topCoinsSnapshot.get(c.canonicalId) || topCoinsSnapshot.get(c.base)) : undefined;
        const r1h = multiTf.map1h.get(c.base) ?? topCoin?.change1h ?? null;
        const r7d = multiTf.map7d.get(c.base) ?? topCoin?.change7d ?? null;
        const vScore = calculateVolatilityScore(r1h, c.change24h, r7d);
        return { c, vScore };
      })
      .sort((a, b) => b.vScore - a.vScore)
      .slice(0, 50)
      .map((x, idx) => buildMoverItem(x.c, idx + 1));

    // New Listings: True newly listed pairs from exchange instruments only (NO fake modernTokens fallback)
    const newListings: MoverItem[] = [];
    const seenNew = new Set<string>();

    for (const item of okxNewListings) {
      if (newListings.length >= 50) break;
      if (LEGACY_COINS.has(item.base)) continue;
      const canonicalId = resolveCanonicalAssetId(
        'OKX',
        item.base,
        `${item.base}-${item.quote}`
      );
      const c = compositeMap.get(canonicalId) || baseToBestComposite.get(item.base.toUpperCase());
      if (c && c.price > 0 && !seenNew.has(c.base.toUpperCase())) {
        seenNew.add(c.base.toUpperCase());
        newListings.push(buildMoverItem(c, newListings.length + 1));
      }
    }

    // Unusual: Pairlens institutional turnover ratio multiple — ranked by turnover multiple against median
    const unusualMovers = [...liquidComposites]
      .filter(c => !STABLECOIN_BASES.has(c.base) && c.volume24h >= MIN_MOVER_VOLUME_USD && c.marketCap !== null && c.marketCap > 0)
      .map(c => {
        const t = calculateTurnover(c.volume24h, c.marketCap);
        const mult = (t !== null && medianTurnover !== null && medianTurnover > 0)
          ? Number((t / medianTurnover).toFixed(1))
          : null;
        return { c, mult };
      })
      .filter((x): x is { c: CompositeCryptoAsset; mult: number } => x.mult !== null && x.mult > 0)
      .sort((a, b) => b.mult - a.mult || b.c.volume24h - a.c.volume24h)
      .slice(0, 50)
      .map((item, idx) => buildMoverItem(item.c, idx + 1, item.mult));

    // ── Top Cryptocurrencies by Market Cap ─────────────────────────────
    // Prefer actual aggregator ranking and market caps from CoinGecko
    const topCoins: TopCryptoItem[] = [];
    if (topCoinsSnapshot.size > 0) {
      const seenIds = new Set<string>();
      const sortedCg = Array.from(topCoinsSnapshot.values())
        .filter(c => {
          if (seenIds.has(c.id)) return false;
          seenIds.add(c.id);
          return c.marketCap > 0;
        })
        .sort((a, b) => b.marketCap - a.marketCap)
        .slice(0, 20);

      for (let i = 0; i < sortedCg.length; i++) {
        const cg = sortedCg[i];
        const composite = compositeMap.get(cg.id) || compositeBySymbol.get(cg.symbol.toUpperCase());
        const price = composite?.price ?? cg.currentPrice ?? null;
        const change24h = composite ? composite.change24h : (cg.change24h ?? null);
        const volume24h = composite ? composite.volume24h : (cg.totalVolume ?? null);

        topCoins.push({
          rank: i + 1,
          symbol: cg.symbol,
          name: cg.name,
          pair: `${cg.symbol}-${composite?.primaryQuote || 'USDT'}`,
          price,
          priceFormatted: price !== null ? formatCryptoPrice(price) : null,
          change24h: change24h !== null ? Number(change24h.toFixed(2)) : null,
          volume24h,
          volumeFormatted: volume24h !== null ? formatCurrencyCompact(volume24h) : null,
          marketCap: cg.marketCap > 0 ? cg.marketCap : null,
          marketCapFormatted: cg.marketCap > 0 ? formatCurrencyCompact(cg.marketCap) : null,
          logoUrl: cg.logoUrl || FAST_CRYPTO_LOGOS[cg.symbol],
          primaryVenue: composite?.primaryVenue,
          venues: composite?.venues,
        });
      }
    } else {
      // Honest fallback when CoinGecko is completely unavailable:
      // Show top liquid exchange composites sorted by tracked volume — NEVER fabricate market caps with stale supplies
      const topLiquid = [...liquidComposites]
        .sort((a, b) => b.volume24h - a.volume24h)
        .slice(0, 20);

      for (let i = 0; i < topLiquid.length; i++) {
        const c = topLiquid[i];
        topCoins.push({
          rank: i + 1,
          symbol: c.base,
          name: CRYPTO_NAMES[c.base] || c.base,
          pair: `${c.base}-${c.primaryQuote}`,
          price: c.price,
          priceFormatted: c.priceFormatted,
          change24h: Number(c.change24h.toFixed(2)),
          volume24h: c.volume24h,
          volumeFormatted: c.volumeFormatted,
          marketCap: null,
          marketCapFormatted: null,
          logoUrl: c.logoUrl,
          primaryVenue: c.primaryVenue,
          venues: c.venues,
        });
      }
    }

    state.cachedPulseData = {
      global,
      movers: {
        gainers: gainers24h,
        gainers1h,
        gainers7d,
        losers: losers24h,
        losers1h,
        losers7d,
        volume: volumeMovers,
        volatility: volatilityMovers,
        newListings,
        unusual: unusualMovers,
      },
      topCoins,
      lastUpdated: now,
    };

    state.cacheExpiresAt = now + 45_000;
    return state.cachedPulseData;
  } catch (err) {
    console.error('[CryptoMarketPulse] Error aggregating multi-exchange data:', err);
    if (state.cachedPulseData) return state.cachedPulseData;
    throw err;
  }
}

/**
 * Public accessor with Stale-While-Revalidate (SWR):
 * Instant response if cache exists, background refresh on expiration
 */
export async function getCryptoMarketPulse(): Promise<CryptoMarketPulseData> {
  const now = Date.now();
  if (state.cachedPulseData && now < state.cacheExpiresAt) {
    return state.cachedPulseData;
  }

  // If cache is stale but exists, return stale immediately and trigger background refresh
  if (state.cachedPulseData) {
    if (!state.pulseRefreshPromise) {
      state.pulseRefreshPromise = refreshCryptoMarketPulse().finally(() => {
        state.pulseRefreshPromise = null;
      });
    }
    return state.cachedPulseData;
  }

  // Cold start: await initial refresh
  if (!state.pulseRefreshPromise) {
    state.pulseRefreshPromise = refreshCryptoMarketPulse().finally(() => {
      state.pulseRefreshPromise = null;
    });
  }

  return await state.pulseRefreshPromise;
}

/**
 * Resolves any cryptocurrency asset across the multi-exchange pulse universe
 * (Binance, OKX, Bitget, Kraken, Bybit) with real volume-weighted prices,
 * 24h change, high/low, trading venues, market cap, and official logo.
 */
export async function findCryptoAsset(symbolOrBase: string): Promise<CompositeCryptoAsset | null> {
  if (!symbolOrBase) return null;

  let decoded = symbolOrBase;
  try {
    decoded = decodeURIComponent(symbolOrBase);
  } catch {}

  const clean = decoded
    .trim()
    .toUpperCase()
    .replace(/^(BINANCE|OKX|COINBASE|BYBIT|BITGET|KRAKEN|CRYPTO|HTX|UPBIT):/i, '')
    .replace(/[-/_]/g, '');

  let base = clean;
  if (clean === 'USDC' || clean === 'USDT') {
    base = clean;
  } else if (clean.length > 4 && clean.endsWith('USDT')) {
    base = clean.slice(0, -4);
  } else if (clean.length > 4 && clean.endsWith('USDC')) {
    base = clean.slice(0, -4);
  } else if (clean.length > 3 && clean.endsWith('USD')) {
    base = clean.slice(0, -3);
  }

  // 1. Fast path: check in-memory composites from active pulse
  if (state.compositesByBase?.has(base)) {
    return state.compositesByBase.get(base)!;
  }

  // 2. If pulse not loaded yet or cache empty, trigger getCryptoMarketPulse()
  if (!state.compositesByBase || state.compositesByBase.size === 0) {
    await getCryptoMarketPulse().catch(() => null);
    if (state.compositesByBase?.has(base)) {
      return state.compositesByBase.get(base)!;
    }
  }

  // 3. Fallback: check across raw venue snapshots (Binance, OKX, Bitget, Kraken, Bybit)
  const venues: PulseVenue[] = ['Binance', 'OKX', 'Bitget', 'Kraken', 'Bybit'];
  for (const venue of venues) {
    const snap = state.venueSnapshots[venue];
    if (!snap?.data || snap.data.length === 0) continue;
    const ticker = snap.data.find(
      t => t.base.toUpperCase() === base || t.symbol.toUpperCase() === clean
    );
    if (ticker) {
      const price = ticker.priceUsd ?? ticker.price;
      const logo = FAST_CRYPTO_LOGOS[base]
        || state.binanceLogoMap.get(base)
        || `https://static.okx.com/cdn/oksupport/asset/currency/icon/${ticker.base.toLowerCase()}.png`;

      return {
        base: ticker.base,
        canonicalId: ticker.canonicalId,
        primaryQuote: ticker.quote,
        assetClass: ticker.assetClass,
        price,
        priceFormatted: formatCryptoPrice(price),
        change24h: ticker.change24h,
        high24h: ticker.high24h,
        low24h: ticker.low24h,
        volume24h: ticker.quoteVolume24hUsd ?? ticker.quoteVolume24hNative,
        volumeFormatted: formatCurrencyCompact(ticker.quoteVolume24hUsd ?? ticker.quoteVolume24hNative),
        primaryVenue: ticker.venue,
        venues: [ticker.venue],
        tag: CRYPTO_TAGS[base],
        logoUrl: logo,
        marketCap: null,
      };
    }
  }

  return null;
}
