export type AnalystContextMode = 'auto' | 'on' | 'off';

export type AnalystContextScope =
  | 'none'
  | 'news'
  | 'watchlist'
  | 'portfolio'
  | 'market';

export interface AnalystContextPlan {
  scope: AnalystContextScope;
  includeNews: boolean;
  includeWatchlist: boolean;
  includePortfolio: boolean;
  newsSymbols: string[];
}

const EDUCATIONAL_PATTERN = /\b(explain|what is|what's|define|definition|meaning|how does|difference between|formula|calculate|teach me|learn)\b/i;
const PORTFOLIO_PATTERN = /\b(my )?(portfolio|holdings|positions|position|account|cash|buying power|p&l|pnl|profit|loss|return|drawdown|margin call|exposure|allocation|weight)\b/i;
const WATCHLIST_PATTERN = /\b(my )?(watchlist|watch list|watching|stocks? i follow|keep an eye on)\b/i;
const NEWS_PATTERN = /\b(news|headline|headlines|reported|reports|reporting|earnings|announcement|announced|latest|today|recent|yesterday|breaking|what happened|why did .* (move|drop|rise|fall)|outlook|geopolitic)\b/i;
const MARKET_PATTERN = /\b(market|markets|stock|stocks|sector|s&p|nasdaq|dow|crypto|bitcoin|ethereum|gold|oil|forex|bond|yield|fed|inflation|gainer|gainers|loser|losers|mover|movers|price|moving|technical|rsi|macd|trend|support|resistance|valuation|fundamental)\b/i;

const SYMBOL_STOP_WORDS = new Set([
  'AI', 'AND', 'ARE', 'CAN', 'FOR', 'HOW', 'I', 'IS', 'IT', 'MY', 'NEWS', 'NOT',
  'NOW', 'OF', 'ON', 'OR', 'PE', 'P/E', 'THE', 'THIS', 'TOP', 'USD', 'WHAT',
  'WHEN', 'WHY', 'WITH', 'YOU',
]);

function extractSymbols(text: string): string[] {
  const symbols = new Set<string>();
  const explicit = text.match(/\$([A-Za-z][A-Za-z0-9.\-=]{0,9})/g) || [];
  const uppercase = text.match(/\b[A-Z][A-Z0-9.\-=]{1,9}\b/g) || [];

  for (const match of [...explicit, ...uppercase]) {
    const symbol = match.replace(/^\$/, '').toUpperCase();
    if (!SYMBOL_STOP_WORDS.has(symbol) && /^[A-Z][A-Z0-9.\-=]{1,9}$/.test(symbol)) {
      symbols.add(symbol);
    }
  }

  return [...symbols].slice(0, 5);
}

function nonePlan(): AnalystContextPlan {
  return {
    scope: 'none',
    includeNews: false,
    includeWatchlist: false,
    includePortfolio: false,
    newsSymbols: [],
  };
}

/**
 * Resolve context without an extra model request. The classifier is
 * intentionally conservative: a general educational question should not pay
 * the latency and token cost of a portfolio/news snapshot.
 */
export function resolveContextPlan(
  text: string,
  mode: AnalystContextMode = 'auto',
): AnalystContextPlan {
  if (mode === 'off' || !text.trim()) return nonePlan();

  const isPortfolio = PORTFOLIO_PATTERN.test(text);
  const isWatchlist = WATCHLIST_PATTERN.test(text);
  const isNews = NEWS_PATTERN.test(text);
  const isMarket = MARKET_PATTERN.test(text);
  const symbols = extractSymbols(text);
  const isCurrent = isNews || symbols.length > 0;

  if (mode === 'auto' && EDUCATIONAL_PATTERN.test(text) && !isPortfolio && !isWatchlist && !isCurrent) {
    return nonePlan();
  }

  if (isPortfolio) {
    return {
      scope: 'portfolio',
      includeNews: isCurrent,
      includeWatchlist: false,
      includePortfolio: true,
      newsSymbols: symbols,
    };
  }

  if (isWatchlist) {
    return {
      scope: 'watchlist',
      includeNews: true,
      includeWatchlist: true,
      includePortfolio: false,
      newsSymbols: symbols,
    };
  }

  if (isCurrent || isMarket) {
    return {
      scope: isNews || symbols.length > 0 ? 'news' : 'market',
      includeNews: true,
      includeWatchlist: false,
      includePortfolio: false,
      newsSymbols: symbols,
    };
  }

  if (mode === 'on') {
    return {
      scope: 'market',
      includeNews: true,
      includeWatchlist: true,
      includePortfolio: true,
      newsSymbols: symbols,
    };
  }

  return nonePlan();
}

export function contextPlanHasContext(plan: AnalystContextPlan): boolean {
  return plan.includeNews || plan.includeWatchlist || plan.includePortfolio;
}
