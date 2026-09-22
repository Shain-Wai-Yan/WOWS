/**
 * Primary navigation.
 *
 * This is grouped rather than flat for a hard layout reason: six flat items
 * already overflowed the header between 640px and 1024px, which is why the
 * desktop bar is gated at `lg` (see `Header.tsx`). Adding the markets,
 * calendar and compare pages to a flat list would have broken it outright, so
 * related destinations collapse into dropdowns and the top level stays at four
 * entries with short labels.
 *
 * Personal destinations (watchlist, alerts, settings) deliberately live in the
 * account menu instead — see `ACCOUNT_NAV_ITEMS`. They are meaningless when
 * signed out, and routing them through the account menu keeps the main bar the
 * same width for every visitor.
 */
export type NavLeaf = {
  href: string;
  label: string;
  /** Shown under the label in the desktop dropdown. Omit for the mobile-only sheet. */
  description?: string;
};

export type NavEntry =
  | { type: "link"; href: string; label: string }
  /** The ⌘K palette, which `NavItems` swaps in for a real link. */
  | { type: "search" }
  | { type: "group"; label: string; items: NavLeaf[] };

export const NAV_ITEMS: NavEntry[] = [
  {
    type: "group",
    label: "Dashboard",
    items: [
      { href: "/dashboard", label: "Dashboard", description: "Market overview, charts, watchlist & news" },
      { href: "/workstation", label: "Workstation", description: "Immersive multi-chart trading workstation" },
    ],
  },
  {
    type: "group",
    label: "Markets",
    items: [
      { href: "/markets/gainers", label: "Movers", description: "Gainers, losers and most active" },
      { href: "/markets/screener", label: "Stock Screener", description: "Filter tracked and curated symbols by market and technical data" },
      { href: "/crypto-dashboard", label: "Crypto", description: "Bitcoin and the wider crypto market" },
      { href: "/calendar", label: "Calendar", description: "Earnings and economic events" },
      { href: "/compare", label: "Compare", description: "Put two or more symbols side by side" },
    ],
  },
  {
    type: "group",
    label: "Trade",
    items: [
      { href: "/trade", label: "Paper Trading Desk", description: "Simulated market terminal & live execution" },
      { href: "/trade/leaderboard", label: "Leaderboard & Profiles", description: "Ranked traders, profiles & head-to-head comparison" },
    ],
  },
  {
    type: "group",
    label: "Research",
    items: [
      { href: "/ai-analyst", label: "Schema AI", description: "Ask about your watchlist and the day's news" },
      { href: "/blogs", label: "Blogs", description: "Long-form market writing" },
    ],
  },
  { type: "search" },
];

/**
 * Account-menu destinations, rendered by `UserDropdown` for signed-in users
 * only. Kept here so the menu is data-driven and later pages just add a row.
 */
export const ACCOUNT_NAV_ITEMS: NavLeaf[] = [
  { href: "/trade", label: "Paper trading" },
  { href: "/watchlist", label: "My watchlist" },
  { href: "/alerts", label: "Price alerts" },
  { href: "/settings", label: "Settings" },
];

// Sign-up form select options
export const INVESTMENT_GOALS = [
  { value: "Growth", label: "Growth" },
  { value: "Income", label: "Income" },
  { value: "Balanced", label: "Balanced" },
  { value: "Conservative", label: "Conservative" },
];

export const RISK_TOLERANCE_OPTIONS = [
  { value: "Low", label: "Low" },
  { value: "Medium", label: "Medium" },
  { value: "High", label: "High" },
];

export const PREFERRED_INDUSTRIES = [
  { value: "Technology", label: "Technology" },
  { value: "Healthcare", label: "Healthcare" },
  { value: "Finance", label: "Finance" },
  { value: "Energy", label: "Energy" },
  { value: "Consumer Goods", label: "Consumer Goods" },
];

/**
 * Price-alert conditions.
 *
 * Replaces the old `ALERT_TYPE_OPTIONS` (upper/lower) and `CONDITION_OPTIONS`
 * (greater/less), which encoded the same idea twice and were imported by
 * nothing — the alerts feature was advertised but never built, and the two
 * half-designs were the only trace of it.
 */
