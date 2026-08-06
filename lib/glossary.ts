/**
 * Finance glossary content.
 *
 * ~20 terms, not the ~40 the original SEO plan sketched. Hand-writing several
 * dozen financial definitions accurately is the wrong place to trade
 * thoroughness for speed — a glossary is exactly where a subtly wrong
 * definition does the most damage to a finance site's credibility, and to a
 * beginner who takes it at face value. Every term below is one used directly
 * elsewhere in the app (the stat tiles on `/stocks/[symbol]`, the order types
 * on `/paper-trading`, the chart terminology on `/charts`), which is also
 * what makes cross-linking from those pages into the glossary meaningful
 * rather than decorative. Extend this file with the same bar: don't add a
 * term unless you're as confident in the definition as the ones already here.
 */

/**
 * The five groups the glossary is browsed by.
 *
 * Twenty definitions sorted A–Z is a list you scan rather than read: "Bear
 * Market" next to "Bid-Ask Spread" next to "Bull Market" puts three unrelated
 * ideas in a row and gives a beginner no way in. Grouped, the page answers
 * "what kind of thing am I trying to understand" first, which is the actual
 * question someone arrives with.
 *
 * `blurb` is what the section header says, so each group earns a line of its
 * own indexable copy rather than being a bare heading.
 */
export const GLOSSARY_CATEGORIES = [
  {
    id: "basics",
    label: "Market basics",
    blurb: "The vocabulary every quote and chart assumes you already know.",
  },
  {
    id: "valuation",
    label: "Valuation & fundamentals",
    blurb: "The numbers that describe what a company is worth and what it earns.",
  },
  {
    id: "charts",
    label: "Charts & indicators",
    blurb: "How price is drawn, and the tools used to read it.",
  },
  {
    id: "orders",
    label: "Orders & execution",
    blurb: "The instructions you give a broker, and what each one guarantees.",
  },
  {
    id: "strategy",
    label: "Strategies & conditions",
    blurb: "Ways of trading, and the market backdrops they run into.",
  },
] as const;

export type GlossaryCategoryId = (typeof GLOSSARY_CATEGORIES)[number]["id"];
export type GlossaryCategory = (typeof GLOSSARY_CATEGORIES)[number];

