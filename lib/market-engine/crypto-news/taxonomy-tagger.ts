import type { NewsCategory, NewsSentiment } from './types.ts';

interface TaxonomyRule {
  category: NewsCategory;
  patterns: RegExp[];
  weight: number;
}

const TAXONOMY_RULES: TaxonomyRule[] = [
  {
    category: 'MACRO',
    patterns: [
      /\b(fed|federal reserve|powell|interest rates?|rate cut|rate hike|cpi|inflation|treasury|yields?|macro|gdp|recession|dollar|dxy|central bank|ecb|liquidity|jobs report|fomc)\b/i,
      /\b(bond markets?|monetary policy|yield curve|unemployment|macroeconomic)\b/i,
    ],
    weight: 2,
  },
  {
    category: 'CRYPTO_POLICY',
    patterns: [
      /\b(sec|cftc|clarity act|senator|congress|legislation|lawsuit|gensler|regulatory|regulators?|doj|subpoena|ban|crackdown|compliance|anti-money laundering|lummis)\b/i,
      /\b(etp listing|etf approval|framework|stablecoin bill|bipartisan)\b/i,
    ],
    weight: 2,
  },
  {
    category: 'MARKET_STRUCTURE',
    patterns: [
      /\b(etf inflows?|etf outflows?|spot etf|blackrock|fidelity|bitwise|grayscale|institutional|custody|open interest|liquidation|liquidated|short squeeze|futures|derivatives|cme)\b/i,
      /\b(hack|exploit|drained|stolen|white hat|malware|outage|rollback|listing|delisting|binance|coinbase|kraken|bybit|okx|bitget)\b/i,
    ],
    weight: 2,
  },
  {
    category: 'ASSET',
    patterns: [
      /\b(mainnet|upgrade|hard fork|halving|staking|staked|burn|airdrop|tokenomics|layer 2|solana|ethereum|bitcoin|testnet|defi|dex|memecoin|altseason)\b/i,
    ],
    weight: 1,
  },
];

const BULLISH_WORDS = [
  /\b(rally|rallies|breakout|surges?|gains?|soars?|all-time high|ath|bull market|bullish|inflows?|record|skyrockets?|tops?|recovers?|boost|buying spree)\b/i,
];

const BEARISH_WORDS = [
  /\b(crash|plunges?|drops?|falls?|slumps?|bearish|bear market|outflows?|hack|exploit|lawsuit|ban|plummet|liquidated|bleeding|struggles?|worst day)\b/i,
];

export interface TaggedAnalysis {
  categories: NewsCategory[];
  sentiment: NewsSentiment;
  sentimentScore: number; // -1.0 to 1.0
}

export function tagArticleTaxonomy(title: string, summary: string): TaggedAnalysis {
  const text = `${title} ${summary}`;
  const matchedCategories = new Set<NewsCategory>();

  for (const rule of TAXONOMY_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(text)) {
        matchedCategories.add(rule.category);
        break;
      }
    }
  }

  // If no specific category matched, classify as GENERAL
  if (matchedCategories.size === 0) {
    matchedCategories.add('GENERAL');
  }

  // Calculate sentiment score
  let bullCount = 0;
  let bearCount = 0;

  for (const pattern of BULLISH_WORDS) {
    const matches = text.match(pattern);
    if (matches) bullCount += matches.length;
  }

  for (const pattern of BEARISH_WORDS) {
    const matches = text.match(pattern);
    if (matches) bearCount += matches.length;
  }

  const net = bullCount - bearCount;
  let sentiment: NewsSentiment = 'neutral';
  let sentimentScore = 0;

  if (net > 0) {
    sentiment = 'bullish';
    sentimentScore = Math.min(1.0, 0.2 + net * 0.25);
  } else if (net < 0) {
    sentiment = 'bearish';
    sentimentScore = Math.max(-1.0, -0.2 + net * 0.25);
  }

  return {
    categories: Array.from(matchedCategories),
    sentiment,
    sentimentScore,
  };
}
