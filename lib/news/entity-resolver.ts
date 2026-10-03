/**
 * Symbol Master and Entity Disambiguation Resolver.
 *
 * Resolves company names, aliases, and explicit $TICKER symbols to canonical tickers.
 * Prevents false positives on English words (e.g. "AI", "IT", "ON", "CAN", "ARE", "FOR")
 * and crypto exchange name collisions (e.g. "Gemini" exchange vs Google Gemini).
 */

interface EntityMapping {
  symbol: string;
  names: string[];
  macroProxies?: string[];
}

export const ENTITY_DIRECTORY: EntityMapping[] = [
  { symbol: 'AAPL', names: ['apple', 'apple inc', 'iphone', 'ipad', 'tim cook', 'macbook'] },
  { symbol: 'MSFT', names: ['microsoft', 'microsoft corp', 'satya nadella', 'azure', 'windows'] },
  { symbol: 'NVDA', names: ['nvidia', 'nvidia corp', 'jensen huang', 'geforce', 'blackwell'] },
  { symbol: 'GOOGL', names: ['google', 'alphabet', 'sundar pichai', 'youtube', 'google gemini', 'waymo', 'deepmind'] },
  { symbol: 'AMZN', names: ['amazon', 'amazon.com', 'andy jassy', 'aws'] },
  { symbol: 'META', names: ['meta', 'meta platforms', 'facebook', 'mark zuckerberg', 'instagram'] },
  { symbol: 'TSLA', names: ['tesla', 'elon musk', 'cybertruck', 'gigafactory'] },
  { symbol: 'AMD', names: ['advanced micro devices', 'amd', 'lisa su'] },
  { symbol: 'INTC', names: ['intel', 'intel corp', 'pat gelsinger'] },
  { symbol: 'TSM', names: ['taiwan semiconductor', 'tsmc', 'tsm'] },
  { symbol: 'AVGO', names: ['broadcom', 'avgo'] },
  { symbol: 'QCOM', names: ['qualcomm', 'snapdragon'] },
  { symbol: 'JPM', names: ['jpmorgan', 'jpmorgan chase', 'jamie dimon'] },
  { symbol: 'GS', names: ['goldman sachs', 'goldman'] },
  { symbol: 'BRK.B', names: ['berkshire hathaway', 'warren buffett'] },
  { symbol: 'NFLX', names: ['netflix', 'ted sarandos'] },
  { symbol: 'COIN', names: ['coinbase', 'brian armstrong'] },
  { symbol: 'PLTR', names: ['palantir', 'alex karp'] },
  { symbol: 'HOOD', names: ['robinhood', 'vlad tenev'] },
  { symbol: 'MSTR', names: ['microstrategy', 'michael saylor'] },
  // International & Specialized Equities
  { symbol: '7974.T', names: ['nintendo', 'switch 2', 'super mario', 'zelda', 'shigeru miyamoto'] },
  { symbol: 'NTDOY', names: ['nintendo', 'switch 2', 'super mario', 'zelda', 'shigeru miyamoto'] },
  { symbol: 'UBI.PA', names: ['ubisoft', "assassin's creed", 'yves guillemot'] },
  { symbol: 'UBSFY', names: ['ubisoft', "assassin's creed", 'yves guillemot'] },
  { symbol: 'SPCX', names: ['spacex', 'starship', 'falcon 9', 'starlink', 'space exploration technologies'] },
  { symbol: 'SONY', names: ['sony', 'playstation', 'ps5'] },
  { symbol: 'DIS', names: ['disney', 'walt disney', 'bob iger', 'pixar', 'disney+'] },
  { symbol: 'BABA', names: ['alibaba', 'jack ma'] },
  { symbol: 'TCEHY', names: ['tencent', 'wechat'] },
  { symbol: 'ORCL', names: ['oracle', 'larry ellison'] },
  { symbol: 'CRM', names: ['salesforce', 'marc benioff'] },
  { symbol: 'UBER', names: ['uber', 'dara khosrowshahi'] },
  { symbol: 'ABNB', names: ['airbnb', 'brian chesky'] },
  { symbol: 'ARM', names: ['arm holdings', 'arm architecture'] },
  { symbol: 'SMCI', names: ['super micro', 'supermicro', 'charles liang'] },
  { symbol: 'CRWD', names: ['crowdstrike', 'george kurtz'] },
  { symbol: 'PANW', names: ['palo alto networks', 'nikesh arora'] },
];