// `label` completes the sentence "Notify me when the symbol…". `field` labels
// the number input, whose unit changes with the condition — dollars for a
// level, percent for a move, a bare multiple for volume.
export const ALERT_CONDITION_OPTIONS = [
  { value: "above", label: "Rises above a price", field: "Price level", placeholder: "0.00" },
  { value: "below", label: "Falls below a price", field: "Price level", placeholder: "0.00" },
  { value: "percentChange", label: "Moves by a percentage", field: "Move of at least", placeholder: "5" },
  { value: "volumeSpike", label: "Trades on unusual volume", field: "Multiple of average volume", placeholder: "3" },
];

// TradingView Widgets
//
// Widgets rendered inside a fixed-height `PanelBody` MUST declare
// `height: "100%"`, not a pixel value. TradingView lays the widget out at the
// declared height and the panel clips the overflow, so a hardcoded 600 inside a
// 580px panel silently ate the bottom 20px — the row carrying TradingView's
// attribution logo. Widgets in auto-height frames (the ticker tape, the
// symbol-info bar) keep their intrinsic height on purpose.
export const MARKET_OVERVIEW_WIDGET_CONFIG = {
  colorTheme: "dark", // dark mode
  dateRange: "12M", // last 12 months
  locale: "en", // language
  largeChartUrl: "", // link to a large chart if needed
  isTransparent: true, // makes background transparent
  showFloatingTooltip: true, // show tooltip on hover
  plotLineColorGrowing: "#0FEDBE", // line color when price goes up
  plotLineColorFalling: "#0FEDBE", // line color when price falls
  gridLineColor: "rgba(240, 243, 250, 0)", // grid line color
  scaleFontColor: "#DBDBDB", // font color for scale
  belowLineFillColorGrowing: "rgba(41, 98, 255, 0.12)", // fill under line when growing
  belowLineFillColorFalling: "rgba(41, 98, 255, 0.12)", // fill under line when falling
  belowLineFillColorGrowingBottom: "rgba(41, 98, 255, 0)",
  belowLineFillColorFallingBottom: "rgba(41, 98, 255, 0)",
  symbolActiveColor: "rgba(15, 237, 190, 0.05)", // highlight color for active symbol
  tabs: [
    {
      title: "Commodities",
      symbols: [
        { s: "OANDA:XAUUSD", d: "Gold Spot" },
        { s: "OANDA:XAGUSD", d: "Silver Spot" },
        { s: "TVC:USOIL", d: "WTI Crude Oil" },
        { s: "TVC:UKOIL", d: "Brent Crude Oil" },
        { s: "OANDA:XPTUSD", d: "Platinum" },
      ],
    },

    {
      title: "Technology",
      symbols: [
        { s: "NASDAQ:AAPL", d: "Apple" },
        { s: "NASDAQ:GOOGL", d: "Alphabet" },
        { s: "NASDAQ:MSFT", d: "Microsoft" },
        { s: "NASDAQ:META", d: "Meta Platforms" },
        { s: "NYSE:ORCL", d: "Oracle Corp" },
        { s: "NASDAQ:INTC", d: "Intel Corp" },
      ],
    },

    {
      title: "Financial",
      symbols: [
        { s: "NYSE:JPM", d: "JPMorgan Chase" },
        { s: "NYSE:WFC", d: "Wells Fargo Co New" },
        { s: "NYSE:BAC", d: "Bank Amer Corp" },
        { s: "NYSE:HSBC", d: "Hsbc Hldgs Plc" },
        { s: "NYSE:C", d: "Citigroup Inc" },
        { s: "NYSE:MA", d: "Mastercard Incorporated" },
      ],
    },

    {
      title: "Services",
      symbols: [
        { s: "NASDAQ:AMZN", d: "Amazon" },
        { s: "NYSE:BABA", d: "Alibaba Group Hldg Ltd" },
        { s: "NYSE:T", d: "At&t Inc" },
        { s: "NASDAQ:WMT", d: "Walmart" },
        { s: "NYSE:V", d: "Visa" },
      ],
    },
  ],
  support_host: "https://www.tradingview.com", // TradingView host
  backgroundColor: "#141414", // background color
  width: "100%", // full width
  height: "100%", // fills its panel — see note below
  showSymbolLogo: true, // show logo next to symbols
  showChart: true, // display mini chart
};

