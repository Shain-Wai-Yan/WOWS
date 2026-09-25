/**
 * Asset Identity & Entity Resolver
 * Resolves news text to canonical WOWS Market Engine asset IDs with disambiguation
 */

export interface CanonicalAssetDef {
  symbol: string;         // Canonical ticker e.g. 'BTC'
  name: string;           // Asset full name e.g. 'Bitcoin'
  aliases: string[];      // Variations e.g. ['Bitcoin', 'BTC', 'Sats']
  isWordCollision?: boolean; // If true, requires strict context or $ prefix to prevent false positives
}

// Curated primary asset map aligned with WOWS 3,000+ symbol market engine
export const ASSET_REGISTRY: CanonicalAssetDef[] = [
  // Mega Caps
  { symbol: 'BTC', name: 'Bitcoin', aliases: ['Bitcoin', 'BTC', 'Satoshi', 'XBT'] },
  { symbol: 'ETH', name: 'Ethereum', aliases: ['Ethereum', 'Ether', 'ETH', 'Vitalik'] },
  { symbol: 'SOL', name: 'Solana', aliases: ['Solana', 'SOL'] },
  { symbol: 'BNB', name: 'BNB', aliases: ['BNB', 'Binance Coin', 'Binance Smart Chain'] },
  { symbol: 'XRP', name: 'XRP', aliases: ['XRP', 'Ripple'] },
  { symbol: 'DOGE', name: 'Dogecoin', aliases: ['Dogecoin', 'DOGE'] },
  { symbol: 'ADA', name: 'Cardano', aliases: ['Cardano', 'ADA'] },
  { symbol: 'AVAX', name: 'Avalanche', aliases: ['Avalanche', 'AVAX'] },
  { symbol: 'SUI', name: 'Sui', aliases: ['Sui Network', 'Sui Foundation', 'SUI'] },
  { symbol: 'LINK', name: 'Chainlink', aliases: ['Chainlink', 'LINK'] },
  { symbol: 'DOT', name: 'Polkadot', aliases: ['Polkadot', 'DOT'] },
  { symbol: 'NEAR', name: 'Near Protocol', aliases: ['Near Protocol', '$NEAR'], isWordCollision: true },
  { symbol: 'TRX', name: 'TRON', aliases: ['Tron', 'TRX', 'Justin Sun'] },
  { symbol: 'TON', name: 'Toncoin', aliases: ['Toncoin', 'TON', 'The Open Network'] },

  // DeFi & Infrastructure
  { symbol: 'UNI', name: 'Uniswap', aliases: ['Uniswap', 'UNI'] },
  { symbol: 'AAVE', name: 'Aave', aliases: ['Aave', 'AAVE'] },
  { symbol: 'MKR', name: 'Maker', aliases: ['MakerDAO', 'Maker', 'MKR'], isWordCollision: true },
  { symbol: 'CRV', name: 'Curve', aliases: ['Curve Finance', 'Curve DAO', 'CRV'] },
  { symbol: 'ONDO', name: 'Ondo', aliases: ['Ondo Finance', 'ONDO'] },
  { symbol: 'LDO', name: 'Lido', aliases: ['Lido DAO', 'Lido Finance', 'LDO'] },
  { symbol: 'PENDLE', name: 'Pendle', aliases: ['Pendle Finance', 'PENDLE'] },
  { symbol: 'ARB', name: 'Arbitrum', aliases: ['Arbitrum', 'ARB'] },
  { symbol: 'OP', name: 'Optimism', aliases: ['Optimism', '$OP', 'OP Mainnet'], isWordCollision: true },

  // Privacy & Payment
  { symbol: 'ZEC', name: 'Zcash', aliases: ['Zcash', 'ZEC'] },
  { symbol: 'XMR', name: 'Monero', aliases: ['Monero', 'XMR'] },
  { symbol: 'LTC', name: 'Litecoin', aliases: ['Litecoin', 'LTC'] },
  { symbol: 'BCH', name: 'Bitcoin Cash', aliases: ['Bitcoin Cash', 'BCH'] },

  // Stablecoins & RWA
  { symbol: 'USDT', name: 'Tether', aliases: ['Tether', 'USDT'] },
  { symbol: 'USDC', name: 'USD Coin', aliases: ['USDC', 'USD Coin', 'Circle'] },

  // Memes & AI
  { symbol: 'SHIB', name: 'Shiba Inu', aliases: ['Shiba Inu', 'SHIB'] },
  { symbol: 'PEPE', name: 'Pepe', aliases: ['Pepe', 'PEPE'] },
  { symbol: 'TAO', name: 'Bittensor', aliases: ['Bittensor', 'TAO'] },
  { symbol: 'RENDER', name: 'Render', aliases: ['Render Token', 'RENDER', 'RNDR'] },
  { symbol: 'HYPE', name: 'Hyperliquid', aliases: ['Hyperliquid', 'HYPE'] },

  // Crypto Equities & Proxies
  { symbol: 'COIN', name: 'Coinbase', aliases: ['Coinbase', 'COIN'] },
  { symbol: 'MSTR', name: 'MicroStrategy', aliases: ['MicroStrategy', 'MSTR', 'Saylor'] },
];

