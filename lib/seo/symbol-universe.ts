/**
 * The curated set of symbols `/stocks/[symbol]` pre-renders, lists in the
 * sitemap, and shows in the `/stocks` directory. Every other symbol still
 * works — the page has no allowlist check, `formatForTVWidgets` handles
 * anything — it just renders `noindex` and isn't pre-built.
 *
 * That split is deliberate. Yahoo and Finnhub between them resolve tens of
 * thousands of tickers, and Google explicitly treats "pages generated
 * automatically... with no manual review" as a form of scaled content abuse
 * when they don't carry enough unique value per page. A curated core that
 * Google can crawl, index and trust is worth far more than the same content
 * spread across an unbounded, un-vetted long tail — see the discussion this
 * file's companion, `/data-sources`, links to.
 *
 * WHY EACH ENTRY CARRIES A NAME AND A SECTOR, not just a ticker: the directory
 * at `/stocks` used to render this list as bare four-letter strings, which is
 * both a bad page for a human — nobody browses by ticker unless they already
 * know the ticker — and an almost contentless one for a crawler. The name is
 * the searchable text ("Freeport-McMoRan" is a query; "FCX" mostly isn't) and
 * the sector is what turns a 500-item wall into eleven browsable groups.
 *
 * These are static, editorial values rather than live provider fields on
 * purpose: `/stocks` renders as a fully static page with no upstream calls,
 * and grouping 500 symbols by sector from live data would mean 500 profile
 * requests to render an index. A company name and its sector change on the
 * order of once a decade; a stale one here is a cosmetic edit, not a bug.
 *
 * EVERY ENTRY WAS VERIFIED AGAINST BOTH UPSTREAMS before being added, because
 * a symbol page needs both and they disagree about symbol format:
 *
 *   1. Yahoo's chart endpoint — the server-rendered price panel. The `name`
 *      values below are that endpoint's own `longName`, not retyped.
 *   2. TradingView's symbol search, on the `EXCHANGE:TICKER` string
 *      `formatForTVWidgets` derives — the five embedded widgets.
 *
 * Neither check is ceremony. The first caught three dead tickers already in
 * this file and therefore already in the sitemap: `ZOOM` (a delisted Zoom
 * Telephonics, nothing to do with Zoom Communications), `SQ` (Block renamed to
 * `XYZ`) and `DIDI` (delisted from the NYSE in 2022). The second caught every
 * Hong Kong symbol at once — Yahoo pads the stock code (`0700.HK`) and
 * TradingView does not (`HKEX:700`) — plus Borsa Italiana, which the suffix
 * table was sending to `EURONEXT:` instead of `MIL:`. Both are fixed in
 * `symbol-format.ts`; both would have shipped as pages with a correct price
 * above five "invalid symbol" widgets.
 *
 * Run both before appending. A curated symbol is a sitemap entry, and a
 * sitemap entry that half-renders is worse than no entry at all.
 *
 * INTERNATIONAL LISTINGS ARE FIRST-CLASS HERE, not ADR substitutes. An
 * earlier version of this file kept to US-listed ADRs on the grounds that a
 * foreign suffix was hard to confirm by hand — true when the only check was
 * hand-checking, and moot now that both upstreams are queried directly. Note
 * that the same company can legitimately appear more than once (Rio Tinto on
 * the NYSE, the LSE and the ASX): those are three securities, in three
 * currencies, on three trading calendars, and each gets its own page.
 *
 * Finnhub is deliberately NOT part of the verification, because
 * `/stocks/[symbol]` no longer asks it about foreign listings at all — see
 * the `loadSymbolData` note in `app/(root)/stocks/[symbol]/page.tsx` for the
 * wrong-company bug that caused.
 */

export const SECTORS = [
  {
    id: 'technology',
    label: 'Technology',
    blurb: 'Software, semiconductors, hardware and IT services.',
  },
  {
    id: 'communication',
    label: 'Communication Services',
    blurb: 'Telecom carriers, streaming, social platforms and gaming.',
  },
  {
    id: 'consumer-discretionary',
    label: 'Consumer Discretionary',
    blurb: 'Retail, autos, travel, restaurants and apparel.',
  },
  {
    id: 'consumer-staples',
    label: 'Consumer Staples',
    blurb: 'Food, beverages, household goods and grocery.',
  },
  {
    id: 'financials',
    label: 'Financials',
    blurb: 'Banks, payments, insurers, exchanges and asset managers.',
  },
  {
    id: 'healthcare',
    label: 'Healthcare',
    blurb: 'Pharmaceuticals, biotech, devices, insurers and providers.',
  },
  {
    id: 'industrials',
    label: 'Industrials',
    blurb: 'Aerospace and defence, machinery, rail and logistics.',
  },
  {
    id: 'energy',
    label: 'Energy',
    blurb: 'Oil and gas producers, refiners, services and pipelines.',
  },
  {
    id: 'materials',
    label: 'Materials',
    blurb: 'Chemicals, industrial gases, metals and mining.',
  },
  {
    id: 'real-estate',
    label: 'Real Estate',
    blurb: 'REITs across towers, data centres, logistics and retail.',
  },
  {
    id: 'utilities',
    label: 'Utilities',
    blurb: 'Regulated electric, gas and renewable power.',
  },
] as const;

export type SectorId = (typeof SECTORS)[number]['id'];
export type Sector = (typeof SECTORS)[number];

/**
 * The venues the directory covers, in the TradingView exchange codes
 * `lib/seo/symbol-format.ts` emits — so an entry's `exchange` is the same
 * string `exchangeCodeFor(entry.symbol)` produces, and the two can be checked
 * against each other by test rather than trusted to agree.
 *
 * `short` is the city (or the house name, where that's what people say —
 * "Nasdaq", not "New York"). It exists because the full label does not fit a
 * phone-width card: "London Stock Exchange" truncated to "London Stock E…"
 * and "Toronto Stock Exchange" to "Toront…", which is worse than either the
 * long form or a clean short one. Both forms ship in the HTML — the mobile
 * layout hides one with CSS rather than dropping it — so nothing is lost to a
 * crawler reading the page at any viewport.
 *
 * `region` exists for grouping on `/stocks` and nothing else. It is a
 * browsing convenience, not a claim about where a company operates: Rio Tinto
 * appears under Europe (LSE), Asia-Pacific (ASX) and North America (its NYSE
 * ADR) because it genuinely has three listings, and each one has its own
 * currency, session and page.
 */