export const HEATMAP_WIDGET_CONFIG = {
  dataSource: "SPX500",
  blockSize: "market_cap_basic",
  blockColor: "change",
  grouping: "sector",
  isTransparent: true,
  locale: "en",
  symbolUrl: "",
  colorTheme: "dark",
  exchanges: [],
  hasTopBar: false,
  isDataSetEnabled: false,
  isZoomEnabled: true,
  hasSymbolTooltip: true,
  isMonoSize: false,
  width: "100%",
  height: "100%",
};

export const CRYPTO_HEATMAP_WIDGET_CONFIG = {
  dataSource: "Crypto",
  blockSize: "market_cap_calc",
  blockColor: "change",
  locale: "en",
  symbolUrl: "",
  colorTheme: "dark",
  hasTopBar: false,
  isDataSetEnabled: false,
  isZoomEnabled: true,
  hasSymbolTooltip: true,
  isMonoSize: false,
  width: "100%",
  height: "100%",
};

export const CRYPTO_TECH_ANALYSIS_WIDGET_CONFIG = {
  interval: "1D",
  width: "100%",
  isTransparent: true,
  height: "100%",
  symbol: "BINANCE:BTCUSDT",
  showIntervalTabs: true,
  displayMode: "single",
  locale: "en",
  colorTheme: "dark"
};

export const TOP_STORIES_WIDGET_CONFIG = {
  displayMode: "regular",
  feedMode: "market",
  colorTheme: "dark",
  isTransparent: true,
  locale: "en",
  market: "stock",
  width: "100%",
  height: "100%",
};

/**
 * Economic calendar for `/calendar`.
 *
 * `height: "100%"` is load-bearing, not stylistic — see the note above
 * `MARKET_OVERVIEW_WIDGET_CONFIG`. A pixel height inside a fixed-height
 * `PanelBody` gets clipped, and what it clips is TradingView's attribution row.
 */
export const ECONOMIC_CALENDAR_WIDGET_CONFIG = {
  colorTheme: "dark",
  isTransparent: true,
  locale: "en",
  // The three markets that actually move a globally diversified watchlist.
  countryFilter: "us,eu,gb,jp,cn,in",
  importanceFilter: "0,1",
  width: "100%",
  height: "100%",
};

/**
 * Symbol-level events (earnings, dividends, splits) for `/calendar`.
 * Driven by the symbol shown, so this is the base config the page spreads over.
 */
export const SYMBOL_EVENTS_WIDGET_CONFIG = {
  colorTheme: "dark",
  isTransparent: true,
  locale: "en",
  width: "100%",
  height: "100%",
};

export const MARKET_DATA_WIDGET_CONFIG = {
  title: "Stocks",
  width: "100%",
  height: "100%",
  locale: "en",
  showSymbolLogo: true,
  colorTheme: "dark",
  isTransparent: false,
  backgroundColor: "#0F0F0F",
  symbolsGroups: [
    {
      name: "Commodities",
      symbols: [
        { name: "OANDA:XAUUSD", displayName: "Gold" },
        { name: "OANDA:XAGUSD", displayName: "Silver" },
        { name: "TVC:USOIL", displayName: "Crude Oil" },
      ],
    },

    {
      name: "Financial",
      symbols: [
        { name: "NYSE:JPM", displayName: "JPMorgan Chase" },
        { name: "NYSE:WFC", displayName: "Wells Fargo Co New" },
        { name: "NYSE:BAC", displayName: "Bank Amer Corp" },
        { name: "NYSE:HSBC", displayName: "Hsbc Hldgs Plc" },
        { name: "NYSE:C", displayName: "Citigroup Inc" },
        { name: "NYSE:MA", displayName: "Mastercard Incorporated" },
      ],
    },
    {
      name: "Technology",
      symbols: [
        { name: "NASDAQ:AAPL", displayName: "Apple" },
        { name: "NASDAQ:GOOGL", displayName: "Alphabet" },
        { name: "NASDAQ:MSFT", displayName: "Microsoft" },
        { name: "NASDAQ:META", displayName: "Meta Platforms" },
        { name: "NYSE:ORCL", displayName: "Oracle Corp" },
        { name: "NASDAQ:INTC", displayName: "Intel Corp" },
      ],
    },
    {
      name: "Services",
      symbols: [
        { name: "NASDAQ:AMZN", displayName: "Amazon" },
        { name: "NYSE:BABA", displayName: "Alibaba Group Hldg Ltd" },
        { name: "NYSE:T", displayName: "At&t Inc" },
        { name: "NASDAQ:WMT", displayName: "Walmart" },
        { name: "NYSE:V", displayName: "Visa" },
      ],
    },
  ],
};