const COMPILED_ENTITY_DIRECTORY = ENTITY_DIRECTORY.map((entry) => ({
  symbol: entry.symbol,
  macroProxies: entry.macroProxies,
  patterns: entry.names.map((name) => ({
    name,
    regex: new RegExp(`\\b${name.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}\\b`, 'i'),
  })),
}));


/** Macro / Policy institution mappings to broad asset proxies */
const MACRO_INSTITUTIONS: Array<{ patterns: string[]; macroAssets: string[] }> = [
  {
    patterns: ['federal reserve', 'the fed', 'fomc', 'jerome powell', 'interest rate', 'rate cut', 'rate hike', 'fed cut', 'fed hike'],
    macroAssets: ['SPY', 'QQQ', 'TLT', 'DXY', 'GLD', 'BTC'],
  },
  {
    patterns: ['treasury', 'bond yield', '10-year yield', 'treasury yield'],
    macroAssets: ['TLT', 'SPY', 'DXY'],
  },
  {
    patterns: ['sec', 'securities and exchange commission', 'gary gensler', 'sec approves', 'sec rule'],
    macroAssets: ['HOOD', 'COIN', 'SPY'],
  },
  {
    patterns: ['opec', 'opec+', 'crude oil', 'brent crude', 'wti crude', 'oil prices', 'oil output'],
    macroAssets: ['USO', 'XLE', 'SPY'],
  },
  {
    patterns: ['bitcoin', 'btc', 'crypto', 'cryptocurrency', 'ethereum', 'eth', 'sec etf'],
    macroAssets: ['BTC', 'ETH', 'COIN', 'MSTR'],
  },
];

/** Tickers that collide with common English words or non-ticker financial acronyms */
export const AMBIGUOUS_WORDS = new Set([
  'A', 'I', 'AI', 'IT', 'ON', 'CAN', 'BE', 'SO', 'ALL', 'NOW', 'FOR', 'ARE', 'OUT', 'TOP', 'GET', 'CAR', 'RUN', 'SEE', 'LOW', 'BIG', 'KEY', 'NEW', 'MAN', 'DAY', 'ONE', 'TWO', 'HAS', 'HAD', 'NET',
  'CEO', 'CFO', 'CTO', 'COO', 'IPO', 'SEC', 'FED', 'GDP', 'CPI', 'PMI', 'ETF', 'ATH', 'NFT', 'DAO', 'DEX', 'CEX', 'TVL', 'APR', 'APY', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD'
]);

/**
 * Strict validator for genuine equity or crypto ticker symbols.
 * Explicitly rejects pure numbers, monetary amounts, market caps ($120M, $1B, $85),
 * decimal prices, and ambiguous short words.
 */
export function isValidTickerSymbol(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const s = raw.trim().toUpperCase().replace(/^\$/, '').replace(/^[^\w]+|[^\w.]+$/g, '');
  if (!s || s.length > 10) return false;
  // Reject pure numbers (e.g. "85", "113", "0", "400")
  if (/^\d+$/.test(s)) return false;
  // Reject currency multipliers / denominations (e.g. "103M", "87K", "1B", "120M", "50T")
  if (/^\d+[KMBT]$/i.test(s)) return false;
  // Reject decimal prices (e.g. "1.50", "0.05")
  if (/^\d+\.\d+$/.test(s)) return false;
  // Reject alphanumeric numbers that start with digits and are not international tickers (e.g. "100K", "24H", "7D")
  if (/^\d+[A-Z0-9]+$/i.test(s) && !/^\d{4,5}\.[A-Z]{1,2}$/.test(s)) return false;
  // Reject ambiguous English words and acronyms
  if (AMBIGUOUS_WORDS.has(s)) return false;
  // Valid international numeric exchange ticker (e.g. "7974.T", "9984.T", "0700.HK")
  if (/^\d{4,5}\.[A-Z]{1,2}$/.test(s)) return true;
  // Valid standard equity or crypto ticker: starts with letter, 1-6 chars, optional single dot suffix (e.g. BRK.B)
  return /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z]{1,2})?$/.test(s);
}