export const EXCHANGES = [
  { code: 'NYSE', label: 'NYSE', short: 'NYSE', country: 'United States', region: 'North America', flag: '🇺🇸' },
  { code: 'NASDAQ', label: 'Nasdaq', short: 'Nasdaq', country: 'United States', region: 'North America', flag: '🇺🇸' },
  { code: 'TSX', label: 'Toronto Stock Exchange', short: 'Toronto', country: 'Canada', region: 'North America', flag: '🇨🇦' },
  { code: 'LSE', label: 'London Stock Exchange', short: 'London', country: 'United Kingdom', region: 'Europe', flag: '🇬🇧' },
  { code: 'XETR', label: 'Deutsche Börse Xetra', short: 'Xetra', country: 'Germany', region: 'Europe', flag: '🇩🇪' },
  { code: 'EURONEXT', label: 'Euronext', short: 'Euronext', country: 'France & Netherlands', region: 'Europe', flag: '🇪🇺' },
  { code: 'MIL', label: 'Borsa Italiana', short: 'Milan', country: 'Italy', region: 'Europe', flag: '🇮🇹' },
  { code: 'SIX', label: 'SIX Swiss Exchange', short: 'Zurich', country: 'Switzerland', region: 'Europe', flag: '🇨🇭' },
  { code: 'TSE', label: 'Tokyo Stock Exchange', short: 'Tokyo', country: 'Japan', region: 'Asia-Pacific', flag: '🇯🇵' },
  { code: 'HKEX', label: 'Hong Kong Stock Exchange', short: 'Hong Kong', country: 'Hong Kong', region: 'Asia-Pacific', flag: '🇭🇰' },
  { code: 'ASX', label: 'Australian Securities Exchange', short: 'Sydney', country: 'Australia', region: 'Asia-Pacific', flag: '🇦🇺' },
  { code: 'NSE', label: 'National Stock Exchange of India', short: 'Mumbai', country: 'India', region: 'Asia-Pacific', flag: '🇮🇳' },
  { code: 'TWSE', label: 'Taiwan Stock Exchange', short: 'Taipei', country: 'Taiwan', region: 'Asia-Pacific', flag: '🇹🇼' },
  { code: 'KRX', label: 'Korea Exchange', short: 'Seoul', country: 'South Korea', region: 'Asia-Pacific', flag: '🇰🇷' },
] as const;

export type ExchangeCode = (typeof EXCHANGES)[number]['code'];
export type Exchange = (typeof EXCHANGES)[number];
export type RegionId = (typeof EXCHANGES)[number]['region'];

export const REGIONS: readonly RegionId[] = ['North America', 'Europe', 'Asia-Pacific'];

export interface DirectoryEntry {
  /** Ticker as it appears in the URL and in every provider call. Yahoo's
   *  convention: bare for US listings, exchange-suffixed otherwise
   *  (`VOD.L`, `7203.T`, `0700.HK`). */
  symbol: string;
  /** Legal/common company name, as returned by Yahoo's `longName`. */
  name: string;
  sector: SectorId;
  exchange: ExchangeCode;
}

/**
 * Sector placement follows GICS where GICS is unsurprising, and follows what a
 * person browsing a directory would expect where it isn't. Uber and Lyft are
 * the clearest example: GICS reclassified both into Industrials (Passenger
 * Ground Transportation) in 2023, which is defensible for an index committee
 * and useless for someone scanning this page for ride-hailing. They sit under
 * Consumer Discretionary here. Nothing downstream depends on these being GICS,
 * and the page never claims they are.
 */
