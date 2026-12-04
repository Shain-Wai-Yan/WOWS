import type { CommodityFlow } from "./types.ts";
import { getRedis } from "./storage/redis.ts";

export const COMMODITY_FLOWS_REGISTRY: CommodityFlow[] = [
  {
    id: "brent_crude",
    name: "Brent Crude Oil",
    category: "Energy",
    symbol: "BZ=F",
    priceIndicator: "$74.29",
    unit: "/ barrel",
    priceNumeric: 74.29,
    change24h: -0.85,
    netExporters: [
      { country: "Saudi Arabia", flag: "🇸🇦", share: "16.5%" },
      { country: "Russia", flag: "🇷🇺", share: "11.2%" },
      { country: "Iraq", flag: "🇮🇶", share: "8.4%" },
      { country: "UAE", flag: "🇦🇪", share: "7.1%" },
      { country: "United States", flag: "🇺🇸", share: "6.3%" },
    ],
    netImporters: [
      { country: "China", flag: "🇨🇳", share: "23.8%" },
      { country: "Eurozone", flag: "🇪🇺", share: "19.4%" },
      { country: "India", flag: "🇮🇳", share: "11.9%" },
      { country: "Japan", flag: "🇯🇵", share: "7.8%" },
      { country: "South Korea", flag: "🇰🇷", share: "6.2%" },
    ],
    strategicChokepoint: "Strait of Hormuz (21M bbl/day — ~21% of global petroleum)",
    macroImpact:
      "Headline inflation driver worldwide. A sustained $10/bbl surge adds ~0.3% to global headline CPI and acts as a net tax on consumers in heavy importing economies (EU, India, Japan) while strengthening petro-currencies (CAD, NOK, BRL).",
    source: "World Bank Commodity Pink Sheet (POILBREUSDM) & UN Comtrade",
    sourceUrl: "https://www.worldbank.org/en/research/commodity-markets",
  },
  {
    id: "wti_crude",
    name: "WTI Crude Oil (Light Sweet)",
    category: "Energy",
    symbol: "CL=F",
    priceIndicator: "$70.42",
    unit: "/ barrel",
    priceNumeric: 70.42,
    change24h: -0.92,
    netExporters: [
      { country: "United States", flag: "🇺🇸", share: "Permian / US Gulf Coast" },
      { country: "Canada", flag: "🇨🇦", share: "Western Canadian Select pipelines" },
    ],
    netImporters: [
      { country: "Eurozone", flag: "🇪🇺", share: "Rotterdam refinery hub" },
      { country: "Japan & South Korea", flag: "🇯🇵", share: "Pacific seaborne tankers" },
      { country: "India", flag: "🇮🇳", share: "Diversified refiners" },
    ],
    strategicChokepoint: "US Gulf Coast Port Infrastructure & Cushing Hub storage",
    macroImpact:
      "Core benchmark for US shale drilling economics, domestic gasoline crack spreads, and Permian basin capex commitments.",
    source: "FRED (DCOILWTICO) & U.S. EIA",
    sourceUrl: "https://fred.stlouisfed.org/series/DCOILWTICO",
  },
  {
    id: "natural_gas",
    name: "Natural Gas (Henry Hub / TTF)",
    category: "Energy",
    symbol: "NG=F",
    priceIndicator: "$2.88",
    unit: "/ MMBtu",
    priceNumeric: 2.88,
    change24h: 1.45,
    netExporters: [
      { country: "United States", flag: "🇺🇸", share: "21.4% (LNG)" },
      { country: "Qatar", flag: "🇶🇦", share: "19.8% (LNG)" },
      { country: "Australia", flag: "🇦🇺", share: "18.2% (LNG)" },
      { country: "Norway", flag: "🇳🇴", share: "14.1% (Pipeline)" },
    ],
    netImporters: [
      { country: "Eurozone", flag: "🇪🇺", share: "32.0% (Post-pipeline transition)" },
      { country: "China", flag: "🇨🇳", share: "22.5%" },
      { country: "Japan", flag: "🇯🇵", share: "18.1%" },
      { country: "South Korea", flag: "🇰🇷", share: "11.0%" },
    ],
    strategicChokepoint: "Suez Canal / Bab el-Mandeb & European LNG regasification terminals",
    macroImpact:
      "Critical baseline for European electricity generation and chemical fertilizer synthesis. Spikes directly inflate industrial power costs and depress European manufacturing competitiveness.",
    source: "World Bank Pink Sheet (PNGASUSDM) & EIA",
    sourceUrl: "https://www.eia.gov/naturalgas/",
  },
  {
    id: "copper",
    name: "Copper ('Dr. Copper')",
    category: "Industrial Metals",
    symbol: "HG=F",
    priceIndicator: "$4.38",
    unit: "/ lb (~$9,650/t)",
    priceNumeric: 4.38,
    change24h: 0.62,
    netExporters: [
      { country: "Chile", flag: "🇨🇱", share: "27.4% (Codelco / Escondida)" },
      { country: "Peru", flag: "🇵🇪", share: "11.8%" },
      { country: "DR Congo", flag: "🇨🇩", share: "10.5% (Kamoa-Kakula)" },
      { country: "Australia", flag: "🇦🇺", share: "6.9%" },
    ],
    netImporters: [
      { country: "China", flag: "🇨🇳", share: "54.2% (Refining & Grid demand)" },
      { country: "Eurozone", flag: "🇪🇺", share: "14.8%" },
      { country: "United States", flag: "🇺🇸", share: "8.6%" },
      { country: "Japan", flag: "🇯🇵", share: "6.1%" },
    ],
    strategicChokepoint: "Pacific maritime routes from South America to Shanghai",
    macroImpact:
      "The premier barometer of global industrial growth and renewable electrification (grid upgrades, wind/solar, EVs). Highly sensitive to Chinese construction and fiscal infrastructure spending.",
    source: "World Bank Pink Sheet (PCOPPUSDM) & London Metal Exchange (LME)",
    sourceUrl: "https://www.lme.com/Metals/Non-ferrous/LME-Copper",
  },
  {
    id: "iron_ore",
    name: "Iron Ore (62% Fe CFR China)",
    category: "Industrial Metals",
    priceIndicator: "$104.50",
    unit: "/ dry metric ton",
    priceNumeric: 104.5,
    change24h: 1.15,
    netExporters: [
      { country: "Australia", flag: "🇦🇺", share: "53.2% (Pilbara / Rio, BHP, FMG)" },
      { country: "Brazil", flag: "🇧🇷", share: "22.8% (Vale S.A.)" },
      { country: "South Africa", flag: "🇿🇦", share: "4.1%" },
    ],
    netImporters: [
      { country: "China", flag: "🇨🇳", share: "71.4% (Steel blast furnaces)" },
      { country: "Japan", flag: "🇯🇵", share: "8.2%" },
      { country: "South Korea", flag: "🇰🇷", share: "6.5%" },
      { country: "Eurozone", flag: "🇪🇺", share: "5.8%" },
    ],
    strategicChokepoint: "Strait of Malacca & Port Hedland maritime export channels",
    macroImpact:
      "Direct bellwether of Chinese real estate and heavy infrastructure investment. Iron ore prices dictate the fiscal surplus of Western Australia and the terms of trade for the Australian Dollar (AUD).",
    source: "World Bank Commodity Pink Sheet (PIORECRUSDM) & SGX",
    sourceUrl: "https://www.worldbank.org/en/research/commodity-markets",
  },
  {
    id: "gold",
    name: "Gold (Spot / Reserves)",
    category: "Precious Metals",
    symbol: "GC=F",
    priceIndicator: "$2,736.80",
    unit: "/ troy oz",
    priceNumeric: 2736.8,
    change24h: 0.38,
    netExporters: [
      { country: "Switzerland", flag: "🇨🇭", share: "Refining & Vault Hub" },
      { country: "Australia", flag: "🇦🇺", share: "10.4% (Mining)" },
      { country: "Canada", flag: "🇨🇦", share: "6.8%" },
      { country: "South Africa", flag: "🇿🇦", share: "5.2%" },
    ],
    netImporters: [
      { country: "Central Banks (Global)", flag: "🏛️", share: "Record Reserve Diversification" },
      { country: "China (PBoC & Retail)", flag: "🇨🇳", share: "24.1%" },
      { country: "India (Jewelry & Retail)", flag: "🇮🇳", share: "21.5%" },
    ],
    strategicChokepoint: "London Bullion Market (LBMA) & Swiss bullion refineries",
    macroImpact:
      "Ultimate non-sovereign monetary asset and dedollarization gauge. Inversely correlated with US 10Y Real Yields; surges when sovereign fiscal deficits expand or geopolitical fragmentation accelerates.",
    source: "World Gold Council & World Bank Pink Sheet (PGOLDUSDM)",
    sourceUrl: "https://www.gold.org/goldhub/data/gold-reserves-by-country",
  },
  {
    id: "silver",
    name: "Silver (Industrial & Monetary)",
    category: "Precious Metals",
    symbol: "SI=F",
    priceIndicator: "$33.85",
    unit: "/ troy oz",
    priceNumeric: 33.85,
    change24h: 0.74,
    netExporters: [
      { country: "Mexico", flag: "🇲🇽", share: "23.5% (Primary mines)" },
      { country: "China", flag: "🇨🇳", share: "14.2% (Byproduct smelting)" },
      { country: "Peru", flag: "🇵🇪", share: "13.1%" },
      { country: "Chile", flag: "🇨🇱", share: "6.4%" },
    ],
    netImporters: [
      { country: "United States", flag: "🇺🇸", share: "Industrial / Photovoltaic" },
      { country: "China", flag: "🇨🇳", share: "Solar panel manufacturing" },
      { country: "India", flag: "🇮🇳", share: "Investment bars & jewelry" },
      { country: "Japan", flag: "🇯🇵", share: "Electronics paste" },
    ],
    strategicChokepoint: "Solar PV supply chain manufacturing clustering in East Asia",
    macroImpact:
      "Dual identity: 55% driven by industrial demand (solar cells, electronics, EV circuitry) and 45% driven by monetary precious metal investment.",
    source: "The Silver Institute & World Bank (PSILVERUSDM)",
    sourceUrl: "https://www.silverinstitute.org/",
  },
  {
    id: "wheat",
    name: "Wheat (Global Breadbasket)",
    category: "Agriculture",
    symbol: "ZW=F",
    priceIndicator: "$5.78",
    unit: "/ bushel",
    priceNumeric: 5.78,
    change24h: -0.42,
    netExporters: [
      { country: "Russia", flag: "🇷🇺", share: "24.1% (Black Sea ports)" },
      { country: "Eurozone", flag: "🇪🇺", share: "16.8%" },
      { country: "Canada", flag: "🇨🇦", share: "11.2%" },
      { country: "United States", flag: "🇺🇸", share: "9.8%" },
      { country: "Australia", flag: "🇦🇺", share: "9.2%" },
      { country: "Ukraine", flag: "🇺🇦", share: "6.5%" },
    ],
    netImporters: [
      { country: "Egypt", flag: "🇪🇬", share: "World's #1 buyer (GASC bread subsidies)" },
      { country: "Indonesia", flag: "🇮🇩", share: "Noodle & feed consumption" },
      { country: "Turkey", flag: "🇹🇷", share: "Flour milling re-export hub" },
      { country: "Algeria", flag: "🇩🇿", share: "State food procurement" },
      { country: "Middle East / North Africa", flag: "🌍", share: "Essential calorie dependence" },
    ],
    strategicChokepoint: "Bosporus & Dardanelles Straits (Black Sea maritime egress)",
    macroImpact:
      "Critical food security and social stability indicator across developing nations. Price shocks trigger immediate EM headline CPI spikes and can cause political instability in MENA region countries with subsidized staple programs.",
    source: "UN Food and Agriculture Organization (FAO) & USDA FAS",
    sourceUrl: "https://www.fao.org/worldfoodsituation/foodpricesindex/en/",
  },
  {
    id: "soybeans",
    name: "Soybeans (Protein & Feed)",
    category: "Agriculture",
    symbol: "ZS=F",
    priceIndicator: "$10.24",
    unit: "/ bushel",
    priceNumeric: 10.24,
    change24h: 0.28,
    netExporters: [
      { country: "Brazil", flag: "🇧🇷", share: "58.2% (Mato Grosso / Santos Port)" },
      { country: "United States", flag: "🇺🇸", share: "33.5% (Mississippi River barging)" },
      { country: "Paraguay", flag: "🇵🇾", share: "3.4%" },
    ],
    netImporters: [
      { country: "China", flag: "🇨🇳", share: "62.1% (Pork herd feed & edible oil)" },
      { country: "Eurozone", flag: "🇪🇺", share: "12.4%" },
      { country: "Mexico", flag: "🇲🇽", share: "4.5%" },
    ],
    strategicChokepoint: "Mississippi River water levels & Brazilian Santos Port congestion",
    macroImpact:
      "Anchor of the agricultural US-China bilateral trade balance and the domestic Brazilian Real (BRL) terms of trade. Essential input for protein and livestock production worldwide.",
    source: "USDA Foreign Agricultural Service (FAS) & World Bank",
    sourceUrl: "https://www.fas.usda.gov/",
  },
  {
    id: "baltic_dry",
    name: "Baltic Dry Index (BDI)",
    category: "Maritime Shipping",
    symbol: "BDI",
    priceIndicator: "1,485",
    unit: "pts",
    priceNumeric: 1485,
    change24h: 1.85,
    netExporters: [
      { country: "Australia (Capesize Iron)", flag: "🇦🇺", share: "Western Australia" },
      { country: "Brazil (Tubarao Port)", flag: "🇧🇷", share: "Iron ore dry bulk" },
      { country: "US Gulf / PNW (Grains)", flag: "🇺🇸", share: "Panamax bulk carriers" },
    ],
    netImporters: [
      { country: "China (Coastal blast furnaces)", flag: "🇨🇳", share: "Major dry bulk sink" },
      { country: "Japan & South Korea", flag: "🇯🇵", share: "Coking coal / steel" },
      { country: "Eurozone", flag: "🇪🇺", share: "Raw materials / grains" },
    ],
    strategicChokepoint: "Strait of Malacca, Cape of Good Hope & Singapore bunkering hub",
    macroImpact:
      "Purest real-time demand pulse for raw material industrial transport (Capesize, Panamax, Supramax). Highly sensitive to Chinese steel factory activity, iron ore stocking, and grain export seasons.",
    source: "Baltic Exchange & OpenBB Shipping Data",
    sourceUrl: "https://www.balticexchange.com/",
  },
  {
    id: "container_freight",
    name: "World Container Index (WCI Composite)",
    category: "Maritime Shipping",
    symbol: "WCI",
    priceIndicator: "$3,215",
    unit: "/ 40ft container",
    priceNumeric: 3215,
    change24h: -2.40,
    netExporters: [
      { country: "China (Shanghai / Ningbo)", flag: "🇨🇳", share: "World's largest TEU origin" },
      { country: "Vietnam & ASEAN", flag: "🇻🇳", share: "Consumer electronics / apparel" },
      { country: "Eurozone (Hamburg / Antwerp)", flag: "🇪🇺", share: "High-spec industrial exports" },
    ],
    netImporters: [
      { country: "United States (LA / Long Beach)", flag: "🇺🇸", share: "Transpacific retail imports" },
      { country: "Eurozone (Rotterdam)", flag: "🇪🇺", share: "Asia-Europe consumer goods" },
      { country: "United Kingdom (Felixstowe)", flag: "🇬🇧", share: "Finished goods import" },
    ],
    strategicChokepoint: "Red Sea / Suez Canal & Panama Canal draft restrictions",
    macroImpact:
      "Global finished goods supply-chain inflation pressure. Container rate surges directly inflate core goods consumer prices with an 8 to 12 month lag and compress retail margins.",
    source: "Drewry World Container Index & OpenBB Shipping",
    sourceUrl: "https://www.drewry.co.uk/",
  },
];