export interface EntityResolutionResult {
  tickers: string[];
  macroAssets: string[];
  detectedEntities: string[];
}

export function resolveEntitiesAndTickers(text: string): EntityResolutionResult {
  if (!text) {
    return { tickers: [], macroAssets: [], detectedEntities: [] };
  }

  const normalized = text.toLowerCase();
  const isCryptoContext = /\b(price prediction|token|defi|web3|altcoin|crypto market|cryptocurrency|airdrop|presale)\b/i.test(text);

  const tickers = new Set<string>();
  const macroAssets = new Set<string>();
  const detectedEntities = new Set<string>();

  // 1. Explicit cashtags ($AAPL, $NVDA, $7974.T, $BTC)
  // MUST start with an uppercase letter, or be an international numeric ticker with dot suffix.
  // Never matches pure numbers or monetary figures ($85, $103M, $1B, $120M).
  const cashtags = text.match(/\$(?:([A-Za-z][A-Za-z0-9.-]{0,7})|(\d{4,5}\.[A-Za-z]{1,2}))\b/g);
  if (cashtags) {
    for (const tag of cashtags) {
      const sym = tag.slice(1).toUpperCase();
      if (isValidTickerSymbol(sym)) {
        tickers.add(sym);
        detectedEntities.add(sym);
      }
    }
  }

  // 2. Parenthetical ticker patterns e.g. (NASDAQ:AAPL), (TSE:7974), (NYSE:TSLA), (GOOGL)
  const parenTickers = text.match(/\(([A-Za-z0-9]{1,6}:[A-Za-z0-9.-]{1,8}|[A-Za-z0-9.-]{2,8})\)/g);
  if (parenTickers) {
    for (const raw of parenTickers) {
      const clean = raw.slice(1, -1).trim();
      const sym = clean.includes(':') ? clean.split(':')[1] : clean;
      const upperSym = sym.toUpperCase();
      if (isValidTickerSymbol(upperSym)) {
        if (ENTITY_DIRECTORY.some((e) => e.symbol === upperSym) || /^[A-Z][A-Z0-9.-]{1,7}$/.test(upperSym)) {
          tickers.add(upperSym);
          detectedEntities.add(upperSym);
        }
      }
    }
  }

  // 3. Company name matching
  for (const entry of COMPILED_ENTITY_DIRECTORY) {
    // If article is primarily a crypto price prediction, skip tech equities unless explicitly named
    if (isCryptoContext && (entry.symbol === 'GOOGL' || entry.symbol === 'AAPL' || entry.symbol === 'MSFT')) {
      const explicitTech = entry.patterns.slice(0, 2).some((p) => p.regex.test(normalized));
      if (!explicitTech) continue;
    }

    for (const pat of entry.patterns) {
      if (pat.regex.test(normalized)) {
        tickers.add(entry.symbol);
        detectedEntities.add(pat.name);
        break;
      }
    }
  }

  // 4. Macro & Institutional mapping
  for (const inst of MACRO_INSTITUTIONS) {
    for (const pat of inst.patterns) {
      if (normalized.includes(pat)) {
        detectedEntities.add(pat);
        for (const asset of inst.macroAssets) {
          macroAssets.add(asset);
        }
        break;
      }
    }
  }

  // 5. Standalone uppercase ticker matching (guarding against ambiguous English words)
  const words = text.split(/[\s,.;:!?()[\]"']+/);
  for (const word of words) {
    if (isValidTickerSymbol(word)) {
      if (ENTITY_DIRECTORY.some((e) => e.symbol === word)) {
        tickers.add(word);
      }
    }
  }

  return {
    tickers: Array.from(tickers),
    macroAssets: Array.from(macroAssets),
    detectedEntities: Array.from(detectedEntities),
  };
}

export function resolveEntities(headline: string, summary: string = ''): EntityResolutionResult {
  return resolveEntitiesAndTickers(`${headline} ${summary}`);
}
