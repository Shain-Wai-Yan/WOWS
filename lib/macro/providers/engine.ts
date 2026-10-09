import type { CountryMacroProfile, MacroDataPoint } from "../types.ts";
import type {
  MacroIndicatorKey,
  MacroProvider,
  SourceResolutionRule,
} from "./types.ts";
import { MACRO_INDICATOR_KEYS } from "./types.ts";
import { getSovereign } from "../registry/sovereigns.ts";
import { WORLD_INDICATORS_SNAPSHOT } from "../snapshots/world-indicators.ts";

// Fast O(1) lookup for snapshot fallback baseline
const SNAPSHOT_MAP = new Map<string, CountryMacroProfile>(
  WORLD_INDICATORS_SNAPSHOT.map((p) => [p.iso3, p])
);

/**
 * Granular Source Resolution Rules.
 * Explicitly maps (country, indicator) -> preferredProviders -> fallbackProviders.
 */
export const DEFAULT_SOURCE_RESOLUTION_RULES: SourceResolutionRule[] = [
  // ── United States Benchmark Series ──
  {
    country: "USA",
    indicator: "policyRate",
    preferredProviders: ["central_banks", "fred"],
    fallbackProviders: ["world_bank", "dbnomics"],
  },
  {
    country: "USA",
    indicator: "sovereign10YYield",
    preferredProviders: ["fred"],
    fallbackProviders: [],
  },
  {
    country: "USA",
    indicator: "inflationCPI",
    preferredProviders: ["fred", "imf"],
    fallbackProviders: ["world_bank", "dbnomics"],
  },
  {
    country: "USA",
    indicator: "unemploymentRate",
    preferredProviders: ["fred", "imf"],
    fallbackProviders: ["world_bank"],
  },
  {
    country: "USA",
    indicator: "gdpGrowthYoY",
    preferredProviders: ["fred", "world_bank"],
    fallbackProviders: ["imf"],
  },
  {
    country: "USA",
    indicator: "gdpNominal",
    preferredProviders: ["fred", "world_bank"],
    fallbackProviders: ["imf"],
  },

  // ── Eurozone Anchor (Germany) ──
  {
    country: "DEU",
    indicator: "policyRate",
    preferredProviders: ["central_banks"],
    fallbackProviders: ["fred"],
  },
  {
    country: "DEU",
    indicator: "inflationCPI",
    preferredProviders: ["imf", "world_bank"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "DEU",
    indicator: "sovereign10YYield",
    preferredProviders: ["central_banks", "fred"],
    fallbackProviders: ["dbnomics"],
  },

  // ── Japan Anchor ──
  {
    country: "JPN",
    indicator: "policyRate",
    preferredProviders: ["central_banks"],
    fallbackProviders: ["fred"],
  },
  {
    country: "JPN",
    indicator: "sovereign10YYield",
    preferredProviders: ["central_banks", "fred"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "JPN",
    indicator: "inflationCPI",
    preferredProviders: ["imf", "world_bank"],
    fallbackProviders: ["dbnomics"],
  },

  // ── United Kingdom ──
  {
    country: "GBR",
    indicator: "policyRate",
    preferredProviders: ["central_banks"],
    fallbackProviders: ["fred"],
  },
  {
    country: "GBR",
    indicator: "sovereign10YYield",
    preferredProviders: ["central_banks", "fred"],
    fallbackProviders: ["dbnomics"],
  },

  // ── Global Long-Tail Sovereign Defaults ("ALL") ──
  {
    country: "ALL",
    indicator: "policyRate",
    preferredProviders: ["central_banks"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "sovereign10YYield",
    preferredProviders: ["fred", "central_banks"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "gdpGrowthYoY",
    preferredProviders: ["world_bank", "imf"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "gdpNominal",
    preferredProviders: ["world_bank", "imf"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "inflationCPI",
    preferredProviders: ["world_bank", "imf"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "unemploymentRate",
    preferredProviders: ["world_bank", "imf"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "debtToGDP",
    preferredProviders: ["imf", "world_bank"],
    fallbackProviders: ["dbnomics"],
  },
  {
    country: "ALL",
    indicator: "tradeBalance",
    preferredProviders: ["imf", "world_bank"],
    fallbackProviders: ["dbnomics"],
  },
];

export class MacroEngine {
  private providers = new Map<string, MacroProvider>();
  private rules: SourceResolutionRule[];

  constructor(rules = DEFAULT_SOURCE_RESOLUTION_RULES) {
    this.rules = rules;
  }

  /**
   * Register a new macro provider adapter.
   */
  registerProvider(provider: MacroProvider): this {
    this.providers.set(provider.metadata.id, provider);
    return this;
  }

  /**
   * Unregister an existing provider adapter.
   */
  unregisterProvider(providerId: string): boolean {
    return this.providers.delete(providerId);
  }

  /**
   * Retrieve a registered provider by its unique identifier.
   */
  getProvider(providerId: string): MacroProvider | undefined {
    return this.providers.get(providerId);
  }

  /**
   * List all registered providers sorted by global tiebreaker priority (descending).
   */
  getRegisteredProviders(): MacroProvider[] {
    return Array.from(this.providers.values()).sort(
      (a, b) => b.metadata.priority - a.metadata.priority
    );
  }

  /**
   * Locate the source resolution rule for a specific (country, indicator) pair.
   * Checks country-specific rule first, then falls back to the "ALL" sovereign rule.
   */
  findRule(iso3: string, indicator: MacroIndicatorKey): SourceResolutionRule | undefined {
    const specificRule = this.rules.find(
      (r) => r.country === iso3.toUpperCase() && r.indicator === indicator
    );
    if (specificRule) return specificRule;

    return this.rules.find((r) => r.country === "ALL" && r.indicator === indicator);
  }

  /**
   * Resolve an individual indicator using the SourceResolutionPolicy cascade.
   * If all providers fail or are missing, gracefully falls back to the committed snapshot.
   */
  async resolveIndicator(
    iso3: string,
    indicator: MacroIndicatorKey
  ): Promise<MacroDataPoint<number> | null> {
    const rule = this.findRule(iso3, indicator);
    const candidateOrder = [
      ...(rule?.preferredProviders ?? []),
      ...(rule?.fallbackProviders ?? []),
    ];

    // 1. Try providers in priority-resolved order
    for (const providerId of candidateOrder) {
      const provider = this.providers.get(providerId);
      if (!provider) continue;

      try {
        const point = await provider.fetchIndicator(iso3, indicator);
        if (point !== null && point.value !== null && !isNaN(point.value)) {
          return point;
        }
      } catch (err) {
        console.warn(`[MacroEngine] Provider ${providerId} failed for ${iso3}.${indicator}:`, err);
      }
    }

    // 2. Fall back to remaining registered providers with indicator support
    for (const provider of this.getRegisteredProviders()) {
      if (candidateOrder.includes(provider.metadata.id)) continue;
      if (!provider.metadata.supportedIndicators.includes(indicator)) continue;

      try {
        const point = await provider.fetchIndicator(iso3, indicator);
        if (point !== null && point.value !== null && !isNaN(point.value)) {
          return point;
        }
      } catch (err) {
        console.warn(`[MacroEngine] Fallback provider ${provider.metadata.id} failed for ${iso3}.${indicator}:`, err);
      }
    }

    // 3. 100% Fail-Open: Fallback to committed snapshot baseline
    const snapshot = SNAPSHOT_MAP.get(iso3.toUpperCase());
    if (snapshot && snapshot[indicator]) {
      const snapPoint = snapshot[indicator] as MacroDataPoint<number>;
      return {
        ...snapPoint,
        status: snapPoint.status ?? "stale_historical",
      };
    }

    // 4. Indicator truly unavailable for this sovereign entity
    return null;
  }

  /**
   * Resolve a full CountryMacroProfile by aggregating across all 8 canonical indicators.
   */
  async resolveCountryProfile(iso3: string): Promise<CountryMacroProfile | null> {
    const sovereign = getSovereign(iso3);
    if (!sovereign) return null;

    // Check if snapshot baseline exists for default benchmark index
    const snapshotBaseline = SNAPSHOT_MAP.get(sovereign.iso3);

    // Resolve all 8 canonical indicators in parallel
    const [
      gdpNominal,
      gdpGrowthYoY,
      inflationCPI,
      policyRate,
      sovereign10YYield,
      unemploymentRate,
      debtToGDP,
      tradeBalance,
    ] = await Promise.all([
      this.resolveIndicator(sovereign.iso3, "gdpNominal"),
      this.resolveIndicator(sovereign.iso3, "gdpGrowthYoY"),
      this.resolveIndicator(sovereign.iso3, "inflationCPI"),
      this.resolveIndicator(sovereign.iso3, "policyRate"),
      this.resolveIndicator(sovereign.iso3, "sovereign10YYield"),
      this.resolveIndicator(sovereign.iso3, "unemploymentRate"),
      this.resolveIndicator(sovereign.iso3, "debtToGDP"),
      this.resolveIndicator(sovereign.iso3, "tradeBalance"),
    ]);

    const fallbackPoint = (unit: string, period = "Latest"): MacroDataPoint<number> => ({
      value: 0,
      status: "not_available",
      unit,
      period,
      publishedAt: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      source: "WOWS System Baseline",
      revision: "final",
    });

    return {
      iso3: sovereign.iso3,
      iso2: sovereign.iso2,
      name: sovereign.name,
      flag: sovereign.flag,
      region: sovereign.region,
      currency: sovereign.currency,
      centralBankId: sovereign.centralBankId,
      benchmarkIndex: snapshotBaseline?.benchmarkIndex ?? {
        symbol: `^${sovereign.iso3}`,
        name: `${sovereign.name} Sovereign Composite`,
      },
      keyCommodities: snapshotBaseline?.keyCommodities ?? [],
      gdpNominal: gdpNominal ?? fallbackPoint("T USD"),
      gdpGrowthYoY: gdpGrowthYoY ?? fallbackPoint("%"),
      inflationCPI: inflationCPI ?? fallbackPoint("%"),
      policyRate: policyRate ?? fallbackPoint("%"),
      sovereign10YYield: sovereign10YYield ?? fallbackPoint("%"),
      unemploymentRate: unemploymentRate ?? fallbackPoint("%"),
      debtToGDP: debtToGDP ?? fallbackPoint("%"),
      tradeBalance: tradeBalance ?? fallbackPoint("B USD"),
    };
  }

  /**
   * Batch resolve a list of sovereign entities using controlled concurrent chunks.
   */
  async resolveBatch(iso3List: string[], batchSize = 10): Promise<CountryMacroProfile[]> {
    const profiles: CountryMacroProfile[] = [];
    for (let i = 0; i < iso3List.length; i += batchSize) {
      const chunk = iso3List.slice(i, i + batchSize);
      const batchProfiles = await Promise.all(
        chunk.map((iso3) => this.resolveCountryProfile(iso3))
      );
      for (const p of batchProfiles) {
        if (p) profiles.push(p);
      }
    }
    return profiles;
  }
}


// Global shared singleton engine instance
export const macroEngine = new MacroEngine();