export interface ResolvedEntities {
  primaryAsset: string | null;
  relatedAssets: string[];
}

/**
 * Extracts and disambiguates assets mentioned in title and summary
 */
export function resolveEntities(
  title: string,
  summary: string,
  rawSymbols: string[] = []
): ResolvedEntities {
  const combinedText = `${title} ${summary}`;
  const assetScores = new Map<string, number>();

  // 1. Check raw symbols provided by provider (e.g. Finnhub 'related' field)
  for (const raw of rawSymbols) {
    const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const found = ASSET_REGISTRY.find((a) => a.symbol === clean);
    if (found) {
      assetScores.set(found.symbol, (assetScores.get(found.symbol) ?? 0) + 15);
    }
  }

  // 2. Scan title and summary against Canonical Registry
  for (const asset of ASSET_REGISTRY) {
    let score = assetScores.get(asset.symbol) ?? 0;

    for (const alias of asset.aliases) {
      // Disambiguation: if alias collides with common word, require word boundaries or explicit token context
      if (asset.isWordCollision && !alias.startsWith('$')) {
        const strictRegex = new RegExp(`\\b${alias}\\b\\s+(?:token|protocol|coin|crypto|network|rally|drop|price|etf)`, 'i');
        if (strictRegex.test(combinedText)) {
          score += 8;
        }
        continue;
      }

      // Check title mentions (Title mentions carry 3x weight)
      const titleRegex = new RegExp(`\\b${alias.replace('$', '\\$')}\\b`, 'i');
      if (titleRegex.test(title)) {
        score += 10;
        // Extra boost if asset appears in the first 25 characters of the title
        if (title.toLowerCase().indexOf(alias.toLowerCase()) < 25) {
          score += 5;
        }
      }

      // Check summary mentions
      const summaryRegex = new RegExp(`\\b${alias.replace('$', '\\$')}\\b`, 'i');
      if (summaryRegex.test(summary)) {
        score += 3;
      }
    }

    if (score > 0) {
      assetScores.set(asset.symbol, score);
    }
  }

  if (assetScores.size === 0) {
    return { primaryAsset: null, relatedAssets: [] };
  }

  // Sort descending by relevance score
  const sorted = Array.from(assetScores.entries()).sort((a, b) => b[1] - a[1]);
  const primary = sorted[0][1] >= 5 ? sorted[0][0] : null;
  const related = sorted.map(([sym]) => sym);

  return {
    primaryAsset: primary,
    relatedAssets: related,
  };
}

/**
 * Calculates how many assets mentioned in an article match the user's watchlist
 */
export function calculateMentionsCount(
  relatedAssets: string[],
  watchlist: Set<string> | string[]
): number {
  if (!watchlist) return 0;
  const set = watchlist instanceof Set ? watchlist : new Set(watchlist.map((s) => s.toUpperCase()));
  let count = 0;
  for (const asset of relatedAssets) {
    if (set.has(asset.toUpperCase())) {
      count++;
    }
  }
  return count;
}