export interface GlossaryTerm {
  slug: string;
  category: GlossaryCategoryId;
  term: string;
  /** One sentence, for the index page and search-result snippets. */
  short: string;
  /** The arithmetic, where the term has any — rendered as a formula line on
   *  the entry page. Only for terms that genuinely are a calculation; a
   *  made-up formula for "Bear Market" would be worse than none. */
  formula?: string;
  /** Full entry, 2-4 paragraphs. Plain strings, one per paragraph. */
  body: string[];
  /** Slugs of related terms, for the "see also" block. */
  related?: string[];
}

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    slug: "market-cap",
    category: "valuation",
    formula: "Share price × Shares outstanding",
    term: "Market Capitalisation",
    short: "The total value of a company's outstanding shares — share price multiplied by shares outstanding.",
    body: [
      "Market capitalisation (\"market cap\") is a company's share price multiplied by the number of shares outstanding. A company trading at $50 a share with 2 billion shares outstanding has a $100 billion market cap — that is the market's collective valuation of the entire company, not just one share.",
      "Market cap is what separates a $500 stock from a $5 stock in terms of actual company size — price alone tells you nothing about scale, since a company can split its shares to lower the price without changing what the business is worth. Companies are commonly grouped by market cap into large-cap (roughly $10 billion and up), mid-cap, and small-cap, and that grouping correlates loosely with volatility and how closely a stock tracks the broader market.",
      "It moves every time the share price does, in real time during market hours, which is why the market cap figure on a symbol page is a live number, not a static fact about the company.",
    ],
    related: ["pe-ratio", "eps", "ticker-symbol"],
  },
  {
    slug: "pe-ratio",
    category: "valuation",
    formula: "Share price ÷ Earnings per share",
    term: "P/E Ratio",
    short: "Price-to-earnings ratio: share price divided by earnings per share, a shorthand for how expensive a stock is relative to its profit.",
    body: [
      "The price-to-earnings ratio (P/E) divides a company's share price by its earnings per share (EPS). A stock trading at $60 with $3 of annual EPS has a P/E of 20 — the market is paying 20 times the company's current annual earnings for a share.",
      "P/E is a rough, widely used shorthand for how expensive a stock is relative to how much money the underlying business actually makes. A high P/E can mean the market expects fast future growth, or it can mean the stock is simply overpriced — the ratio alone doesn't tell you which. A low P/E can mean a genuine bargain or a company the market has real doubts about. It's a starting point for comparison, not a verdict on its own, and it's most useful comparing similar companies in the same industry rather than across unrelated sectors.",
      "\"TTM\" next to a P/E figure means trailing twelve months — the ratio is calculated from the last four reported quarters of actual earnings, not a forecast.",
    ],
    related: ["eps", "market-cap", "dividend-yield"],
  },
  {
    slug: "eps",
    category: "valuation",
    formula: "Net profit ÷ Shares outstanding",
    term: "EPS (Earnings Per Share)",
    short: "A company's net profit divided by its number of outstanding shares.",
    body: [
      "Earnings per share (EPS) is a company's net profit for a period divided by its number of outstanding shares. A company that earned $1 billion with 500 million shares outstanding has an EPS of $2 — each share's notional claim on that year's profit.",
      "EPS is the denominator in the P/E ratio and one of the most closely watched numbers in a quarterly earnings report: a company beating or missing analysts' EPS estimates by even a few cents routinely moves the stock price the same day, because it's read as a signal about whether the business is executing as expected.",
      "\"TTM\" (trailing twelve months) EPS is calculated from the last four actual reported quarters. It differs from \"forward\" EPS, which is an analyst estimate of the next twelve months and is inherently a prediction rather than a reported fact.",
    ],
    related: ["pe-ratio", "market-cap"],
  },
  {
    slug: "dividend-yield",
    category: "valuation",
    formula: "(Annual dividend per share ÷ Share price) × 100",
    term: "Dividend Yield",
    short: "Annual dividend payments per share, expressed as a percentage of the current share price.",
    body: [
      "Dividend yield is a company's annual dividend per share divided by its current share price, expressed as a percentage. A $100 stock paying $3 a year in dividends has a 3% yield.",
      "Because yield includes the share price in its denominator, it moves even when the dividend itself doesn't: a falling share price mechanically raises the yield, and a rising one lowers it. A yield that looks unusually high relative to a company's peers is worth checking carefully — it can mean the market is pricing in a dividend cut, not that the stock is simply generous.",
      "Not every company pays a dividend. Many growth-focused companies reinvest all profit back into the business instead, and have no yield at all — that is a deliberate capital-allocation choice, not an oversight.",
    ],
    related: ["pe-ratio", "market-cap"],
  },
  {
    slug: "52-week-range",
    category: "basics",
    term: "52-Week High/Low",
    short: "The highest and lowest prices a stock has traded at over the past year.",
    body: [
      "The 52-week high and low are the highest and lowest prices a stock has traded at over the trailing twelve months. They're a quick way to see where the current price sits within its own recent range — near the top, near the bottom, or somewhere in the middle.",
      "Some traders watch the 52-week high specifically as a technical level: a stock breaking through its own 52-week high is trading somewhere it hasn't been in a year, with no recent sellers at that price to absorb further buying — a pattern some momentum strategies are built around. The 52-week low gets the opposite kind of attention, sometimes read as a value signal and sometimes as a warning, depending on why the stock got there.",
      "The range resets continuously — it is always the trailing year from today, not a fixed calendar year — so it quietly drops old highs and lows off the back end every day.",
    ],
    related: ["market-cap", "candlestick-chart"],
  },
  {
    slug: "candlestick-chart",
    category: "charts",
    term: "Candlestick Chart",
    short: "A chart style showing a period's open, high, low and close price as a single 'candle' with a body and wicks.",
    body: [
      "A candlestick chart plots price over time using a series of \"candles,\" each representing one time period (a day, an hour, a minute — whatever the chart's interval is set to). Each candle shows four prices at once: the open and close (the body, usually colour-coded — green or hollow for a period that closed higher than it opened, red or filled for the reverse) and the high and low (the thin \"wicks\" above and below the body).",
      "That's more information per glance than a simple line chart, which only plots the closing price and discards everything else. A long wick shows a price that moved a long way during the period and then reversed before the close, which a line chart erases entirely.",
      "Candlestick patterns — specific shapes and sequences of candles — are the basis of a large body of technical analysis, from single-candle patterns like a \"doji\" (open and close nearly equal) to multi-candle formations some traders use to read likely short-term direction. Reading the raw price action a candle represents doesn't require knowing any of that vocabulary; the patterns are an additional, optional layer on top.",
    ],
    related: ["moving-average", "volume", "52-week-range"],
  },
  {
    slug: "moving-average",
    category: "charts",
    formula: "Sum of the last N closes ÷ N",
    term: "Moving Average",
    short: "The average price over a rolling recent window, used to smooth out day-to-day noise and show the underlying trend.",
    body: [
      "A moving average smooths a price series by plotting the average price over a rolling window — a 50-day moving average at any given point is the average closing price of the preceding 50 days. As each new day's price comes in, the oldest day drops off the window and the average shifts accordingly, so the line updates continuously rather than being recalculated from scratch.",
      "The point is to filter out day-to-day noise and make the underlying trend easier to read. A shorter window (10 or 20 days) tracks the price closely and reacts fast; a longer one (100 or 200 days) is smoother and slower to turn, and is often used as a reference line for the \"primary\" trend.",
      "A common technical signal is a crossover: a shorter moving average crossing above a longer one is often read as a bullish signal (\"golden cross\"), and crossing below as bearish (\"death cross\"). Like any single indicator, crossovers generate false signals regularly and are typically used alongside other evidence, not alone.",
    ],
    related: ["candlestick-chart", "rsi", "volatility"],
  },
  {
    slug: "rsi",
    category: "charts",
    term: "RSI (Relative Strength Index)",
    short: "A momentum indicator, scaled 0-100, that measures how fast and how far a price has moved recently.",
    body: [
      "The Relative Strength Index (RSI) is a momentum indicator, scaled from 0 to 100, that measures the speed and size of recent price changes over a set window (14 periods is the common default). It rises as upward price momentum builds and falls as downward momentum builds.",
      "Conventionally, an RSI above 70 is read as \"overbought\" — the price has risen fast enough recently that some kind of pause or pullback is considered more likely — and below 30 as \"oversold,\" the mirror case. Those thresholds are a convention, not a law: a strongly trending stock can sit above 70 or below 30 for an extended stretch without reversing, so RSI is generally read alongside price action and other indicators rather than as a standalone buy or sell trigger.",
      "RSI is one of many momentum oscillators; it appears on WOWS's technical analysis panel alongside moving averages and other indicators feeding into a single summary reading.",
    ],
    related: ["moving-average", "volatility"],
  },
  {
    slug: "volume",
    category: "basics",
    term: "Trading Volume",
    short: "The number of shares (or contracts) that changed hands over a given period.",
    body: [
      "Trading volume is the number of shares that changed hands over a given period — a day, an hour, whatever the chart's interval is. It's usually plotted as a bar beneath the price chart, one bar per period.",
      "Volume is a rough proxy for how much conviction is behind a price move. A large price jump on unusually high volume is generally read as more significant — more participants agreeing on the new price — than the same-sized move on thin volume, which can reverse just as quickly since fewer buyers or sellers were actually involved.",
      "Volume also matters practically for how easily a position can be entered or exited: a highly liquid, high-volume stock can typically absorb a large order with little effect on price, while a thinly traded one can move noticeably on comparatively small orders. See \"most active\" on the markets page for the day's highest-volume names.",
    ],
    related: ["candlestick-chart", "volatility"],
  },
  {
    slug: "volatility",
    category: "charts",
    term: "Volatility",
    short: "How much and how fast a price moves — a measure of risk and uncertainty, not of direction.",
    body: [
      "Volatility measures how much a price fluctuates over time, regardless of direction. A stock that swings 5% in either direction on an ordinary day is more volatile than one that typically moves a fraction of a percent — volatility describes the size of the moves, not whether they're up or down.",
      "Higher volatility generally means higher risk in the everyday sense of the word: bigger potential losses over a short window, but also bigger potential gains. It tends to rise sharply around earnings reports, major news, and periods of broad market stress, and settle during calmer stretches.",
      "Volatility is distinct from a stock's long-term trend. A stock can be highly volatile while trending steadily upward over months, or low-volatility while going nowhere — the two describe different things about a price series.",
    ],
    related: ["rsi", "moving-average", "bear-market"],
  },
  {
    slug: "ticker-symbol",
    category: "basics",
    term: "Ticker Symbol",
    short: "The short letter code — like AAPL or MSFT — used to identify a specific listed stock on an exchange.",
    body: [
      "A ticker symbol is the short code — usually one to five letters — that uniquely identifies a stock on its exchange. AAPL is Apple Inc. on the Nasdaq; MSFT is Microsoft. The convention dates back to stock-ticker machines that printed trades on paper tape, where a short, unambiguous code mattered for speed.",
      "The same company can trade under different symbols on different exchanges — an international company often has a primary listing in its home market and a secondary one elsewhere, sometimes under a different code entirely. Exchange-suffixed symbols like VOD.L (Vodafone on the London Stock Exchange) or 7203.T (Toyota on the Tokyo Stock Exchange) disambiguate which specific listing a symbol refers to.",
      "Tickers can also be recycled: when a company delists — through acquisition, bankruptcy, or otherwise — its old symbol can eventually be reassigned to an unrelated company. Always confirm you're looking at the company you intend to, especially for a symbol you haven't checked recently.",
    ],
    related: ["market-cap"],
  },
  {
    slug: "market-order",
    category: "orders",
    term: "Market Order",
    short: "An order to buy or sell immediately at the best currently available price.",
    body: [
      "A market order instructs a broker to buy or sell a stock immediately at the best price currently available, with no price limit specified. It prioritises speed and certainty of execution over price: the order will fill, almost always within moments, but the exact price isn't guaranteed in advance.",
      "For a heavily traded stock in normal conditions, the difference between the price you saw and the price you actually got is usually negligible. For a thinly traded stock, or during a fast-moving market, a market order can fill at a noticeably worse price than expected — a gap known as slippage, because the order works through the available quotes at each price level until it's filled, and a large order can move through several levels.",
      "The alternative is a limit order, which trades certainty of execution for certainty of price.",
    ],
    related: ["limit-order", "stop-order", "volatility"],
  },
  {
    slug: "limit-order",
    category: "orders",
    term: "Limit Order",
    short: "An order to buy or sell only at a specified price or better — trading certainty of execution for certainty of price.",
    body: [
      "A limit order instructs a broker to buy or sell only at a specified price or better — a buy limit executes at that price or lower, a sell limit at that price or higher. Unlike a market order, it guarantees the price (or a better one) but not that the order will fill at all: if the stock never reaches the limit price, the order simply sits unfilled until it's cancelled or expires.",
      "Limit orders are the standard tool for controlling exactly what you pay or receive, and for setting a price target in advance without watching the market continuously. The trade-off is the real possibility of a missed opportunity if the price moves away without ever touching the limit.",
      "A limit order and a price alert solve related but different problems: an alert notifies you when a level is hit so you can decide what to do next; a limit order acts automatically the moment that level is reached.",
    ],
    related: ["market-order", "stop-order"],
  },
  {
    slug: "stop-order",
    category: "orders",
    term: "Stop Order",
    short: "An order that becomes a market order once a stock trades at a specified trigger price — commonly used to limit a loss.",
    body: [
      "A stop order (or \"stop-loss\" order) sits inactive until a stock trades at a specified trigger price, at which point it converts into a market order and executes at the next available price. It's most commonly used to cap a loss on an existing position: a trigger set below the current price on a long position sells automatically if the stock falls that far, without requiring the trade to be watched continuously.",
      "Because a triggered stop order becomes a market order, the fill price isn't guaranteed to be the trigger price — in a fast-moving or gapping market, it can execute meaningfully below (or above, for a stop on a short position) the trigger, for the same slippage reasons a market order can. A stop-limit order combines the two: it triggers into a limit order instead of a market order, capping the fill price but reintroducing the risk that it doesn't fill at all.",
      "Stop orders are a risk-management tool, not a guarantee against loss — they manage how a loss is capped, not whether one can happen.",
    ],
    related: ["limit-order", "market-order", "volatility"],
  },
  {
    slug: "short-selling",
    category: "strategy",
    term: "Short Selling",
    short: "Borrowing and selling a stock you don't own, betting the price falls so you can buy it back cheaper later.",
    body: [
      "Short selling is a way to bet on a falling price. Instead of buying low and selling high, a short seller borrows shares (through a broker) and sells them immediately, aiming to buy the same number of shares back later at a lower price, return the borrowed shares, and keep the difference.",
      "The risk profile is the inverse of a normal long position, and importantly asymmetric: a long position's maximum loss is the amount invested (the price can only fall to zero), while a short position's potential loss is theoretically unlimited, because there's no ceiling on how high a price can rise before the position is closed out.",
      "A short position also typically carries a borrowing cost charged by the broker for as long as the position stays open, and can be forced closed (\"called in\") if the lender wants the shares back — considerations a simple long position doesn't have.",
    ],
    related: ["volatility", "bear-market"],
  },
  {
    slug: "day-trading",
    category: "strategy",
    term: "Day Trading",
    short: "Buying and selling a position within the same trading day, closing everything before the market closes.",
    body: [
      "Day trading means opening and closing a position within the same trading session — a day trader typically holds nothing overnight, closing every position before the market closes. The goal is to capture short-term price movement within a single day rather than holding through a longer trend.",
      "It's distinct from swing trading (holding for days to weeks) and long-term investing (holding for months to years) mainly by timeframe, but the practical differences are larger than that: day trading requires watching the market actively during the session, generates far more individual trades and therefore more transaction costs, and is generally considered higher-risk given how much can happen — and how fast — in a single session.",
      "In the United States, frequent day trading in a margin account can trigger \"pattern day trader\" rules with their own minimum equity requirements — a regulatory detail specific to real brokerage accounts that a simulated account like WOWS's paper trading doesn't need to enforce.",
    ],
    related: ["swing-trading", "volatility", "market-order"],
  },
  {
    slug: "swing-trading",
    category: "strategy",
    term: "Swing Trading",
    short: "Holding a position for several days to a few weeks, aiming to catch a shorter-term price swing within a larger trend.",
    body: [
      "Swing trading sits between day trading and long-term investing: a swing trader typically holds a position for anywhere from a few days to several weeks, aiming to capture a shorter-term price swing — a rally or a pullback — rather than either the single-day moves a day trader targets or the multi-year trend a long-term investor rides.",
      "Because positions are held overnight and across weekends, swing trading carries exposure to news and events that happen while the market is closed, which day trading (flat by the close) avoids. It requires less continuous screen time than day trading, since a position doesn't need to be watched minute to minute, but more active management than a genuinely long-term buy-and-hold approach.",
      "Swing traders typically lean more on technical analysis — chart patterns, moving averages, momentum indicators — than fundamental research, since the holding period is usually too short for a company's underlying business to change much.",
    ],
    related: ["day-trading", "moving-average", "candlestick-chart"],
  },
  {
    slug: "bull-market",
    category: "strategy",
    term: "Bull Market",
    short: "A sustained period of rising prices, generally accompanied by broad optimism.",
    body: [
      "A bull market is a sustained period of rising prices across a market or a specific stock, typically accompanied by broad investor optimism and economic expansion. There's no single official trigger, but a common informal benchmark is a rise of 20% or more from a recent low, sustained over a meaningful period rather than a brief spike.",
      "Bull markets vary widely in length — some have run for years — and don't move in a straight line; sharp short-term pullbacks can and do happen within a longer bull market without ending it. The term applies to individual stocks and sectors as well as to the market as a whole.",
      "The name's origin is debated, but the common explanation ties it to how a bull attacks — thrusting its horns upward — as a visual mnemonic paired with the bear's downward swipe.",
    ],
    related: ["bear-market", "volatility"],
  },
  {
    slug: "bear-market",
    category: "strategy",
    term: "Bear Market",
    short: "A sustained period of falling prices, generally accompanied by widespread pessimism.",
    body: [
      "A bear market is a sustained period of falling prices, the mirror of a bull market, typically accompanied by widespread pessimism and often economic contraction. The common informal benchmark is a decline of 20% or more from a recent high, sustained rather than a brief dip.",
      "Bear markets tend to be shorter than bull markets on average but often feel more intense, since sharp, fast declines are common within them alongside the possibility of sudden strong rallies (\"bear market rallies\") that don't end the broader downtrend. Distinguishing a genuine trend reversal from a temporary rally within a bear market is one of the harder calls in investing, and is rarely obvious until well after the fact.",
      "As with \"bull market,\" the term applies at any scale — a single stock, a sector, or an entire market can be described as being in a bear market independently of the others.",
    ],
    related: ["bull-market", "short-selling", "volatility"],
  },
  {
    slug: "bid-ask-spread",
    category: "basics",
    formula: "Ask price − Bid price",
    term: "Bid-Ask Spread",
    short: "The gap between the highest price a buyer will pay (bid) and the lowest price a seller will accept (ask).",
    body: [
      "At any moment, a stock has two live prices, not one: the bid, the highest price a buyer is currently willing to pay, and the ask (or \"offer\"), the lowest price a seller is currently willing to accept. The bid-ask spread is the gap between them. A market buy order fills at (or near) the ask; a market sell fills at (or near) the bid.",
      "The spread is effectively a built-in cost of trading immediately rather than waiting: buy and sell in the same instant with market orders and you lose the spread even before any price movement. For a heavily traded stock the spread is typically a fraction of a percent and barely noticeable; for a thinly traded one it can be wide enough to matter, especially for a short-term trade.",
      "Spread width is one of the clearest signals of a stock's liquidity — narrow, stable spreads generally mean many active buyers and sellers; wide or erratic spreads generally mean few.",
    ],
    related: ["volume", "market-order", "limit-order"],
  },
];