export const SYMBOL_INFO_WIDGET_CONFIG = (symbol: string) => ({
  symbol: symbol.toUpperCase(),
  colorTheme: "dark",
  isTransparent: true,
  locale: "en",
  width: "100%",
  height: 170,
});

export const CANDLE_CHART_WIDGET_CONFIG = (symbol: string) => ({
  allow_symbol_change: false,
  calendar: false,
  details: true,
  hide_side_toolbar: true,
  hide_top_toolbar: false,
  hide_legend: false,
  hide_volume: false,
  hotlist: false,
  interval: "D",
  locale: "en",
  save_image: false,
  style: 1,
  symbol: symbol.toUpperCase(),
  theme: "dark",
  timezone: "Etc/UTC",
  backgroundColor: "#141414",
  gridColor: "#141414",
  watchlist: [],
  withdateranges: false,
  compareSymbols: [],
  studies: [],
  width: "100%",
  height: 600,
});

export const BASELINE_WIDGET_CONFIG = (symbol: string) => ({
  allow_symbol_change: false,
  calendar: false,
  details: false,
  hide_side_toolbar: true,
  hide_top_toolbar: false,
  hide_legend: false,
  hide_volume: false,
  hotlist: false,
  interval: "D",
  locale: "en",
  save_image: false,
  style: 10,
  symbol: symbol.toUpperCase(),
  theme: "dark",
  timezone: "Etc/UTC",
  backgroundColor: "#141414",
  gridColor: "#141414",
  watchlist: [],
  withdateranges: false,
  compareSymbols: [],
  studies: [],
  width: "100%",
  height: 600,
});

export const TECHNICAL_ANALYSIS_WIDGET_CONFIG = (symbol: string) => ({
  symbol: symbol.toUpperCase(),
  colorTheme: "dark",
  isTransparent: "true",
  locale: "en",
  width: "100%",
  height: "100%",
  interval: "1h",
  largeChartUrl: "",
});

export const COMPANY_PROFILE_WIDGET_CONFIG = (symbol: string) => ({
  symbol: symbol.toUpperCase(),
  colorTheme: "dark",
  isTransparent: "true",
  locale: "en",
  width: "100%",
  height: "100%",
});

export const COMPANY_FINANCIALS_WIDGET_CONFIG = (symbol: string) => ({
  symbol: symbol.toUpperCase(),
  colorTheme: "dark",
  isTransparent: "true",
  locale: "en",
  width: "100%",
  height: "100%",
  displayMode: "regular",
  largeChartUrl: "",
});

export const POPULAR_STOCK_SYMBOLS = [
  // Tech Giants (the big technology companies)
  "AAPL",
  "MSFT",
  "GOOGL",
  "AMZN",
  "TSLA",
  "META",
  "NVDA",
  "NFLX",
  "ORCL",
  "CRM",

  // Growing Tech Companies
  "ADBE",
  "INTC",
  "AMD",
  "PYPL",
  "UBER",
  "ZOOM",
  "SPOT",
  "SQ",
  "SHOP",
  "ROKU",

  // Newer Tech Companies
  "SNOW",
  "PLTR",
  "COIN",
  "RBLX",
  "DDOG",
  "CRWD",
  "NET",
  "OKTA",
  "TWLO",
  "ZM",

  // Consumer & Delivery Apps
  "DOCU",
  "PTON",
  "PINS",
  "SNAP",
  "LYFT",
  "DASH",
  "ABNB",
  "RIVN",
  "LCID",
  "NIO",

  // International Companies
  "XPEV",
  "LI",
  "BABA",
  "JD",
  "PDD",
  "TME",
  "BILI",
  "DIDI",
  "GRAB",
  "SE",
];