/**
 * Returns baseline commodity flows.
 */
export function getCommodityFlows(): CommodityFlow[] {
  return COMMODITY_FLOWS_REGISTRY;
}

const COMMODITY_REDIS_KEY = "wows:macro:commodity_flows:v2";
const COMMODITY_TTL_SECONDS = 43_200; // 12h so hourly/weekend gaps stay warm

/**
 * Hydrates commodity flows with real-time price quotes.
 */
export function hydrateCommodityFlows(
  baseFlows: CommodityFlow[] = COMMODITY_FLOWS_REGISTRY,
  quotes?: Record<string, { price: number; changePercent?: number; change?: number }>
): CommodityFlow[] {
  if (!quotes || Object.keys(quotes).length === 0) {
    return baseFlows;
  }
  return baseFlows.map((flow) => {
    if (!flow.symbol || !quotes[flow.symbol]) return flow;
    const q = quotes[flow.symbol];
    const priceNum = Number(q.price.toFixed(2));
    const chg = Number((q.changePercent ?? q.change ?? 0).toFixed(2));
    let formattedPrice: string;
    if (priceNum >= 1000) {
      formattedPrice = `$${priceNum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    } else {
      formattedPrice = `$${priceNum.toFixed(2)}`;
    }
    return {
      ...flow,
      priceNumeric: priceNum,
      priceIndicator: formattedPrice,
      change24h: chg,
    };
  });
}

/**
 * Retrieves dynamically updated commodity flows with live market prices.
 * Guaranteed zero-upstream request execution during SSR:
 * Checks Redis hot tier; if cold/offline, returns baseline immediately.
 */
export async function getLiveCommodityFlows(): Promise<CommodityFlow[]> {
  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<CommodityFlow[]>(COMMODITY_REDIS_KEY);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    } catch (err) {
      console.warn("[Commodities] Redis read failed, using baseline:", err);
    }
  }

  return COMMODITY_FLOWS_REGISTRY;
}

/**
 * Asynchronous worker refresh function: pulls fresh quotes and updates hot cache.
 * Intended for the background cadence worker or API sync, NOT blocking SSR.
 */
export async function refreshCommodityFlows(): Promise<CommodityFlow[]> {
  const redis = getRedis();
  const symbols = ["BZ=F", "CL=F", "NG=F", "HG=F", "GC=F", "ZW=F", "ZS=F"];
  const quotes: Record<string, { price: number; changePercent: number }> = {};

  try {
    await Promise.allSettled(
      symbols.map(async (sym) => {
        try {
          const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=2d`;
          const res = await fetch(url, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSTerminal/1.0)" },
            signal: AbortSignal.timeout(3000),
            next: { revalidate: 60 },
          });
          if (!res.ok) return;
          const data = await res.json();
          const meta = data?.chart?.result?.[0]?.meta;
          if (!meta) return;
          const quote = data?.chart?.result?.[0]?.indicators?.quote?.[0] ?? {};
          const closes: number[] = (quote.close ?? []).filter((c: number | null) => c != null);
          const price = meta.regularMarketPrice ?? closes[closes.length - 1];
          const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? closes[closes.length - 2] ?? price;
          if (price != null) {
            const change = price - prevClose;
            const changePercent = prevClose ? (change / prevClose) * 100 : 0;
            quotes[sym] = { price, changePercent };
          }
        } catch {
          // fail open for individual ticker
        }
      })
    );
  } catch (err) {
    console.warn("[Commodities] Live quote refresh failed:", err);
  }

  const flows = hydrateCommodityFlows(COMMODITY_FLOWS_REGISTRY, quotes);

  if (redis && Object.keys(quotes).length > 0) {
    await redis.set(COMMODITY_REDIS_KEY, flows, { ex: COMMODITY_TTL_SECONDS }).catch(() => {});
  }

  return flows;
}