export function getGlossaryTerm(slug: string): GlossaryTerm | undefined {
  return GLOSSARY_TERMS.find((t) => t.slug === slug);
}

export function relatedTerms(term: GlossaryTerm): GlossaryTerm[] {
  if (!term.related) return [];
  return term.related
    .map((slug) => getGlossaryTerm(slug))
    .filter((t): t is GlossaryTerm => Boolean(t));
}

/** The glossary grouped for browsing, in `GLOSSARY_CATEGORIES` order, terms
 *  alphabetised within each group. */
export function glossaryByCategory(): Array<{
  category: GlossaryCategory;
  terms: GlossaryTerm[];
}> {
  return GLOSSARY_CATEGORIES.map((category) => ({
    category,
    terms: GLOSSARY_TERMS.filter((t) => t.category === category.id).sort((a, b) =>
      a.term.localeCompare(b.term),
    ),
  })).filter((group) => group.terms.length > 0);
}

/**
 * The entries either side of `term` in reading order — category order first,
 * alphabetical within it, which is the order `/glossary` presents them in.
 *
 * Prev/next is not decoration here. Every entry previously had exactly two
 * outbound links that weren't "related terms", so the glossary was twenty
 * near-islands; this chains them into one path a reader (or a crawler
 * following links rather than the sitemap) can walk end to end.
 */
export function adjacentTerms(term: GlossaryTerm): {
  previous?: GlossaryTerm;
  next?: GlossaryTerm;
} {
  const ordered = glossaryByCategory().flatMap((group) => group.terms);
  const index = ordered.findIndex((t) => t.slug === term.slug);
  if (index === -1) return {};

  return { previous: ordered[index - 1], next: ordered[index + 1] };
}