export const NO_MARKET_NEWS =
  '<p class="mobile-text" style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#4b5563;">No market news available today. Please check back tomorrow.</p>';

export const WATCHLIST_TABLE_HEADER = [
  "Company",
  "Symbol",
  "Price",
  "Change",
  "Market Cap",
  "P/E Ratio",
  "Alert",
  "Action",
];

export const STATIC_TICKER_CONFIG = {
  symbols: [
    { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
    { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
    { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
    { proName: "OANDA:XAUUSD", title: "Gold" },
  ],
  colorTheme: "dark",
  isTransparent: true,
  showSymbolLogo: true,
  locale: "en",
};

export const CRYPTO_CURRENCY_OVERVIEW_CONFIG = {
  container_id: "tradingview-widget-container",
  symbols: [
    ["Bitcoin", "BTC/USD"],
    ["Ethereum", "ETH/USD"],
    ["Ripple", "XRP/USD"],
    ["Litecoin", "LTC/USD"],
    ["Bitcoin Cash", "BCH/USD"],
  ],
  chartOnly: false,
  width: "100%",
  height: "100%",
  locale: "en",
  colorTheme: "dark",
  gridLineColor: "rgba(240, 243, 250, 0)",
  isTransparent: true,
  autosize: true,
  showVolume: false,
  hideDateRanges: false,
  scalePosition: "no",
  scaleMode: "Normal",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif",
  noTimeScale: false,
  valuesTracking: "1",
  chartType: "area",
  lineColor: "#0FEDBE",
  topColor: "rgba(15, 237, 190, 0.3)",
  bottomColor: "rgba(15, 237, 190, 0)",
};

export const CRYPTO_MARKET_WIDGET_CONFIG = {
  width: "100%",
  height: "600",
  market: "crypto",
  title: "Crypto Market",
  colorTheme: "dark",
  isTransparent: true,
  locale: "en",
  symbol: "BTC/USD",
  type: "chart",
  showSymbolLogo: true,
  backgroundColor: "#141414",
};

// Add these to your lib/constants.ts

export const BTC_FULL_HISTORY_CONFIG = {
  autosize: true,
  symbol: "INDEX:BTCUSD", // This is the key for the longest history
  interval: "D",
  timezone: "Etc/UTC",
  theme: "dark",
  style: "1",
  locale: "en",
  enable_publishing: false,
  allow_symbol_change: true,
  hide_side_toolbar: false, // Set to false so you can use drawing tools
  calendar: false,
  show_popup_button: true,
  popup_width: "1000",
  popup_height: "650",
  support_host: "https://www.tradingview.com",
  container_id: "tradingview_btc_history",
};

export const POPULAR_COINS_MARKET_CONFIG = {
  colorTheme: "dark",
  dateRange: "12M",
  showChart: true,
  locale: "en",
  largeChartHeight: 312,
  isTransparent: true,
  showSymbolLogo: true,
  showFloatingTooltip: false,
  tabs: [
    {
      title: "Popular Crypto",
      symbols: [
        { s: "BITSTAMP:BTCUSD", d: "Bitcoin" },
        { s: "BITSTAMP:ETHUSD", d: "Ethereum" },
        { s: "BINANCE:SOLUSDT", d: "Solana" },
        { s: "BINANCE:XRPUSDT", d: "Ripple" },
        { s: "BINANCE:ADAUSDT", d: "Cardano" },
      ],
    },
  ],
};

export const SYMBOL_TIMELINE_WIDGET_CONFIG = (symbol: string) => ({
  feedMode: "symbol",
  symbol: symbol,
  colorTheme: "dark",
  isTransparent: true,
  displayMode: "regular",
  width: "100%",
  height: "100%",
  locale: "en",
});

// lib/constants.ts
export const BTC_ADVANCED_CONFIG = (range: string, interval: string) => ({
  autosize: true,
  symbol: "INDEX:BTCUSD", // Maximum history available
  interval: interval,
  range: range,
  timezone: "Etc/UTC",
  theme: "dark",
  style: "1",
  locale: "en",
  enable_publishing: false,
  hide_top_toolbar: true, // We will use our own custom buttons
  hide_legend: false,
  save_image: false,
  container_id: "tradingview_btc_history",
  support_host: "https://www.tradingview.com",
});

// Trading View Symbols set up

export const TRADINGVIEW_EXCHANGES = [
  { value: 'NASDAQ', name: 'NASDAQ', desc: 'NASDAQ Stock Exchange' },
  { value: 'NYSE', name: 'NYSE', desc: 'New York Stock Exchange' },

  { value: 'BINANCE', name: 'BINANCE', desc: 'Binance Crypto Exchange' },
  
  { value: 'ARCA', name: 'ARCA', desc: 'NYSE ARCA Exchange' },
  { value: 'BATS', name: 'BATS', desc: 'BATS Exchange' },
  { value: 'OTC', name: 'OTC', desc: 'Over-The-Counter Markets' },
  { value: 'OTCQX', name: 'OTCQX', desc: 'OTCQX Market' },
  { value: 'OTCQB', name: 'OTCQB', desc: 'OTCQB Market' },
  { value: 'PINK', name: 'PINK', desc: 'Pink Sheets' },

  

  { value: 'XETRA', name: 'XETRA', desc: 'Deutsche Börse XETRA' },
  { value: 'FWB', name: 'FWB', desc: 'Frankfurt Stock Exchange (FWB)' },
  { value: 'EURONEXT', name: 'EURONEXT', desc: 'Euronext' },
  { value: 'LSE', name: 'LSE', desc: 'London Stock Exchange' },
  { value: 'HKEX', name: 'HKEX', desc: 'Hong Kong Stock Exchange' },
  { value: 'TSE', name: 'TSE', desc: 'Tokyo Stock Exchange' },
  { value: 'SSE', name: 'SSE', desc: 'Shanghai Stock Exchange' },
  { value: 'ASX', name: 'ASX', desc: 'Australian Securities Exchange' },
  { value: 'TSX', name: 'TSX', desc: 'Toronto Stock Exchange' },
  { value: 'TSXV', name: 'TSXV', desc: 'Toronto Venture Exchange' },
  { value: 'SWX', name: 'SWX', desc: 'SIX Swiss Exchange' },
  { value: 'OSL', name: 'OSL', desc: 'Oslo Stock Exchange' },
  { value: 'BME', name: 'BME', desc: 'Bolsa de Madrid' },
  { value: 'NSE', name: 'NSE', desc: 'National Stock Exchange of India' },
  { value: 'BSE', name: 'BSE', desc: 'Bombay Stock Exchange' },
  { value: 'KRX', name: 'KRX', desc: 'Korea Exchange' },
  { value: 'JSE', name: 'JSE', desc: 'Johannesburg Stock Exchange' },
  { value: 'BOVESPA', name: 'BOVESPA', desc: 'B3 (Brasil Bolsa Balcão)' },
  { value: 'BMV', name: 'BMV', desc: 'Bolsa Mexicana de Valores' },
  { value: 'TWSE', name: 'TWSE', desc: 'Taiwan Stock Exchange' },
  { value: 'SGX', name: 'SGX', desc: 'Singapore Exchange' },
  { value: 'IDX', name: 'IDX', desc: 'Indonesia Stock Exchange' },
  { value: 'TASE', name: 'TASE', desc: 'Tel Aviv Stock Exchange' },
  { value: 'ATHEN', name: 'ATHEN', desc: 'Athens Stock Exchange' },
  { value: 'ICE', name: 'ICE', desc: 'Intercontinental Exchange' },
  { value: 'STO', name: 'STO', desc: 'Stockholm Stock Exchange' },
  { value: 'BURSA', name: 'BURSA', desc: 'Bursa Malaysia' },
  { value: 'SET', name: 'SET', desc: 'Stock Exchange of Thailand' },
  { value: 'BOLCR', name: 'BOLCR', desc: 'Bolsa de Valores de Costa Rica' },
  { value: 'BVCV', name: 'BVCV', desc: 'Bolsa de Valores de Caracas' },
  { value: 'MVB', name: 'MVB', desc: 'Malta Stock Exchange' },
] as const;

export const TRADINGVIEW_EXCHANGE_SET = new Set(
  TRADINGVIEW_EXCHANGES.map(e => e.value)
);
