import type { MacroTransmissionChain } from "./types.ts";

/**
 * Macro-to-Market Transmission Engine.
 *
 * Translates macroeconomic surprises and sovereign policy shifts into
 * clear causal transmission chains across sectors, asset classes, and individual tickers.
 *
 * Provides structured prompt contexts that seamlessly integrate with WOWS Schema AI
 * to analyze how global macro shifts impact an individual user's watchlist.
 */
export const TRANSMISSION_CHAINS: MacroTransmissionChain[] = [
  {
    id: "cpi_hot",
    title: "Hotter-Than-Expected US Inflation Print",
    triggerEvent: "Headline or Core US CPI prints 0.2%+ above consensus expectations",
    category: "inflation",
    transmissionNodes: [
      {
        step: 1,
        title: "Sticky Price Pressures",
        impact: "negative",
        description: "Services inflation or shelter costs stall progress toward the Fed's 2.0% target.",
      },
      {
        step: 2,
        title: "Fed Easing Expectations Repriced",
        impact: "negative",
        description: "Fed Funds futures dial back rate cut probabilities; terminal policy rate expectations shift upward.",
      },
      {
        step: 3,
        title: "Short & Long Yields Surge",
        impact: "negative",
        description: "US 2-Year and 10-Year Treasury yields spike higher; real rates tighten financial conditions.",
      },
      {
        step: 4,
        title: "US Dollar Index (DXY) Strengths",
        impact: "neutral",
        description: "Widening interest rate differentials draw global capital flows into USD assets.",
      },
      {
        step: 5,
        title: "High-Multiple Equity Valuation Compression",
        impact: "negative",
        description: "Higher discount rates compress equity price-to-earnings multiples, especially for long-duration tech.",
      },
    ],
    winners: [
      {
        symbol: "UUP",
        name: "Invesco DB US Dollar Bullish",
        sector: "Currencies",
        rationale: "Benefits directly from higher US short-term yields and widening rate differentials against EUR and JPY.",
      },
      {
        symbol: "XLF",
        name: "Financial Select Sector SPDR",
        sector: "Financials",
        rationale: "Commercial and regional lenders often capture wider net interest margins when short-end rates remain higher for longer.",
      },
      {
        symbol: "SHY",
        name: "iShares 1-3 Year Treasury Bond",
        sector: "Fixed Income",
        rationale: "Short-duration bonds cushion capital losses relative to intermediate and long Treasuries.",
      },
    ],
    losers: [
      {
        symbol: "QQQ",
        name: "Invesco QQQ Trust (Nasdaq 100)",
        sector: "Technology",
        rationale: "High terminal growth cash flows suffer the sharpest present-value discounting when 10Y real yields rise.",
      },
      {
        symbol: "TLT",
        name: "iShares 20+ Year Treasury Bond ETF",
        sector: "Long-Duration Bonds",
        rationale: "Suffers direct capital losses due to heightened duration risk as long-term yields reprice upwards.",
      },
      {
        symbol: "EEM",
        name: "iShares MSCI Emerging Markets ETF",
        sector: "Emerging Markets",
        rationale: "Stronger USD tightens offshore dollar credit conditions and exerts capital-outflow pressure on EM currencies.",
      },
    ],
    aiPromptContext: "US CPI inflation exceeded expectations. Evaluate how elevated Treasury yields and a strong US Dollar will impact the user's high-growth equity holdings and interest-sensitive assets.",
  },
  {
    id: "crude_oil_spike",
    title: "Crude Oil & Energy Supply Shock",
    triggerEvent: "Brent / WTI crude surges 5%+ due to geopolitical disruption or OPEC+ cuts",
    category: "energy",
    transmissionNodes: [
      {
        step: 1,
        title: "Upstream Energy Price Spike",
        impact: "positive",
        description: "Crude oil and refined petroleum spot prices surge, expanding gross margins for upstream producers.",
      },
      {
        step: 2,
        title: "Input & Logistics Cost Surge",
        impact: "negative",
        description: "Jet fuel, diesel, and petrochemical feedstock prices increase, squeezing transportation and manufacturing margins.",
      },
      {
        step: 3,
        title: "Inflation Expectations Rebound",
        impact: "negative",
        description: "Breakeven inflation rates tick up, reducing central bank leeway to cut policy interest rates.",
      },
      {
        step: 4,
        title: "Consumer Discretionary Spending Squeezed",
        impact: "negative",
        description: "Higher gasoline pump prices act as a direct tax on household disposable income.",
      },
    ],
    winners: [
      {
        symbol: "XOM",
        name: "Exxon Mobil Corp",
        sector: "Integrated Oil & Gas",
        rationale: "Direct beneficiary of higher crude realizations and upstream free cash flow generation.",
      },
      {
        symbol: "CVX",
        name: "Chevron Corporation",
        sector: "Integrated Oil & Gas",
        rationale: "Strong balance sheet and Permian production leverage provide immediate operational torque to crude spikes.",
      },
      {
        symbol: "XLE",
        name: "Energy Select Sector SPDR",
        sector: "Energy",
        rationale: "Broad energy equity basket outperforms during headline inflationary commodity spikes.",
      },
    ],
    losers: [
      {
        symbol: "JBLU",
        name: "JetBlue Airways",
        sector: "Airlines",
        rationale: "Jet fuel is typically an airline's single largest variable operating expense; rapid spikes compress operating margins.",
      },
      {
        symbol: "FDX",
        name: "FedEx Corporation",
        sector: "Air Freight & Logistics",
        rationale: "Higher diesel and aviation fuel prices increase unit shipping costs faster than fuel surcharges can reset.",
      },
      {
        symbol: "XLY",
        name: "Consumer Discretionary SPDR",
        sector: "Consumer Discretionary",
        rationale: "Consumers reallocate wallet share to essential fuel and energy bills, dampening elective retail spend.",
      },
    ],
    aiPromptContext: "Crude oil prices spiked significantly. Analyze which portfolio companies face margin compression from fuel inputs and which energy positions benefit from upstream cash flow.",
  },
  {
    id: "boj_carry_unwind",
    title: "Bank of Japan Rate Hike / JPY Carry Trade Unwind",
    triggerEvent: "Bank of Japan raises policy rate unexpectedly or signals aggressive hawkish trajectory",
    category: "fx",
    transmissionNodes: [
      {
        step: 1,
        title: "BoJ Tightens Policy Stance",
        impact: "neutral",
        description: "Japan policy rate rises; Japanese Government Bond (JGB) yields move upward across the curve.",
      },
      {
        step: 2,
        title: "Yield Spreads Compress Against USD/EUR",
        impact: "negative",
        description: "The historical 400+ bps yield spread between USD and JPY narrows, eroding carry trade return incentives.",
      },
      {
        step: 3,
        title: "Violent JPY Short Covering",
        impact: "negative",
        description: "Global macro funds and retail traders rush to buy back Japanese Yen to close leveraged short positions.",
      },
      {
        step: 4,
        title: "Forced Global Margin Deleveraging",
        impact: "negative",
        description: "Assets previously funded by cheap Yen borrowing (US tech, crypto, EM sovereign debt) face cross-market selling pressure.",
      },
    ],
    winners: [
      {
        symbol: "FXY",
        name: "Invesco CurrencyShares Japanese Yen",
        sector: "Currencies",
        rationale: "Direct upside from broad Yen appreciation as multi-decade short positions unwind.",
      },
      {
        symbol: "MUFG",
        name: "Mitsubishi UFJ Financial Group",
        sector: "Japanese Banking",
        rationale: "Domestic Japanese mega-banks benefit substantially from widening domestic net interest margins as rates exit zero.",
      },
    ],
    losers: [
      {
        symbol: "USDJPY",
        name: "US Dollar / Japanese Yen",
        sector: "Forex",
        rationale: "Sharp downward correction as Yen appreciation reverses prolonged USD carry trades.",
      },
      {
        symbol: "BTC",
        name: "Bitcoin / Crypto Assets",
        sector: "Digital Assets",
        rationale: "High-beta liquidity assets historically suffer temporary collateral haircuts during global carry unwind liquidity panics.",
      },
      {
        symbol: "7203",
        name: "Toyota Motor Corp",
        sector: "Automotive Exporters",
        rationale: "Japanese mega-cap exporters lose translation foreign-exchange tailwinds when the domestic currency strengthens.",
      },
    ],
    aiPromptContext: "The Bank of Japan raised interest rates, triggering a global Yen carry trade unwind. Examine how forced liquidity deleveraging could affect high-beta crypto and US equity allocations.",
  },
  {
    id: "china_stimulus",
    title: "China Fiscal & Monetary Expansion",
    triggerEvent: "PBOC cuts reserve requirement ratios (RRR) and Ministry of Finance issues sovereign stimulus debt",
    category: "liquidity",
    transmissionNodes: [
      {
        step: 1,
        title: "Domestic Credit Injections",
        impact: "positive",
        description: "Interbank liquidity expands; mortgage rates and lending requirements for developers and local governments ease.",
      },
      {
        step: 2,
        title: "Industrial & Commodity Demand Rebound",
        impact: "positive",
        description: "Anticipated demand for iron ore, copper, crude, and industrial metals drives global commodity spot prices higher.",
      },
      {
        step: 3,
        title: "Asian & European Export Beneficiaries",
        impact: "positive",
        description: "German machinery, Australian miners, and Asian supply-chain exporters see order book stabilization.",
      },
      {
        step: 4,
        title: "Emerging Market Risk Sentiment Improves",
        impact: "positive",
        description: "Global risk appetites rise as fears of an entrenched Chinese economic slowdown recede.",
      },
    ],
    winners: [
      {
        symbol: "BHP",
        name: "BHP Group Limited",
        sector: "Materials / Mining",
        rationale: "World's largest iron ore and copper miner with direct operational torque to Chinese infrastructure and steel output.",
      },
      {
        symbol: "KWEB",
        name: "KraneShares CSI China Internet ETF",
        sector: "China Tech",
        rationale: "Beaten-down Chinese tech valuations benefit from domestic consumer confidence recovery and liquidity inflows.",
      },
      {
        symbol: "FCX",
        name: "Freeport-McMoRan Inc",
        sector: "Metals & Mining",
        rationale: "Copper spot prices react immediately to Chinese grid, renewable, and construction stimulus programs.",
      },
    ],
    losers: [
      {
        symbol: "USDCNH",
        name: "US Dollar / Offshore Chinese Yuan",
        sector: "Forex",
        rationale: "Renminbi short trades get squeezed as capital returns to Chinese asset markets.",
      },
      {
        symbol: "TLT",
        name: "iShares 20+ Year Treasury Bond ETF",
        sector: "Fixed Income",
        rationale: "Global reflation sentiment diminishes safe-haven Treasury demand and raises global breakeven inflation.",
      },
    ],
    aiPromptContext: "China announced coordinated fiscal and monetary stimulus. Review the user's holdings in global mining, industrial machinery, and Asian equities to identify beneficiaries.",
  },
];

export function getTransmissionChains(): MacroTransmissionChain[] {
  return TRANSMISSION_CHAINS;
}

export function getTransmissionChain(id: string): MacroTransmissionChain | undefined {
  return TRANSMISSION_CHAINS.find((t) => t.id === id);
}