export const SYMBOL_DIRECTORY: readonly DirectoryEntry[] = [
  // ── Technology ────────────────────────────────────────────────────────────
  { symbol: 'AAPL', name: 'Apple Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'MSFT', name: 'Microsoft Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'AVGO', name: 'Broadcom Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ORCL', name: 'Oracle Corporation', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'CRM', name: 'Salesforce, Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'ADBE', name: 'Adobe Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'AMD', name: 'Advanced Micro Devices, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'INTC', name: 'Intel Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'IBM', name: 'International Business Machines Corporation', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'CSCO', name: 'Cisco Systems, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ACN', name: 'Accenture plc', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'TXN', name: 'Texas Instruments Incorporated', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'QCOM', name: 'QUALCOMM Incorporated', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'MU', name: 'Micron Technology, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'AMAT', name: 'Applied Materials, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'LRCX', name: 'Lam Research Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'KLAC', name: 'KLA Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'NOW', name: 'ServiceNow, Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'INTU', name: 'Intuit Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ADP', name: 'Automatic Data Processing, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'PANW', name: 'Palo Alto Networks, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'SNPS', name: 'Synopsys, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'CDNS', name: 'Cadence Design Systems, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ADSK', name: 'Autodesk, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'TEAM', name: 'Atlassian Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'WDAY', name: 'Workday, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'HUBS', name: 'HubSpot, Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'MDB', name: 'MongoDB, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ZS', name: 'Zscaler, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'DDOG', name: 'Datadog, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'CRWD', name: 'CrowdStrike Holdings, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'NET', name: 'Cloudflare, Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'OKTA', name: 'Okta, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'TWLO', name: 'Twilio Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'DOCU', name: 'DocuSign, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'SNOW', name: 'Snowflake Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'PLTR', name: 'Palantir Technologies Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ANET', name: 'Arista Networks, Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'DELL', name: 'Dell Technologies Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'SMCI', name: 'Super Micro Computer, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ARM', name: 'Arm Holdings plc', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ON', name: 'ON Semiconductor Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'NXPI', name: 'NXP Semiconductors N.V.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'MRVL', name: 'Marvell Technology, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'ADI', name: 'Analog Devices, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'MCHP', name: 'Microchip Technology Incorporated', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'TSM', name: 'Taiwan Semiconductor Manufacturing Company Limited', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'ASML', name: 'ASML Holding N.V.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'SAP', name: 'SAP SE', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'INFY', name: 'Infosys Limited', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'ZM', name: 'Zoom Communications, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'SHOP', name: 'Shopify Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'APP', name: 'AppLovin Corporation', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'TTD', name: 'The Trade Desk, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'MSTR', name: 'Strategy Inc', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'FTNT', name: 'Fortinet, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'SWKS', name: 'Skyworks Solutions, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'QRVO', name: 'Qorvo, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'MPWR', name: 'Monolithic Power Systems, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'AKAM', name: 'Akamai Technologies, Inc.', sector: 'technology', exchange: 'NASDAQ' },
  { symbol: 'EPAM', name: 'EPAM Systems, Inc.', sector: 'technology', exchange: 'NYSE' },
  { symbol: 'FSLR', name: 'First Solar, Inc.', sector: 'technology', exchange: 'NASDAQ' },

  // ── Communication Services ────────────────────────────────────────────────
  { symbol: 'GOOGL', name: 'Alphabet Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'META', name: 'Meta Platforms, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'NFLX', name: 'Netflix, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'DIS', name: 'The Walt Disney Company', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'CMCSA', name: 'Comcast Corporation', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'T', name: 'AT&T Inc.', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'VZ', name: 'Verizon Communications Inc.', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'TMUS', name: 'T-Mobile US, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'SPOT', name: 'Spotify Technology S.A.', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'SNAP', name: 'Snap Inc.', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'PINS', name: 'Pinterest, Inc.', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'RBLX', name: 'Roblox Corporation', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'EA', name: 'Electronic Arts Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'TTWO', name: 'Take-Two Interactive Software, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'WBD', name: 'Warner Bros. Discovery, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'LYV', name: 'Live Nation Entertainment, Inc.', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'ROKU', name: 'Roku, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'TME', name: 'Tencent Music Entertainment Group', sector: 'communication', exchange: 'NYSE' },
  { symbol: 'BILI', name: 'Bilibili Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'NTES', name: 'NetEase, Inc.', sector: 'communication', exchange: 'NASDAQ' },
  { symbol: 'BIDU', name: 'Baidu, Inc.', sector: 'communication', exchange: 'NASDAQ' },

  // ── Consumer Discretionary ────────────────────────────────────────────────
  { symbol: 'AMZN', name: 'Amazon.com, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'TSLA', name: 'Tesla, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'HD', name: 'The Home Depot, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'LOW', name: "Lowe's Companies, Inc.", sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'MCD', name: "McDonald's Corporation", sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'NKE', name: 'NIKE, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'SBUX', name: 'Starbucks Corporation', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'TGT', name: 'Target Corporation', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'BKNG', name: 'Booking Holdings Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'MAR', name: 'Marriott International, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'HLT', name: 'Hilton Worldwide Holdings Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'DAL', name: 'Delta Air Lines, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'F', name: 'Ford Motor Company', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'GM', name: 'General Motors Company', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'RIVN', name: 'Rivian Automotive, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'LCID', name: 'Lucid Group, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'NIO', name: 'NIO Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'XPEV', name: 'XPeng Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'LI', name: 'Li Auto Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'BABA', name: 'Alibaba Group Holding Limited', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'JD', name: 'JD.com, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'PDD', name: 'PDD Holdings Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'SE', name: 'Sea Limited', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'MELI', name: 'MercadoLibre, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'GRAB', name: 'Grab Holdings Limited', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'ABNB', name: 'Airbnb, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'DASH', name: 'DoorDash, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'UBER', name: 'Uber Technologies, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'LYFT', name: 'Lyft, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'TJX', name: 'The TJX Companies, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'ROST', name: 'Ross Stores, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'YUM', name: 'Yum! Brands, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'CMG', name: 'Chipotle Mexican Grill, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'LULU', name: 'lululemon athletica inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'RACE', name: 'Ferrari N.V.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'STLA', name: 'Stellantis N.V.', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'PTON', name: 'Peloton Interactive, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'TM', name: 'Toyota Motor Corporation', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'SONY', name: 'Sony Group Corporation', sector: 'consumer-discretionary', exchange: 'NYSE' },
  { symbol: 'ORLY', name: 'O\'Reilly Automotive, Inc.', sector: 'consumer-discretionary', exchange: 'NASDAQ' },
  { symbol: 'AZO', name: 'AutoZone, Inc.', sector: 'consumer-discretionary', exchange: 'NYSE' },

  // ── Consumer Staples ──────────────────────────────────────────────────────
  { symbol: 'WMT', name: 'Walmart Inc.', sector: 'consumer-staples', exchange: 'NASDAQ' },
  { symbol: 'COST', name: 'Costco Wholesale Corporation', sector: 'consumer-staples', exchange: 'NASDAQ' },
  { symbol: 'PG', name: 'The Procter & Gamble Company', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'KO', name: 'The Coca-Cola Company', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'PEP', name: 'PepsiCo, Inc.', sector: 'consumer-staples', exchange: 'NASDAQ' },
  { symbol: 'PM', name: 'Philip Morris International Inc.', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'MO', name: 'Altria Group, Inc.', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'MDLZ', name: 'Mondelez International, Inc.', sector: 'consumer-staples', exchange: 'NASDAQ' },
  { symbol: 'KMB', name: 'Kimberly-Clark Corporation', sector: 'consumer-staples', exchange: 'NASDAQ' },
  { symbol: 'CL', name: 'Colgate-Palmolive Company', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'EL', name: 'The Estée Lauder Companies Inc.', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'KR', name: 'The Kroger Co.', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'SYY', name: 'Sysco Corporation', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'UL', name: 'Unilever PLC', sector: 'consumer-staples', exchange: 'NYSE' },
  { symbol: 'DEO', name: 'Diageo plc', sector: 'consumer-staples', exchange: 'NYSE' },

  // ── Financials ────────────────────────────────────────────────────────────
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'BAC', name: 'Bank of America Corporation', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'WFC', name: 'Wells Fargo & Company', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'C', name: 'Citigroup Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'GS', name: 'The Goldman Sachs Group, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'MS', name: 'Morgan Stanley', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'V', name: 'Visa Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'MA', name: 'Mastercard Incorporated', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'AXP', name: 'American Express Company', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'BLK', name: 'BlackRock, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'SPGI', name: 'S&P Global Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'SCHW', name: 'The Charles Schwab Corporation', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'PNC', name: 'The PNC Financial Services Group, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'USB', name: 'U.S. Bancorp', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'COF', name: 'Capital One Financial Corporation', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'AIG', name: 'American International Group, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'MET', name: 'MetLife, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'PRU', name: 'Prudential Financial, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'CB', name: 'Chubb Limited', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'PGR', name: 'The Progressive Corporation', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'ICE', name: 'Intercontinental Exchange, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'CME', name: 'CME Group Inc.', sector: 'financials', exchange: 'NASDAQ' },
  { symbol: 'KKR', name: 'KKR & Co. Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'BX', name: 'Blackstone Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'HSBC', name: 'HSBC Holdings plc', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'PYPL', name: 'PayPal Holdings, Inc.', sector: 'financials', exchange: 'NASDAQ' },
  { symbol: 'XYZ', name: 'Block, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'COIN', name: 'Coinbase Global, Inc.', sector: 'financials', exchange: 'NASDAQ' },
  { symbol: 'BRK-B', name: 'Berkshire Hathaway Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'APO', name: 'Apollo Global Management, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'MSCI', name: 'MSCI Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'CBOE', name: 'Cboe Global Markets, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'NDAQ', name: 'Nasdaq, Inc.', sector: 'financials', exchange: 'NASDAQ' },
  { symbol: 'TRV', name: 'The Travelers Companies, Inc.', sector: 'financials', exchange: 'NYSE' },
  { symbol: 'AFL', name: 'Aflac Incorporated', sector: 'financials', exchange: 'NYSE' },

  // ── Healthcare ────────────────────────────────────────────────────────────
  { symbol: 'JNJ', name: 'Johnson & Johnson', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'UNH', name: 'UnitedHealth Group Incorporated', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'PFE', name: 'Pfizer Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'MRK', name: 'Merck & Co., Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'ABBV', name: 'AbbVie Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'LLY', name: 'Eli Lilly and Company', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'TMO', name: 'Thermo Fisher Scientific Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'ABT', name: 'Abbott Laboratories', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'BMY', name: 'Bristol-Myers Squibb Company', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'AMGN', name: 'Amgen Inc.', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'GILD', name: 'Gilead Sciences, Inc.', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'CVS', name: 'CVS Health Corporation', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'ISRG', name: 'Intuitive Surgical, Inc.', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'SYK', name: 'Stryker Corporation', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'BSX', name: 'Boston Scientific Corporation', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'MDT', name: 'Medtronic plc', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'DHR', name: 'Danaher Corporation', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'VRTX', name: 'Vertex Pharmaceuticals Incorporated', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'REGN', name: 'Regeneron Pharmaceuticals, Inc.', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'ZTS', name: 'Zoetis Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'CI', name: 'The Cigna Group', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'ELV', name: 'Elevance Health, Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'HCA', name: 'HCA Healthcare, Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'MRNA', name: 'Moderna, Inc.', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'NVO', name: 'Novo Nordisk A/S', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'AZN', name: 'AstraZeneca PLC', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'GSK', name: 'GSK plc', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'SNY', name: 'Sanofi', sector: 'healthcare', exchange: 'NASDAQ' },
  { symbol: 'MCK', name: 'McKesson Corporation', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'COR', name: 'Cencora, Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'EW', name: 'Edwards Lifesciences Corporation', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'RMD', name: 'ResMed Inc.', sector: 'healthcare', exchange: 'NYSE' },
  { symbol: 'ZBH', name: 'Zimmer Biomet Holdings, Inc.', sector: 'healthcare', exchange: 'NYSE' },

  // ── Industrials ───────────────────────────────────────────────────────────
  { symbol: 'BA', name: 'The Boeing Company', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'CAT', name: 'Caterpillar Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'GE', name: 'GE Aerospace', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'MMM', name: '3M Company', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'HON', name: 'Honeywell International Inc.', sector: 'industrials', exchange: 'NASDAQ' },
  { symbol: 'RTX', name: 'RTX Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'LMT', name: 'Lockheed Martin Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'NOC', name: 'Northrop Grumman Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'GD', name: 'General Dynamics Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'LHX', name: 'L3Harris Technologies, Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'UPS', name: 'United Parcel Service, Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'FDX', name: 'FedEx Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'DE', name: 'Deere & Company', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'EMR', name: 'Emerson Electric Co.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'ETN', name: 'Eaton Corporation plc', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'ITW', name: 'Illinois Tool Works Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'PH', name: 'Parker-Hannifin Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'CMI', name: 'Cummins Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'CSX', name: 'CSX Corporation', sector: 'industrials', exchange: 'NASDAQ' },
  { symbol: 'UNP', name: 'Union Pacific Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'NSC', name: 'Norfolk Southern Corporation', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'WM', name: 'Waste Management, Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'TT', name: 'Trane Technologies plc', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'JCI', name: 'Johnson Controls International plc', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'ODFL', name: 'Old Dominion Freight Line, Inc.', sector: 'industrials', exchange: 'NASDAQ' },
  { symbol: 'URI', name: 'United Rentals, Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'PWR', name: 'Quanta Services, Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'RSG', name: 'Republic Services, Inc.', sector: 'industrials', exchange: 'NYSE' },
  { symbol: 'FAST', name: 'Fastenal Company', sector: 'industrials', exchange: 'NASDAQ' },

  // ── Energy ────────────────────────────────────────────────────────────────
  { symbol: 'XOM', name: 'ExxonMobil Holdings Corporation', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'CVX', name: 'Chevron Corporation', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'COP', name: 'ConocoPhillips', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'SLB', name: 'SLB N.V.', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'EOG', name: 'EOG Resources, Inc.', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'PSX', name: 'Phillips 66', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'MPC', name: 'Marathon Petroleum Corporation', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'VLO', name: 'Valero Energy Corporation', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'OXY', name: 'Occidental Petroleum Corporation', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'KMI', name: 'Kinder Morgan, Inc.', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'BP', name: 'BP p.l.c.', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'SHEL', name: 'Shell plc', sector: 'energy', exchange: 'NYSE' },
  { symbol: 'EQNR', name: 'Equinor ASA', sector: 'energy', exchange: 'NYSE' },

  // ── Materials ─────────────────────────────────────────────────────────────
  { symbol: 'LIN', name: 'Linde plc', sector: 'materials', exchange: 'NASDAQ' },
  { symbol: 'SHW', name: 'The Sherwin-Williams Company', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'APD', name: 'Air Products and Chemicals, Inc.', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'ECL', name: 'Ecolab Inc.', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'DOW', name: 'Dow Inc.', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'NUE', name: 'Nucor Corporation', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'NEM', name: 'Newmont Corporation', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'FCX', name: 'Freeport-McMoRan Inc.', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'RIO', name: 'Rio Tinto Group', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'BHP', name: 'BHP Group Limited', sector: 'materials', exchange: 'NYSE' },
  { symbol: 'VMC', name: 'Vulcan Materials Company', sector: 'materials', exchange: 'NYSE' },

  // ── Real Estate ───────────────────────────────────────────────────────────
  { symbol: 'AMT', name: 'American Tower Corporation', sector: 'real-estate', exchange: 'NYSE' },
  { symbol: 'PLD', name: 'Prologis, Inc.', sector: 'real-estate', exchange: 'NYSE' },
  { symbol: 'EQIX', name: 'Equinix, Inc.', sector: 'real-estate', exchange: 'NASDAQ' },
  { symbol: 'CCI', name: 'Crown Castle Inc.', sector: 'real-estate', exchange: 'NYSE' },
  { symbol: 'SPG', name: 'Simon Property Group, Inc.', sector: 'real-estate', exchange: 'NYSE' },
  { symbol: 'O', name: 'Realty Income Corporation', sector: 'real-estate', exchange: 'NYSE' },
  { symbol: 'PSA', name: 'Public Storage', sector: 'real-estate', exchange: 'NYSE' },
  { symbol: 'DLR', name: 'Digital Realty Trust, Inc.', sector: 'real-estate', exchange: 'NYSE' },

  // ── Utilities ─────────────────────────────────────────────────────────────
  { symbol: 'NEE', name: 'NextEra Energy, Inc.', sector: 'utilities', exchange: 'NYSE' },
  { symbol: 'DUK', name: 'Duke Energy Corporation', sector: 'utilities', exchange: 'NYSE' },
  { symbol: 'SO', name: 'The Southern Company', sector: 'utilities', exchange: 'NYSE' },
  { symbol: 'AEP', name: 'American Electric Power Company, Inc.', sector: 'utilities', exchange: 'NASDAQ' },
  { symbol: 'D', name: 'Dominion Energy, Inc.', sector: 'utilities', exchange: 'NYSE' },
  { symbol: 'EXC', name: 'Exelon Corporation', sector: 'utilities', exchange: 'NASDAQ' },
  { symbol: 'SRE', name: 'Sempra', sector: 'utilities', exchange: 'NYSE' },
  { symbol: 'XEL', name: 'Xcel Energy Inc.', sector: 'utilities', exchange: 'NASDAQ' },

  // ── London Stock Exchange ────────────────────────────────────────────────
  { symbol: 'VOD.L', name: 'Vodafone Group Public Limited Company', sector: 'communication', exchange: 'LSE' },
  { symbol: 'LLOY.L', name: 'Lloyds Banking Group plc', sector: 'financials', exchange: 'LSE' },
  { symbol: 'BARC.L', name: 'Barclays PLC', sector: 'financials', exchange: 'LSE' },
  { symbol: 'HSBA.L', name: 'HSBC Holdings plc', sector: 'financials', exchange: 'LSE' },
  { symbol: 'NWG.L', name: 'NatWest Group plc', sector: 'financials', exchange: 'LSE' },
  { symbol: 'STAN.L', name: 'Standard Chartered PLC', sector: 'financials', exchange: 'LSE' },
  { symbol: 'TSCO.L', name: 'Tesco PLC', sector: 'consumer-staples', exchange: 'LSE' },
  { symbol: 'REL.L', name: 'RELX PLC', sector: 'industrials', exchange: 'LSE' },
  { symbol: 'GLEN.L', name: 'Glencore plc', sector: 'materials', exchange: 'LSE' },
  { symbol: 'AAL.L', name: 'Anglo American plc', sector: 'materials', exchange: 'LSE' },
  { symbol: 'SSE.L', name: 'SSE plc', sector: 'utilities', exchange: 'LSE' },
  { symbol: 'IMB.L', name: 'Imperial Brands PLC', sector: 'consumer-staples', exchange: 'LSE' },
  { symbol: 'BATS.L', name: 'British American Tobacco p.l.c.', sector: 'consumer-staples', exchange: 'LSE' },
  { symbol: 'CPG.L', name: 'Compass Group PLC', sector: 'consumer-discretionary', exchange: 'LSE' },
  { symbol: 'EXPN.L', name: 'Experian plc', sector: 'industrials', exchange: 'LSE' },
  { symbol: 'LSEG.L', name: 'London Stock Exchange Group plc', sector: 'financials', exchange: 'LSE' },
  { symbol: 'WPP.L', name: 'WPP plc', sector: 'communication', exchange: 'LSE' },
  { symbol: 'ULVR.L', name: 'Unilever PLC', sector: 'consumer-staples', exchange: 'LSE' },
  { symbol: 'AZN.L', name: 'AstraZeneca PLC', sector: 'healthcare', exchange: 'LSE' },
  { symbol: 'GSK.L', name: 'GSK plc', sector: 'healthcare', exchange: 'LSE' },
  { symbol: 'SHEL.L', name: 'Shell plc', sector: 'energy', exchange: 'LSE' },
  { symbol: 'RIO.L', name: 'Rio Tinto Group', sector: 'materials', exchange: 'LSE' },
  { symbol: 'DGE.L', name: 'Diageo plc', sector: 'consumer-staples', exchange: 'LSE' },
  { symbol: 'PRU.L', name: 'Prudential plc', sector: 'financials', exchange: 'LSE' },
  { symbol: 'III.L', name: '3i Group Ord', sector: 'financials', exchange: 'LSE' },
  { symbol: 'BP.L', name: 'BP p.l.c.', sector: 'energy', exchange: 'LSE' },
  { symbol: 'NG.L', name: 'National Grid plc', sector: 'utilities', exchange: 'LSE' },
  { symbol: 'BA.L', name: 'BAE Systems plc', sector: 'industrials', exchange: 'LSE' },
  { symbol: 'RR.L', name: 'Rolls-Royce Holdings plc', sector: 'industrials', exchange: 'LSE' },

  // ── Deutsche Börse Xetra ─────────────────────────────────────────────────
  { symbol: 'SIE.DE', name: 'Siemens Aktiengesellschaft', sector: 'industrials', exchange: 'XETR' },
  { symbol: 'ALV.DE', name: 'Allianz SE', sector: 'financials', exchange: 'XETR' },
  { symbol: 'DTE.DE', name: 'Deutsche Telekom AG', sector: 'communication', exchange: 'XETR' },
  { symbol: 'MBG.DE', name: 'Mercedes-Benz Group AG', sector: 'consumer-discretionary', exchange: 'XETR' },
  { symbol: 'BMW.DE', name: 'Bayerische Motoren Werke Aktiengesellschaft', sector: 'consumer-discretionary', exchange: 'XETR' },
  { symbol: 'VOW3.DE', name: 'Volkswagen AG', sector: 'consumer-discretionary', exchange: 'XETR' },
  { symbol: 'BAS.DE', name: 'BASF SE', sector: 'materials', exchange: 'XETR' },
  { symbol: 'BAYN.DE', name: 'Bayer Aktiengesellschaft', sector: 'healthcare', exchange: 'XETR' },
  { symbol: 'MUV2.DE', name: 'Münchener Rückversicherungs-Gesellschaft Aktiengesellschaft in München', sector: 'financials', exchange: 'XETR' },
  { symbol: 'DBK.DE', name: 'Deutsche Bank Aktiengesellschaft', sector: 'financials', exchange: 'XETR' },
  { symbol: 'IFX.DE', name: 'Infineon Technologies AG', sector: 'technology', exchange: 'XETR' },
  { symbol: 'ADS.DE', name: 'adidas AG', sector: 'consumer-discretionary', exchange: 'XETR' },
  { symbol: 'RWE.DE', name: 'RWE Aktiengesellschaft', sector: 'utilities', exchange: 'XETR' },
  { symbol: 'HEN3.DE', name: 'Henkel AG & Co. KGaA', sector: 'consumer-staples', exchange: 'XETR' },
  { symbol: 'DHL.DE', name: 'Deutsche Post AG', sector: 'industrials', exchange: 'XETR' },
  { symbol: 'AIR.DE', name: 'Airbus SE', sector: 'industrials', exchange: 'XETR' },
  { symbol: 'SHL.DE', name: 'Siemens Healthineers AG', sector: 'healthcare', exchange: 'XETR' },
  { symbol: 'SAP.DE', name: 'SAP SE', sector: 'technology', exchange: 'XETR' },
  { symbol: 'EOAN.DE', name: 'E.ON SE', sector: 'utilities', exchange: 'XETR' },
  { symbol: 'P911.DE', name: 'Dr. Ing. h.c. F. Porsche AG', sector: 'consumer-discretionary', exchange: 'XETR' },
  { symbol: 'RHM.DE', name: 'Rheinmetall AG', sector: 'industrials', exchange: 'XETR' },

  // ── Euronext (Paris & Amsterdam) ─────────────────────────────────────────
  { symbol: 'MC.PA', name: 'LVMH Moët Hennessy - Louis Vuitton, Société Européenne', sector: 'consumer-discretionary', exchange: 'EURONEXT' },
  { symbol: 'OR.PA', name: "L'Oréal S.A.", sector: 'consumer-staples', exchange: 'EURONEXT' },
  { symbol: 'TTE.PA', name: 'TotalEnergies SE', sector: 'energy', exchange: 'EURONEXT' },
  { symbol: 'SAN.PA', name: 'Sanofi', sector: 'healthcare', exchange: 'EURONEXT' },
  { symbol: 'AI.PA', name: "L'Air Liquide S.A.", sector: 'materials', exchange: 'EURONEXT' },
  { symbol: 'SU.PA', name: 'Schneider Electric S.E.', sector: 'industrials', exchange: 'EURONEXT' },
  { symbol: 'BNP.PA', name: 'BNP Paribas SA', sector: 'financials', exchange: 'EURONEXT' },
  { symbol: 'CS.PA', name: 'AXA SA', sector: 'financials', exchange: 'EURONEXT' },
  { symbol: 'RMS.PA', name: 'Hermès International Société en commandite par actions', sector: 'consumer-discretionary', exchange: 'EURONEXT' },
  { symbol: 'EL.PA', name: 'EssilorLuxottica Société anonyme', sector: 'healthcare', exchange: 'EURONEXT' },
  { symbol: 'DG.PA', name: 'Vinci SA', sector: 'industrials', exchange: 'EURONEXT' },
  { symbol: 'KER.PA', name: 'Kering SA', sector: 'consumer-discretionary', exchange: 'EURONEXT' },
  { symbol: 'ORA.PA', name: 'Orange S.A.', sector: 'communication', exchange: 'EURONEXT' },
  { symbol: 'VIE.PA', name: 'Veolia Environnement SA', sector: 'utilities', exchange: 'EURONEXT' },
  { symbol: 'ACA.PA', name: 'Crédit Agricole S.A.', sector: 'financials', exchange: 'EURONEXT' },
  { symbol: 'SGO.PA', name: 'Compagnie de Saint-Gobain S.A.', sector: 'industrials', exchange: 'EURONEXT' },
  { symbol: 'CAP.PA', name: 'Capgemini SE', sector: 'technology', exchange: 'EURONEXT' },
  { symbol: 'ASML.AS', name: 'ASML Holding N.V.', sector: 'technology', exchange: 'EURONEXT' },
  { symbol: 'INGA.AS', name: 'ING Groep N.V.', sector: 'financials', exchange: 'EURONEXT' },
  { symbol: 'HEIA.AS', name: 'Heineken N.V.', sector: 'consumer-staples', exchange: 'EURONEXT' },
  { symbol: 'AD.AS', name: 'Koninklijke Ahold Delhaize N.V.', sector: 'consumer-staples', exchange: 'EURONEXT' },
  { symbol: 'PHIA.AS', name: 'Koninklijke Philips N.V.', sector: 'healthcare', exchange: 'EURONEXT' },
  { symbol: 'WKL.AS', name: 'Wolters Kluwer N.V.', sector: 'industrials', exchange: 'EURONEXT' },
  { symbol: 'PRX.AS', name: 'Prosus N.V.', sector: 'communication', exchange: 'EURONEXT' },
  { symbol: 'ABN.AS', name: 'ABN AMRO Bank N.V.', sector: 'financials', exchange: 'EURONEXT' },
  { symbol: 'AKZA.AS', name: 'Akzo Nobel N.V.', sector: 'materials', exchange: 'EURONEXT' },

  // ── Borsa Italiana ───────────────────────────────────────────────────────
  { symbol: 'ISP.MI', name: 'Intesa Sanpaolo S.p.A.', sector: 'financials', exchange: 'MIL' },
  { symbol: 'ENI.MI', name: 'Eni S.p.A.', sector: 'energy', exchange: 'MIL' },
  { symbol: 'ENEL.MI', name: 'Enel SpA', sector: 'utilities', exchange: 'MIL' },
  { symbol: 'UCG.MI', name: 'UniCredit S.p.A.', sector: 'financials', exchange: 'MIL' },
  { symbol: 'G.MI', name: 'Assicurazioni Generali S.p.A.', sector: 'financials', exchange: 'MIL' },
  { symbol: 'STLAM.MI', name: 'Stellantis N.V.', sector: 'consumer-discretionary', exchange: 'MIL' },
  { symbol: 'LDO.MI', name: 'Leonardo S.p.a.', sector: 'industrials', exchange: 'MIL' },

  // ── SIX Swiss Exchange ───────────────────────────────────────────────────
  { symbol: 'NESN.SW', name: 'Nestlé S.A.', sector: 'consumer-staples', exchange: 'SIX' },
  { symbol: 'NOVN.SW', name: 'Novartis AG', sector: 'healthcare', exchange: 'SIX' },
  { symbol: 'UBSG.SW', name: 'UBS Group AG', sector: 'financials', exchange: 'SIX' },
  { symbol: 'ZURN.SW', name: 'Zurich Insurance Group AG', sector: 'financials', exchange: 'SIX' },
  { symbol: 'ABBN.SW', name: 'ABB Ltd', sector: 'industrials', exchange: 'SIX' },
  { symbol: 'CFR.SW', name: 'Compagnie Financière Richemont SA', sector: 'consumer-discretionary', exchange: 'SIX' },
  { symbol: 'LONN.SW', name: 'Lonza Group AG', sector: 'healthcare', exchange: 'SIX' },
  { symbol: 'SIKA.SW', name: 'Sika AG', sector: 'materials', exchange: 'SIX' },
  { symbol: 'GIVN.SW', name: 'Givaudan SA', sector: 'materials', exchange: 'SIX' },
  { symbol: 'RO.SW', name: 'Roche Holding AG', sector: 'healthcare', exchange: 'SIX' },
  { symbol: 'SREN.SW', name: 'Swiss Re AG', sector: 'financials', exchange: 'SIX' },

  // ── Tokyo Stock Exchange ─────────────────────────────────────────────────
  { symbol: '7203.T', name: 'Toyota Motor Corporation', sector: 'consumer-discretionary', exchange: 'TSE' },
  { symbol: '6758.T', name: 'Sony Group Corporation', sector: 'consumer-discretionary', exchange: 'TSE' },
  { symbol: '9984.T', name: 'SoftBank Group Corp.', sector: 'communication', exchange: 'TSE' },
  { symbol: '8306.T', name: 'Mitsubishi UFJ Financial Group, Inc.', sector: 'financials', exchange: 'TSE' },
  { symbol: '6861.T', name: 'Keyence Corporation', sector: 'technology', exchange: 'TSE' },
  { symbol: '9432.T', name: 'NTT, Inc.', sector: 'communication', exchange: 'TSE' },
  { symbol: '7974.T', name: 'Nintendo Co., Ltd.', sector: 'communication', exchange: 'TSE' },
  { symbol: '6501.T', name: 'Hitachi, Ltd.', sector: 'technology', exchange: 'TSE' },
  { symbol: '8035.T', name: 'Tokyo Electron Limited', sector: 'technology', exchange: 'TSE' },
  { symbol: '4063.T', name: 'Shin-Etsu Chemical Co., Ltd.', sector: 'materials', exchange: 'TSE' },
  { symbol: '6098.T', name: 'Recruit Holdings Co., Ltd.', sector: 'industrials', exchange: 'TSE' },
  { symbol: '7267.T', name: 'Honda Motor Co., Ltd.', sector: 'consumer-discretionary', exchange: 'TSE' },
  { symbol: '6902.T', name: 'DENSO Corporation', sector: 'consumer-discretionary', exchange: 'TSE' },
  { symbol: '8058.T', name: 'Mitsubishi Corporation', sector: 'industrials', exchange: 'TSE' },
  { symbol: '9433.T', name: 'KDDI Corporation', sector: 'communication', exchange: 'TSE' },
  { symbol: '6752.T', name: 'Panasonic Holdings Corporation', sector: 'technology', exchange: 'TSE' },
  { symbol: '6503.T', name: 'Mitsubishi Electric Corporation', sector: 'industrials', exchange: 'TSE' },
  { symbol: '4502.T', name: 'Takeda Pharmaceutical Company Limited', sector: 'healthcare', exchange: 'TSE' },
  { symbol: '4503.T', name: 'Astellas Pharma Inc.', sector: 'healthcare', exchange: 'TSE' },
  { symbol: '4519.T', name: 'Chugai Pharmaceutical Co., Ltd.', sector: 'healthcare', exchange: 'TSE' },
  { symbol: '9983.T', name: 'Fast Retailing Co., Ltd.', sector: 'consumer-discretionary', exchange: 'TSE' },
  { symbol: '3382.T', name: 'Seven & i Holdings Co., Ltd.', sector: 'consumer-staples', exchange: 'TSE' },
  { symbol: '8766.T', name: 'Tokio Marine Holdings, Inc.', sector: 'financials', exchange: 'TSE' },
  { symbol: '8316.T', name: 'Sumitomo Mitsui Financial Group, Inc.', sector: 'financials', exchange: 'TSE' },
  { symbol: '6301.T', name: 'Komatsu Ltd.', sector: 'industrials', exchange: 'TSE' },
  { symbol: '7741.T', name: 'HOYA Corporation', sector: 'healthcare', exchange: 'TSE' },
  { symbol: '6954.T', name: 'Fanuc Corporation', sector: 'industrials', exchange: 'TSE' },
  { symbol: '4661.T', name: 'Oriental Land Co., Ltd.', sector: 'consumer-discretionary', exchange: 'TSE' },

  // ── Hong Kong Stock Exchange ─────────────────────────────────────────────
  { symbol: '0700.HK', name: 'Tencent Holdings Limited', sector: 'communication', exchange: 'HKEX' },
  { symbol: '0941.HK', name: 'China Mobile Limited', sector: 'communication', exchange: 'HKEX' },
  { symbol: '1299.HK', name: 'AIA Group Limited', sector: 'financials', exchange: 'HKEX' },
  { symbol: '0005.HK', name: 'HSBC Holdings plc', sector: 'financials', exchange: 'HKEX' },
  { symbol: '3690.HK', name: 'Meituan', sector: 'consumer-discretionary', exchange: 'HKEX' },
  { symbol: '9988.HK', name: 'Alibaba Group Holding Limited', sector: 'consumer-discretionary', exchange: 'HKEX' },
  { symbol: '0388.HK', name: 'Hong Kong Exchanges and Clearing Limited', sector: 'financials', exchange: 'HKEX' },
  { symbol: '1810.HK', name: 'Xiaomi Corporation', sector: 'technology', exchange: 'HKEX' },
  { symbol: '2318.HK', name: 'Ping An Insurance (Group) Company of China, Ltd.', sector: 'financials', exchange: 'HKEX' },
  { symbol: '0883.HK', name: 'CNOOC Limited', sector: 'energy', exchange: 'HKEX' },
  { symbol: '0939.HK', name: 'China Construction Bank Corporation', sector: 'financials', exchange: 'HKEX' },
  { symbol: '1398.HK', name: 'Industrial and Commercial Bank of China Limited', sector: 'financials', exchange: 'HKEX' },
  { symbol: '9618.HK', name: 'JD.com, Inc.', sector: 'consumer-discretionary', exchange: 'HKEX' },
  { symbol: '9999.HK', name: 'NetEase, Inc.', sector: 'communication', exchange: 'HKEX' },
  { symbol: '1024.HK', name: 'Kuaishou Technology', sector: 'communication', exchange: 'HKEX' },
  { symbol: '2269.HK', name: 'WuXi Biologics (Cayman) Inc.', sector: 'healthcare', exchange: 'HKEX' },
  { symbol: '2020.HK', name: 'ANTA Sports Products Limited', sector: 'consumer-discretionary', exchange: 'HKEX' },
  { symbol: '1211.HK', name: 'BYD Company Limited', sector: 'consumer-discretionary', exchange: 'HKEX' },
  { symbol: '0016.HK', name: 'Sun Hung Kai Properties Limited', sector: 'real-estate', exchange: 'HKEX' },
  { symbol: '0027.HK', name: 'Galaxy Entertainment Group Limited', sector: 'consumer-discretionary', exchange: 'HKEX' },

  // ── Australian Securities Exchange ───────────────────────────────────────
  { symbol: 'BHP.AX', name: 'BHP Group Limited', sector: 'materials', exchange: 'ASX' },
  { symbol: 'CBA.AX', name: 'Commonwealth Bank of Australia', sector: 'financials', exchange: 'ASX' },
  { symbol: 'CSL.AX', name: 'CSL Limited', sector: 'healthcare', exchange: 'ASX' },
  { symbol: 'NAB.AX', name: 'National Australia Bank Limited', sector: 'financials', exchange: 'ASX' },
  { symbol: 'WBC.AX', name: 'Westpac Banking Corporation', sector: 'financials', exchange: 'ASX' },
  { symbol: 'ANZ.AX', name: 'ANZ Group Holdings Limited', sector: 'financials', exchange: 'ASX' },
  { symbol: 'WES.AX', name: 'Wesfarmers Limited', sector: 'consumer-discretionary', exchange: 'ASX' },
  { symbol: 'MQG.AX', name: 'Macquarie Group Limited', sector: 'financials', exchange: 'ASX' },
  { symbol: 'WOW.AX', name: 'Woolworths Group Limited', sector: 'consumer-staples', exchange: 'ASX' },
  { symbol: 'TLS.AX', name: 'Telstra Group Limited', sector: 'communication', exchange: 'ASX' },
  { symbol: 'FMG.AX', name: 'Fortescue Ltd', sector: 'materials', exchange: 'ASX' },
  { symbol: 'RIO.AX', name: 'Rio Tinto Group', sector: 'materials', exchange: 'ASX' },
  { symbol: 'TCL.AX', name: 'Transurban Group', sector: 'industrials', exchange: 'ASX' },
  { symbol: 'COL.AX', name: 'Coles Group Limited', sector: 'consumer-staples', exchange: 'ASX' },
  { symbol: 'ALL.AX', name: 'Aristocrat Leisure Limited', sector: 'consumer-discretionary', exchange: 'ASX' },
  { symbol: 'REA.AX', name: 'REA Group Limited', sector: 'communication', exchange: 'ASX' },
  { symbol: 'WDS.AX', name: 'Woodside Energy Group Ltd', sector: 'energy', exchange: 'ASX' },
  { symbol: 'GMG.AX', name: 'Goodman Group', sector: 'real-estate', exchange: 'ASX' },
  { symbol: 'STO.AX', name: 'Santos Limited', sector: 'energy', exchange: 'ASX' },

  // ── Toronto Stock Exchange ───────────────────────────────────────────────
  { symbol: 'RY.TO', name: 'Royal Bank of Canada', sector: 'financials', exchange: 'TSX' },
  { symbol: 'TD.TO', name: 'The Toronto-Dominion Bank', sector: 'financials', exchange: 'TSX' },
  { symbol: 'ENB.TO', name: 'Enbridge Inc.', sector: 'energy', exchange: 'TSX' },
  { symbol: 'CNR.TO', name: 'Canadian National Railway Company', sector: 'industrials', exchange: 'TSX' },
  { symbol: 'BN.TO', name: 'Brookfield Corporation', sector: 'financials', exchange: 'TSX' },
  { symbol: 'BMO.TO', name: 'Bank of Montreal', sector: 'financials', exchange: 'TSX' },
  { symbol: 'CNQ.TO', name: 'Canadian Natural Resources Limited', sector: 'energy', exchange: 'TSX' },
  { symbol: 'SU.TO', name: 'Suncor Energy Inc.', sector: 'energy', exchange: 'TSX' },
  { symbol: 'TRP.TO', name: 'TC Energy Corporation', sector: 'energy', exchange: 'TSX' },
  { symbol: 'BCE.TO', name: 'BCE Inc.', sector: 'communication', exchange: 'TSX' },
  { symbol: 'CP.TO', name: 'Canadian Pacific Kansas City Limited', sector: 'industrials', exchange: 'TSX' },
  { symbol: 'ATD.TO', name: 'Alimentation Couche-Tard Inc.', sector: 'consumer-staples', exchange: 'TSX' },
  { symbol: 'BNS.TO', name: 'The Bank of Nova Scotia', sector: 'financials', exchange: 'TSX' },
  { symbol: 'CM.TO', name: 'Canadian Imperial Bank of Commerce', sector: 'financials', exchange: 'TSX' },
  { symbol: 'MFC.TO', name: 'Manulife Financial Corporation', sector: 'financials', exchange: 'TSX' },
  { symbol: 'FTS.TO', name: 'Fortis Inc.', sector: 'utilities', exchange: 'TSX' },
  { symbol: 'WCN.TO', name: 'Waste Connections, Inc.', sector: 'industrials', exchange: 'TSX' },
  { symbol: 'SLF.TO', name: 'Sun Life Financial Inc.', sector: 'financials', exchange: 'TSX' },

  // ── National Stock Exchange of India ─────────────────────────────────────
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries Limited', sector: 'energy', exchange: 'NSE' },
  { symbol: 'TCS.NS', name: 'Tata Consultancy Services Limited', sector: 'technology', exchange: 'NSE' },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank Limited', sector: 'financials', exchange: 'NSE' },
  { symbol: 'INFY.NS', name: 'Infosys Limited', sector: 'technology', exchange: 'NSE' },
  { symbol: 'ICICIBANK.NS', name: 'ICICI Bank Limited', sector: 'financials', exchange: 'NSE' },
  { symbol: 'SBIN.NS', name: 'State Bank of India', sector: 'financials', exchange: 'NSE' },
  { symbol: 'BHARTIARTL.NS', name: 'Bharti Airtel Limited', sector: 'communication', exchange: 'NSE' },
  { symbol: 'ITC.NS', name: 'ITC Limited', sector: 'consumer-staples', exchange: 'NSE' },
  { symbol: 'LT.NS', name: 'Larsen & Toubro Limited', sector: 'industrials', exchange: 'NSE' },
  { symbol: 'HINDUNILVR.NS', name: 'Hindustan Unilever Limited', sector: 'consumer-staples', exchange: 'NSE' },
  { symbol: 'MARUTI.NS', name: 'Maruti Suzuki India Limited', sector: 'consumer-discretionary', exchange: 'NSE' },
  { symbol: 'SUNPHARMA.NS', name: 'Sun Pharmaceutical Industries Limited', sector: 'healthcare', exchange: 'NSE' },
  { symbol: 'BAJFINANCE.NS', name: 'Bajaj Finance Limited', sector: 'financials', exchange: 'NSE' },
  { symbol: 'HINDALCO.NS', name: 'Hindalco Industries Limited', sector: 'materials', exchange: 'NSE' },
  { symbol: 'AXISBANK.NS', name: 'Axis Bank Limited', sector: 'financials', exchange: 'NSE' },
  { symbol: 'KOTAKBANK.NS', name: 'Kotak Mahindra Bank Limited', sector: 'financials', exchange: 'NSE' },
  { symbol: 'NTPC.NS', name: 'NTPC Limited', sector: 'utilities', exchange: 'NSE' },

  // ── Taiwan Stock Exchange ────────────────────────────────────────────────
  { symbol: '2330.TW', name: 'Taiwan Semiconductor Manufacturing Company Limited', sector: 'technology', exchange: 'TWSE' },
  { symbol: '2317.TW', name: 'Hon Hai Precision Industry Co., Ltd.', sector: 'technology', exchange: 'TWSE' },
  { symbol: '2454.TW', name: 'MediaTek Inc.', sector: 'technology', exchange: 'TWSE' },
  { symbol: '2303.TW', name: 'United Microelectronics Corporation', sector: 'technology', exchange: 'TWSE' },
  { symbol: '2308.TW', name: 'Delta Electronics, Inc.', sector: 'technology', exchange: 'TWSE' },
  { symbol: '2881.TW', name: 'Fubon Financial Holding Co., Ltd.', sector: 'financials', exchange: 'TWSE' },
  { symbol: '2882.TW', name: 'Cathay Financial Holding Co., Ltd.', sector: 'financials', exchange: 'TWSE' },
  { symbol: '3008.TW', name: 'Largan Precision Co., Ltd.', sector: 'technology', exchange: 'TWSE' },
  { symbol: '2412.TW', name: 'Chunghwa Telecom Co., Ltd.', sector: 'communication', exchange: 'TWSE' },
  { symbol: '1301.TW', name: 'Formosa Plastics Corporation', sector: 'materials', exchange: 'TWSE' },
  { symbol: '2002.TW', name: 'China Steel Corporation', sector: 'materials', exchange: 'TWSE' },
  { symbol: '2891.TW', name: 'CTBC Financial Holding Co., Ltd.', sector: 'financials', exchange: 'TWSE' },

  // ── Korea Exchange ───────────────────────────────────────────────────────
  { symbol: '005930.KS', name: 'Samsung Electronics Co., Ltd.', sector: 'technology', exchange: 'KRX' },
  { symbol: '000660.KS', name: 'SK hynix Inc.', sector: 'technology', exchange: 'KRX' },
  { symbol: '005380.KS', name: 'Hyundai Motor Company', sector: 'consumer-discretionary', exchange: 'KRX' },
  { symbol: '035420.KS', name: 'NAVER Corporation', sector: 'communication', exchange: 'KRX' },
  { symbol: '035720.KS', name: 'Kakao Corp.', sector: 'communication', exchange: 'KRX' },
  { symbol: '005490.KS', name: 'POSCO Holdings Inc.', sector: 'materials', exchange: 'KRX' },
  { symbol: '012330.KS', name: 'Hyundai Mobis Co.,Ltd', sector: 'consumer-discretionary', exchange: 'KRX' },
  { symbol: '066570.KS', name: 'LG Electronics Inc.', sector: 'technology', exchange: 'KRX' },
  { symbol: '051910.KS', name: 'LG Chem, Ltd.', sector: 'materials', exchange: 'KRX' },
  { symbol: '006400.KS', name: 'Samsung SDI Co., Ltd.', sector: 'industrials', exchange: 'KRX' },
  { symbol: '000270.KS', name: 'Kia Corporation', sector: 'consumer-discretionary', exchange: 'KRX' },
  { symbol: '105560.KS', name: 'KB Financial Group Inc.', sector: 'financials', exchange: 'KRX' },
  { symbol: '055550.KS', name: 'Shinhan Financial Group Co., Ltd.', sector: 'financials', exchange: 'KRX' },
  { symbol: '207940.KS', name: 'Samsung Biologics Co.,Ltd.', sector: 'healthcare', exchange: 'KRX' },
  { symbol: '068270.KS', name: 'Celltrion, Inc.', sector: 'healthcare', exchange: 'KRX' },

];

const bySymbol = new Map(SYMBOL_DIRECTORY.map((entry) => [entry.symbol, entry]));

/** Ticker-only view of the directory, sorted — what `generateStaticParams`
 *  and the sitemap iterate. */
export const SYMBOL_UNIVERSE: readonly string[] = SYMBOL_DIRECTORY.map((e) => e.symbol).sort(
  (a, b) => a.localeCompare(b),
);

/** Whether a symbol should be indexed and appear in the sitemap. */
export function isCuratedSymbol(symbol: string): boolean {
  return bySymbol.has(symbol.toUpperCase());
}

/** The curated entry for a symbol, or `undefined` for anything off-list.
 *  Callers must handle `undefined` — an uncurated symbol still renders a full
 *  page, it just has no editorial name or sector to show. */
export function directoryEntry(symbol: string): DirectoryEntry | undefined {
  return bySymbol.get(symbol.toUpperCase());
}

/** The directory grouped by sector — largest group first, names sorted
 *  alphabetically within each group.
 *
 *  Descending by size rather than by `SECTORS` order so the page opens on the
 *  section most visitors came for, and so the sector map's tiles (whose
 *  widths scale with these counts) run big-to-small and wrap into rows of
 *  roughly even weight instead of stranding one huge tile next to a row of
 *  slivers. */
export function directoryBySector(): Array<{ sector: Sector; entries: DirectoryEntry[] }> {
  return SECTORS.map((sector) => ({
    sector,
    entries: SYMBOL_DIRECTORY.filter((e) => e.sector === sector.id).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  }))
    .filter((group) => group.entries.length > 0)
    .sort((a, b) => b.entries.length - a.entries.length);
}

/** The same directory grouped by listing venue, in `EXCHANGES` order (which
 *  runs North America → Europe → Asia-Pacific), names sorted within each. */
export function directoryByExchange(): Array<{ exchange: Exchange; entries: DirectoryEntry[] }> {
  return EXCHANGES.map((exchange) => ({
    exchange,
    entries: SYMBOL_DIRECTORY.filter((e) => e.exchange === exchange.code).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  })).filter((group) => group.entries.length > 0);
}

/** How many companies sit on each exchange, keyed by code. */
export function exchangeBreakdown(): Record<ExchangeCode, number> {
  const counts = Object.fromEntries(EXCHANGES.map((e) => [e.code, 0])) as Record<
    ExchangeCode,
    number
  >;
  for (const entry of SYMBOL_DIRECTORY) counts[entry.exchange] += 1;
  return counts;
}

/** Company counts per region, for the `/stocks` hero. */
export function regionBreakdown(): Array<{ region: RegionId; companies: number; venues: number }> {
  const byCode = exchangeBreakdown();

  return REGIONS.map((region) => {
    const venues = EXCHANGES.filter((e) => e.region === region);
    return {
      region,
      venues: venues.length,
      companies: venues.reduce((n, e) => n + byCode[e.code], 0),
    };
  });
}

const exchangeByCode = new Map(EXCHANGES.map((e) => [e.code, e]));

/** Display metadata for an exchange code, or `undefined` if it isn't one the
 *  directory covers — `exchangeCodeFor` can return codes from the far larger
 *  suffix table in `symbol-format.ts` that no curated symbol uses. */
export function exchangeMeta(code: string): Exchange | undefined {
  return exchangeByCode.get(code as ExchangeCode);
}
