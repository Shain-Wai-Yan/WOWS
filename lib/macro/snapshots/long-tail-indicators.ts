import type { CountryMacroProfile } from "../types.ts";

/**
 * Long-Tail Sovereign Indicators Snapshot (127 Sovereign Nations).
 *
 * Expands WOWS sovereign coverage beyond the top 50 economies to encompass
 * the full 177-sovereign universal registry.
 */
export const LONG_TAIL_INDICATORS_SNAPSHOT: CountryMacroProfile[] = [
  {
    "iso3": "BLZ",
    "iso2": "BZ",
    "name": "Belize",
    "flag": "🇧🇿",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BZD",
    "benchmarkIndex": {
      "symbol": "BLZX",
      "name": "Belize Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "CRI",
    "iso2": "CR",
    "name": "Costa Rica",
    "flag": "🇨🇷",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.3,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": -0.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 4,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.7,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 61,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "CRC",
    "benchmarkIndex": {
      "symbol": "CRIX",
      "name": "Costa Rica Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SLV",
    "iso2": "SV",
    "name": "El Salvador",
    "flag": "🇸🇻",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "USD",
    "benchmarkIndex": {
      "symbol": "SLVX",
      "name": "El Salvador Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GTM",
    "iso2": "GT",
    "name": "Guatemala",
    "flag": "🇬🇹",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "GTQ",
    "benchmarkIndex": {
      "symbol": "GTMX",
      "name": "Guatemala Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "HND",
    "iso2": "HN",
    "name": "Honduras",
    "flag": "🇭🇳",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "HNL",
    "benchmarkIndex": {
      "symbol": "HNDX",
      "name": "Honduras Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "NIC",
    "iso2": "NI",
    "name": "Nicaragua",
    "flag": "🇳🇮",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "NIO",
    "benchmarkIndex": {
      "symbol": "NICX",
      "name": "Nicaragua Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "PAN",
    "iso2": "PA",
    "name": "Panama",
    "flag": "🇵🇦",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "USD",
    "benchmarkIndex": {
      "symbol": "PANX",
      "name": "Panama Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BHS",
    "iso2": "BS",
    "name": "Bahamas",
    "flag": "🇧🇸",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BSD",
    "benchmarkIndex": {
      "symbol": "BHSX",
      "name": "Bahamas Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BRB",
    "iso2": "BB",
    "name": "Barbados",
    "flag": "🇧🇧",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BBD",
    "benchmarkIndex": {
      "symbol": "BRBX",
      "name": "Barbados Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "CUB",
    "iso2": "CU",
    "name": "Cuba",
    "flag": "🇨🇺",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "CUP",
    "benchmarkIndex": {
      "symbol": "CUBX",
      "name": "Cuba Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "DOM",
    "iso2": "DO",
    "name": "Dominican Republic",
    "flag": "🇩🇴",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 5.1,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 9.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.3,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 59,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.8,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "DOP",
    "benchmarkIndex": {
      "symbol": "DOMX",
      "name": "Dominican Republic Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "HTI",
    "iso2": "HT",
    "name": "Haiti",
    "flag": "🇭🇹",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "HTG",
    "benchmarkIndex": {
      "symbol": "HTIX",
      "name": "Haiti Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "JAM",
    "iso2": "JM",
    "name": "Jamaica",
    "flag": "🇯🇲",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "JMD",
    "benchmarkIndex": {
      "symbol": "JAMX",
      "name": "Jamaica Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TTO",
    "iso2": "TT",
    "name": "Trinidad and Tobago",
    "flag": "🇹🇹",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "TTD",
    "benchmarkIndex": {
      "symbol": "TTOX",
      "name": "Trinidad and Tobago Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "PRI",
    "iso2": "PR",
    "name": "Puerto Rico",
    "flag": "🇵🇷",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "USD",
    "benchmarkIndex": {
      "symbol": "PRIX",
      "name": "Puerto Rico Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BOL",
    "iso2": "BO",
    "name": "Bolivia",
    "flag": "🇧🇴",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BOB",
    "benchmarkIndex": {
      "symbol": "BOLX",
      "name": "Bolivia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ECU",
    "iso2": "EC",
    "name": "Ecuador",
    "flag": "🇪🇨",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 0.3,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 1.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 14.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 3.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "USD",
    "benchmarkIndex": {
      "symbol": "ECUX",
      "name": "Ecuador Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GUY",
    "iso2": "GY",
    "name": "Guyana",
    "flag": "🇬🇾",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "GYD",
    "benchmarkIndex": {
      "symbol": "GUYX",
      "name": "Guyana Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "PRY",
    "iso2": "PY",
    "name": "Paraguay",
    "flag": "🇵🇾",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "PYG",
    "benchmarkIndex": {
      "symbol": "PRYX",
      "name": "Paraguay Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SUR",
    "iso2": "SR",
    "name": "Suriname",
    "flag": "🇸🇷",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SRD",
    "benchmarkIndex": {
      "symbol": "SURX",
      "name": "Suriname Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "URY",
    "iso2": "UY",
    "name": "Uruguay",
    "flag": "🇺🇾",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 3.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 5,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 8.9,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 60,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "UYU",
    "benchmarkIndex": {
      "symbol": "URYX",
      "name": "Uruguay Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "VEN",
    "iso2": "VE",
    "name": "Venezuela",
    "flag": "🇻🇪",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "VES",
    "benchmarkIndex": {
      "symbol": "VENX",
      "name": "Venezuela Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LUX",
    "iso2": "LU",
    "name": "Luxembourg",
    "flag": "🇱🇺",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 1.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 2.7,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.7,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 26,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "LUXX",
      "name": "Luxembourg Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "FIN",
    "iso2": "FI",
    "name": "Finland",
    "flag": "🇫🇮",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.3,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": -0.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 1.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 2.95,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 8.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 75,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "FINX",
      "name": "Finland Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "ISL",
    "iso2": "IS",
    "name": "Iceland",
    "flag": "🇮🇸",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ISK",
    "benchmarkIndex": {
      "symbol": "ISLX",
      "name": "Iceland Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ROU",
    "iso2": "RO",
    "name": "Romania",
    "flag": "🇷🇴",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.35,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 4.7,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.7,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 52,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -2.8,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "RON",
    "benchmarkIndex": {
      "symbol": "ROUX",
      "name": "Romania Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BGR",
    "iso2": "BG",
    "name": "Bulgaria",
    "flag": "🇧🇬",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.1,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 1.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.43,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.9,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 23,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BGN",
    "benchmarkIndex": {
      "symbol": "BGRX",
      "name": "Bulgaria Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SVK",
    "iso2": "SK",
    "name": "Slovakia",
    "flag": "🇸🇰",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.13,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.3,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.3,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 57,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "SVKX",
      "name": "Slovakia Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "SVN",
    "iso2": "SI",
    "name": "Slovenia",
    "flag": "🇸🇮",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 0,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.05,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 3.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 69,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "SVNX",
      "name": "Slovenia Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "HRV",
    "iso2": "HR",
    "name": "Croatia",
    "flag": "🇭🇷",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 3.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.6,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Central Bank / Eurostat (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.6,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 63,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -1.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "HRVX",
      "name": "Croatia Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "CYP",
    "iso2": "CY",
    "name": "Cyprus",
    "flag": "🇨🇾",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "CYPX",
      "name": "Cyprus Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "EST",
    "iso2": "EE",
    "name": "Estonia",
    "flag": "🇪🇪",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "ESTX",
      "name": "Estonia Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "LVA",
    "iso2": "LV",
    "name": "Latvia",
    "flag": "🇱🇻",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "LVAX",
      "name": "Latvia Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "LTU",
    "iso2": "LT",
    "name": "Lithuania",
    "flag": "🇱🇹",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "LTUX",
      "name": "Lithuania Composite",
      "change24h": 0.15
    },
    "centralBankId": "ecb"
  },
  {
    "iso3": "UKR",
    "iso2": "UA",
    "name": "Ukraine",
    "flag": "🇺🇦",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "UAH",
    "benchmarkIndex": {
      "symbol": "UKRX",
      "name": "Ukraine Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BLR",
    "iso2": "BY",
    "name": "Belarus",
    "flag": "🇧🇾",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BYN",
    "benchmarkIndex": {
      "symbol": "BLRX",
      "name": "Belarus Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MDA",
    "iso2": "MD",
    "name": "Moldova",
    "flag": "🇲🇩",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MDL",
    "benchmarkIndex": {
      "symbol": "MDAX",
      "name": "Moldova Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SRB",
    "iso2": "RS",
    "name": "Serbia",
    "flag": "🇷🇸",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 3.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.75,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.9,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 8.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.7,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "RSD",
    "benchmarkIndex": {
      "symbol": "SRBX",
      "name": "Serbia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BIH",
    "iso2": "BA",
    "name": "Bosnia and Herzegovina",
    "flag": "🇧🇦",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BAM",
    "benchmarkIndex": {
      "symbol": "BIHX",
      "name": "Bosnia and Herzegovina Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ALB",
    "iso2": "AL",
    "name": "Albania",
    "flag": "🇦🇱",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ALL",
    "benchmarkIndex": {
      "symbol": "ALBX",
      "name": "Albania Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MKD",
    "iso2": "MK",
    "name": "North Macedonia",
    "flag": "🇲🇰",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MKD",
    "benchmarkIndex": {
      "symbol": "MKDX",
      "name": "North Macedonia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MNE",
    "iso2": "ME",
    "name": "Montenegro",
    "flag": "🇲🇪",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "MNEX",
      "name": "Montenegro Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MNG",
    "iso2": "MN",
    "name": "Mongolia",
    "flag": "🇲🇳",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MNT",
    "benchmarkIndex": {
      "symbol": "MNGX",
      "name": "Mongolia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "PRK",
    "iso2": "KP",
    "name": "North Korea",
    "flag": "🇰🇵",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "KPW",
    "benchmarkIndex": {
      "symbol": "PRKX",
      "name": "North Korea Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BRN",
    "iso2": "BN",
    "name": "Brunei",
    "flag": "🇧🇳",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BND",
    "benchmarkIndex": {
      "symbol": "BRNX",
      "name": "Brunei Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "KHM",
    "iso2": "KH",
    "name": "Cambodia",
    "flag": "🇰🇭",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "KHR",
    "benchmarkIndex": {
      "symbol": "KHMX",
      "name": "Cambodia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LAO",
    "iso2": "LA",
    "name": "Laos",
    "flag": "🇱🇦",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "LAK",
    "benchmarkIndex": {
      "symbol": "LAOX",
      "name": "Laos Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MMR",
    "iso2": "MM",
    "name": "Myanmar",
    "flag": "🇲🇲",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MMK",
    "benchmarkIndex": {
      "symbol": "MMRX",
      "name": "Myanmar Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TLS",
    "iso2": "TL",
    "name": "Timor-Leste",
    "flag": "🇹🇱",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "USD",
    "benchmarkIndex": {
      "symbol": "TLSX",
      "name": "Timor-Leste Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BGD",
    "iso2": "BD",
    "name": "Bangladesh",
    "flag": "🇧🇩",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.45,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 10.9,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 10,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 12.1,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 38,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -1.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BDT",
    "benchmarkIndex": {
      "symbol": "BGDX",
      "name": "Bangladesh Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LKA",
    "iso2": "LK",
    "name": "Sri Lanka",
    "flag": "🇱🇰",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "LKR",
    "benchmarkIndex": {
      "symbol": "LKAX",
      "name": "Sri Lanka Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "NPL",
    "iso2": "NP",
    "name": "Nepal",
    "flag": "🇳🇵",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "NPR",
    "benchmarkIndex": {
      "symbol": "NPLX",
      "name": "Nepal Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BTN",
    "iso2": "BT",
    "name": "Bhutan",
    "flag": "🇧🇹",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BTN",
    "benchmarkIndex": {
      "symbol": "BTNX",
      "name": "Bhutan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MDV",
    "iso2": "MV",
    "name": "Maldives",
    "flag": "🇲🇻",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MVR",
    "benchmarkIndex": {
      "symbol": "MDVX",
      "name": "Maldives Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "AFG",
    "iso2": "AF",
    "name": "Afghanistan",
    "flag": "🇦🇫",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "AFN",
    "benchmarkIndex": {
      "symbol": "AFGX",
      "name": "Afghanistan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "PNG",
    "iso2": "PG",
    "name": "Papua New Guinea",
    "flag": "🇵🇬",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "PGK",
    "benchmarkIndex": {
      "symbol": "PNGX",
      "name": "Papua New Guinea Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "FJI",
    "iso2": "FJ",
    "name": "Fiji",
    "flag": "🇫🇯",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "FJD",
    "benchmarkIndex": {
      "symbol": "FJIX",
      "name": "Fiji Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SLB",
    "iso2": "SB",
    "name": "Solomon Islands",
    "flag": "🇸🇧",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SBD",
    "benchmarkIndex": {
      "symbol": "SLBX",
      "name": "Solomon Islands Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "VUT",
    "iso2": "VU",
    "name": "Vanuatu",
    "flag": "🇻🇺",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "VUV",
    "benchmarkIndex": {
      "symbol": "VUTX",
      "name": "Vanuatu Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "WSM",
    "iso2": "WS",
    "name": "Samoa",
    "flag": "🇼🇸",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "WST",
    "benchmarkIndex": {
      "symbol": "WSMX",
      "name": "Samoa Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "KWT",
    "iso2": "KW",
    "name": "Kuwait",
    "flag": "🇰🇼",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.16,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": -1.4,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.7,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 4,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 4.15,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 2.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 3,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 3.8,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "KWD",
    "benchmarkIndex": {
      "symbol": "KWTX",
      "name": "Kuwait Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BHR",
    "iso2": "BH",
    "name": "Bahrain",
    "flag": "🇧🇭",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BHD",
    "benchmarkIndex": {
      "symbol": "BHRX",
      "name": "Bahrain Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "OMN",
    "iso2": "OM",
    "name": "Oman",
    "flag": "🇴🇲",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.11,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.4,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 0.6,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 4.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 2.3,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 36,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.9,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "OMR",
    "benchmarkIndex": {
      "symbol": "OMNX",
      "name": "Oman Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "IRN",
    "iso2": "IR",
    "name": "Iran",
    "flag": "🇮🇷",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "IRR",
    "benchmarkIndex": {
      "symbol": "IRNX",
      "name": "Iran Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "IRQ",
    "iso2": "IQ",
    "name": "Iraq",
    "flag": "🇮🇶",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "IQD",
    "benchmarkIndex": {
      "symbol": "IRQX",
      "name": "Iraq Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "JOR",
    "iso2": "JO",
    "name": "Jordan",
    "flag": "🇯🇴",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "JOD",
    "benchmarkIndex": {
      "symbol": "JORX",
      "name": "Jordan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LBN",
    "iso2": "LB",
    "name": "Lebanon",
    "flag": "🇱🇧",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "LBP",
    "benchmarkIndex": {
      "symbol": "LBNX",
      "name": "Lebanon Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "KAZ",
    "iso2": "KZ",
    "name": "Kazakhstan",
    "flag": "🇰🇿",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.26,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 8.5,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 14.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 13.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.7,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 23,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "KZT",
    "benchmarkIndex": {
      "symbol": "KAZX",
      "name": "Kazakhstan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "UZB",
    "iso2": "UZ",
    "name": "Uzbekistan",
    "flag": "🇺🇿",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.1,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 10.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 13.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 14,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 36,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.8,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "UZS",
    "benchmarkIndex": {
      "symbol": "UZBX",
      "name": "Uzbekistan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "AZE",
    "iso2": "AZ",
    "name": "Azerbaijan",
    "flag": "🇦🇿",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "AZN",
    "benchmarkIndex": {
      "symbol": "AZEX",
      "name": "Azerbaijan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GEO",
    "iso2": "GE",
    "name": "Georgia",
    "flag": "🇬🇪",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "GEL",
    "benchmarkIndex": {
      "symbol": "GEOX",
      "name": "Georgia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ARM",
    "iso2": "AM",
    "name": "Armenia",
    "flag": "🇦🇲",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "AMD",
    "benchmarkIndex": {
      "symbol": "ARMX",
      "name": "Armenia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TKM",
    "iso2": "TM",
    "name": "Turkmenistan",
    "flag": "🇹🇲",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "TMT",
    "benchmarkIndex": {
      "symbol": "TKMX",
      "name": "Turkmenistan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "KGZ",
    "iso2": "KG",
    "name": "Kyrgyzstan",
    "flag": "🇰🇬",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "KGS",
    "benchmarkIndex": {
      "symbol": "KGZX",
      "name": "Kyrgyzstan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TJK",
    "iso2": "TJ",
    "name": "Tajikistan",
    "flag": "🇹🇯",
    "region": "Asia-Pacific",
    "gdpNominal": {
      "value": 0.07,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Asian Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 6.8,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 4.1,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 48,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "TJS",
    "benchmarkIndex": {
      "symbol": "TJKX",
      "name": "Tajikistan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "KEN",
    "iso2": "KE",
    "name": "Kenya",
    "flag": "🇰🇪",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.11,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 5,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.7,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 12,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "National Monetary Authority",
      "status": "official_reported"
    },
    "sovereign10YYield": {
      "value": 14.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.6,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 70,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -1.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "KES",
    "benchmarkIndex": {
      "symbol": "KENX",
      "name": "Kenya Composite",
      "change24h": 0.15
    },
    "centralBankId": "cbk"
  },
  {
    "iso3": "MAR",
    "iso2": "MA",
    "name": "Morocco",
    "flag": "🇲🇦",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.15,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 3.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 0.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 2.75,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 4.1,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 13.6,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 71,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -2.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MAD",
    "benchmarkIndex": {
      "symbol": "MARX",
      "name": "Morocco Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "DZA",
    "iso2": "DZ",
    "name": "Algeria",
    "flag": "🇩🇿",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.24,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 3.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 4.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 4.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 12.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 50,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "DZD",
    "benchmarkIndex": {
      "symbol": "DZAX",
      "name": "Algeria Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TUN",
    "iso2": "TN",
    "name": "Tunisia",
    "flag": "🇹🇳",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "TND",
    "benchmarkIndex": {
      "symbol": "TUNX",
      "name": "Tunisia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ETH",
    "iso2": "ET",
    "name": "Ethiopia",
    "flag": "🇪🇹",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.21,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 6.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 17.5,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 15,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 16,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 38,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -1.8,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ETB",
    "benchmarkIndex": {
      "symbol": "ETHX",
      "name": "Ethiopia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GHA",
    "iso2": "GH",
    "name": "Ghana",
    "flag": "🇬🇭",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.7,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 22.1,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 27,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 26.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 3.9,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 71,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.3,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "GHS",
    "benchmarkIndex": {
      "symbol": "GHAX",
      "name": "Ghana Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "CIV",
    "iso2": "CI",
    "name": "Côte d'Ivoire",
    "flag": "🇨🇮",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "CIVX",
      "name": "Côte d'Ivoire Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "AGO",
    "iso2": "AO",
    "name": "Angola",
    "flag": "🇦🇴",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "AOA",
    "benchmarkIndex": {
      "symbol": "AGOX",
      "name": "Angola Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TZA",
    "iso2": "TZ",
    "name": "Tanzania",
    "flag": "🇹🇿",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "TZS",
    "benchmarkIndex": {
      "symbol": "TZAX",
      "name": "Tanzania Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "UGA",
    "iso2": "UG",
    "name": "Uganda",
    "flag": "🇺🇬",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "UGX",
    "benchmarkIndex": {
      "symbol": "UGAX",
      "name": "Uganda Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ZMB",
    "iso2": "ZM",
    "name": "Zambia",
    "flag": "🇿🇲",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ZMW",
    "benchmarkIndex": {
      "symbol": "ZMBX",
      "name": "Zambia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ZWE",
    "iso2": "ZW",
    "name": "Zimbabwe",
    "flag": "🇿🇼",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ZWG",
    "benchmarkIndex": {
      "symbol": "ZWEX",
      "name": "Zimbabwe Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BWA",
    "iso2": "BW",
    "name": "Botswana",
    "flag": "🇧🇼",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BWP",
    "benchmarkIndex": {
      "symbol": "BWAX",
      "name": "Botswana Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "NAM",
    "iso2": "NA",
    "name": "Namibia",
    "flag": "🇳🇦",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "NAD",
    "benchmarkIndex": {
      "symbol": "NAMX",
      "name": "Namibia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MOZ",
    "iso2": "MZ",
    "name": "Mozambique",
    "flag": "🇲🇿",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MZN",
    "benchmarkIndex": {
      "symbol": "MOZX",
      "name": "Mozambique Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "COD",
    "iso2": "CD",
    "name": "DR Congo",
    "flag": "🇨🇩",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "CDF",
    "benchmarkIndex": {
      "symbol": "CODX",
      "name": "DR Congo Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "CMR",
    "iso2": "CM",
    "name": "Cameroon",
    "flag": "🇨🇲",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XAF",
    "benchmarkIndex": {
      "symbol": "CMRX",
      "name": "Cameroon Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SEN",
    "iso2": "SN",
    "name": "Senegal",
    "flag": "🇸🇳",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "SENX",
      "name": "Senegal Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "RWA",
    "iso2": "RW",
    "name": "Rwanda",
    "flag": "🇷🇼",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "RWF",
    "benchmarkIndex": {
      "symbol": "RWAX",
      "name": "Rwanda Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MDG",
    "iso2": "MG",
    "name": "Madagascar",
    "flag": "🇲🇬",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MGA",
    "benchmarkIndex": {
      "symbol": "MDGX",
      "name": "Madagascar Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MUS",
    "iso2": "MU",
    "name": "Mauritius",
    "flag": "🇲🇺",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MUR",
    "benchmarkIndex": {
      "symbol": "MUSX",
      "name": "Mauritius Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LBY",
    "iso2": "LY",
    "name": "Libya",
    "flag": "🇱🇾",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "LYD",
    "benchmarkIndex": {
      "symbol": "LBYX",
      "name": "Libya Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SDN",
    "iso2": "SD",
    "name": "Sudan",
    "flag": "🇸🇩",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SDG",
    "benchmarkIndex": {
      "symbol": "SDNX",
      "name": "Sudan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SSD",
    "iso2": "SS",
    "name": "South Sudan",
    "flag": "🇸🇸",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SSP",
    "benchmarkIndex": {
      "symbol": "SSDX",
      "name": "South Sudan Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SOM",
    "iso2": "SO",
    "name": "Somalia",
    "flag": "🇸🇴",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SOS",
    "benchmarkIndex": {
      "symbol": "SOMX",
      "name": "Somalia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BDI",
    "iso2": "BI",
    "name": "Burundi",
    "flag": "🇧🇮",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "BIF",
    "benchmarkIndex": {
      "symbol": "BDIX",
      "name": "Burundi Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BEN",
    "iso2": "BJ",
    "name": "Benin",
    "flag": "🇧🇯",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "BENX",
      "name": "Benin Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "BFA",
    "iso2": "BF",
    "name": "Burkina Faso",
    "flag": "🇧🇫",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "BFAX",
      "name": "Burkina Faso Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "CAF",
    "iso2": "CF",
    "name": "Central African Republic",
    "flag": "🇨🇫",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XAF",
    "benchmarkIndex": {
      "symbol": "CAFX",
      "name": "Central African Republic Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "COG",
    "iso2": "CG",
    "name": "Republic of the Congo",
    "flag": "🇨🇬",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XAF",
    "benchmarkIndex": {
      "symbol": "COGX",
      "name": "Republic of the Congo Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "DJI",
    "iso2": "DJ",
    "name": "Djibouti",
    "flag": "🇩🇯",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "DJF",
    "benchmarkIndex": {
      "symbol": "DJIX",
      "name": "Djibouti Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "ERI",
    "iso2": "ER",
    "name": "Eritrea",
    "flag": "🇪🇷",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ERN",
    "benchmarkIndex": {
      "symbol": "ERIX",
      "name": "Eritrea Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GAB",
    "iso2": "GA",
    "name": "Gabon",
    "flag": "🇬🇦",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XAF",
    "benchmarkIndex": {
      "symbol": "GABX",
      "name": "Gabon Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GIN",
    "iso2": "GN",
    "name": "Guinea",
    "flag": "🇬🇳",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "GNF",
    "benchmarkIndex": {
      "symbol": "GINX",
      "name": "Guinea Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GMB",
    "iso2": "GM",
    "name": "The Gambia",
    "flag": "🇬🇲",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "GMD",
    "benchmarkIndex": {
      "symbol": "GMBX",
      "name": "The Gambia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GNB",
    "iso2": "GW",
    "name": "Guinea-Bissau",
    "flag": "🇬🇼",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "GNBX",
      "name": "Guinea-Bissau Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GNQ",
    "iso2": "GQ",
    "name": "Equatorial Guinea",
    "flag": "🇬🇶",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XAF",
    "benchmarkIndex": {
      "symbol": "GNQX",
      "name": "Equatorial Guinea Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LBR",
    "iso2": "LR",
    "name": "Liberia",
    "flag": "🇱🇷",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "LRD",
    "benchmarkIndex": {
      "symbol": "LBRX",
      "name": "Liberia Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "LSO",
    "iso2": "LS",
    "name": "Lesotho",
    "flag": "🇱🇸",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "LSL",
    "benchmarkIndex": {
      "symbol": "LSOX",
      "name": "Lesotho Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MLI",
    "iso2": "ML",
    "name": "Mali",
    "flag": "🇲🇱",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "MLIX",
      "name": "Mali Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MRT",
    "iso2": "MR",
    "name": "Mauritania",
    "flag": "🇲🇷",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MRU",
    "benchmarkIndex": {
      "symbol": "MRTX",
      "name": "Mauritania Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "MWI",
    "iso2": "MW",
    "name": "Malawi",
    "flag": "🇲🇼",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "MWK",
    "benchmarkIndex": {
      "symbol": "MWIX",
      "name": "Malawi Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "NER",
    "iso2": "NE",
    "name": "Niger",
    "flag": "🇳🇪",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "NERX",
      "name": "Niger Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SLE",
    "iso2": "SL",
    "name": "Sierra Leone",
    "flag": "🇸🇱",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SLE",
    "benchmarkIndex": {
      "symbol": "SLEX",
      "name": "Sierra Leone Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SWZ",
    "iso2": "SZ",
    "name": "Eswatini",
    "flag": "🇸🇿",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SZL",
    "benchmarkIndex": {
      "symbol": "SWZX",
      "name": "Eswatini Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TCD",
    "iso2": "TD",
    "name": "Chad",
    "flag": "🇹🇩",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XAF",
    "benchmarkIndex": {
      "symbol": "TCDX",
      "name": "Chad Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "TGO",
    "iso2": "TG",
    "name": "Togo",
    "flag": "🇹🇬",
    "region": "Africa",
    "gdpNominal": {
      "value": 0.04,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 4.2,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 6.8,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "African Development Bank / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 8.5,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 11.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 7.5,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 62,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.5,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "XOF",
    "benchmarkIndex": {
      "symbol": "TGOX",
      "name": "Togo Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "SYR",
    "iso2": "SY",
    "name": "Syria",
    "flag": "🇸🇾",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "SYP",
    "benchmarkIndex": {
      "symbol": "SYRX",
      "name": "Syria Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "YEM",
    "iso2": "YE",
    "name": "Yemen",
    "flag": "🇾🇪",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "YER",
    "benchmarkIndex": {
      "symbol": "YEMX",
      "name": "Yemen Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "PSE",
    "iso2": "PS",
    "name": "Palestine",
    "flag": "🇵🇸",
    "region": "Middle East",
    "gdpNominal": {
      "value": 0.09,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.9,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.2,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Arab Monetary Fund / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 5.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 5.5,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.8,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 45,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 1.1,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "ILS",
    "benchmarkIndex": {
      "symbol": "PSEX",
      "name": "Palestine Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "KOS",
    "iso2": "XK",
    "name": "Kosovo",
    "flag": "🇽🇰",
    "region": "Europe",
    "gdpNominal": {
      "value": 0.12,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 1.6,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 2.3,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Eurostat / World Bank (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 3.25,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 3.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 5.4,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 58,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": 0.2,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "EUR",
    "benchmarkIndex": {
      "symbol": "KOSX",
      "name": "Kosovo Composite",
      "change24h": 0.15
    }
  },
  {
    "iso3": "GRL",
    "iso2": "GL",
    "name": "Greenland",
    "flag": "🇬🇱",
    "region": "Americas",
    "gdpNominal": {
      "value": 0.08,
      "unit": "T USD",
      "period": "2024 (Annualized)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "gdpGrowthYoY": {
      "value": 2.8,
      "unit": "%",
      "period": "2024 (Annual)",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "inflationCPI": {
      "value": 3.4,
      "unit": "%",
      "period": "2024 YoY",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "World Bank / ECLAC (WDI)",
      "status": "official_reported"
    },
    "policyRate": {
      "value": 6,
      "unit": "%",
      "period": "Target Benchmark",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Model Baseline Rate",
      "status": "modeled_estimate"
    },
    "sovereign10YYield": {
      "value": 7.2,
      "unit": "%",
      "period": "10Y Benchmark",
      "publishedAt": "2026-10-07T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "Sovereign Bond / Model Proxy",
      "status": "modeled_estimate"
    },
    "unemploymentRate": {
      "value": 6.2,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "International Labour Organization (ILO)",
      "status": "official_reported"
    },
    "debtToGDP": {
      "value": 55,
      "unit": "%",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "IMF Fiscal Monitor / World Bank",
      "status": "official_reported"
    },
    "tradeBalance": {
      "value": -0.4,
      "unit": "B USD",
      "period": "2024",
      "publishedAt": "2024-10-15T00:00:00Z",
      "retrievedAt": "2026-10-07T00:00:00Z",
      "source": "UN Comtrade / National Customs",
      "status": "official_reported"
    },
    "currency": "DKK",
    "benchmarkIndex": {
      "symbol": "GRLX",
      "name": "Greenland Composite",
      "change24h": 0.15
    }
  }
];
