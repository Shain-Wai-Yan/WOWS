import type { CountryMacroProfile, MacroDataPoint } from "../types.ts";
import type { MacroIndicatorKey, MacroProvider, MacroProviderMetadata } from "./types.ts";
import { getCentralBank, CENTRAL_BANKS_REGISTRY, hydrateCentralBank } from "../registry/central-banks.ts";
import { getSovereign } from "../registry/sovereigns.ts";

const IFS_POLICY_SERIES_MAP: Record<string, string> = {
  AUS: "M.AU.FPOLM_PA",
  USA: "M.US.FPOLM_PA",
  DEU: "M.U2.FPOLM_PA",
  FRA: "M.U2.FPOLM_PA",
  ITA: "M.U2.FPOLM_PA",
  ESP: "M.U2.FPOLM_PA",
  NLD: "M.U2.FPOLM_PA",
  JPN: "M.JP.FPOLM_PA",
  GBR: "M.GB.FPOLM_PA",
  CAN: "M.CA.FPOLM_PA",
  CHE: "M.CH.FPOLM_PA",
  ZAF: "M.ZA.FPOLM_PA",
  BRA: "M.BR.FPOLM_PA",
  MEX: "M.MX.FPOLM_PA",
  KOR: "M.KR.FPOLM_PA",
  IND: "M.IN.FPOLM_PA",
  TUR: "M.TR.FPOLM_PA",
  NZL: "M.NZ.FPOLM_PA",
  NOR: "M.NO.FPOLM_PA",
  SWE: "M.SE.FPOLM_PA",
  CHL: "M.CL.FPOLM_PA",
  COL: "M.CO.FPOLM_PA",
  PER: "M.PE.FPOLM_PA",
  IDN: "M.ID.FPOLM_PA",
  MYS: "M.MY.FPOLM_PA",
  THA: "M.TH.FPOLM_PA",
  PHL: "M.PH.FPOLM_PA",
  ISR: "M.IL.FPOLM_PA",
  POL: "M.PL.FPOLM_PA",
  CZE: "M.CZ.FPOLM_PA",
  HUN: "M.HU.FPOLM_PA",
  EGY: "M.EG.FPOLM_PA",
};

export class CentralBankProvider implements MacroProvider {
  readonly metadata: MacroProviderMetadata = {
    id: "central_banks",
    name: "Statutory Central Bank Telemetry & IMF IFS Live Feeds",
    priority: 90,
    rateLimitPerMin: 120,
    supportedIndicators: ["policyRate"],
    supportedCountries: "ALL",
  };

  private cbIndex = new Map<string, string>(); // ISO-3 -> Central Bank ID
  private liveRateCache = new Map<string, { point: MacroDataPoint<number>; history: Array<{ date: string; rate: number }>; expiresAt: number }>();
  private readonly cacheTtlMs = 60 * 60 * 1000; // 1 hour TTL
  private readonly timeoutMs = 7000;

  constructor() {
    // Map Eurozone sovereigns to ECB
    const eurozoneIso3s = [
      "DEU", "FRA", "ITA", "ESP", "NLD", "BEL", "AUT", "IRL",
      "PRT", "FIN", "GRC", "SVK", "SVN", "HRV", "EST", "LVA",
      "LTU", "LUX", "CYP", "MLT",
    ];
    for (const iso3 of eurozoneIso3s) {
      this.cbIndex.set(iso3, "ecb");
    }

    // Index all sovereign entities that specify centralBankId
    for (const cb of CENTRAL_BANKS_REGISTRY) {
      if (cb.id === "fed") this.cbIndex.set("USA", "fed");
      else if (cb.id === "boj") this.cbIndex.set("JPN", "boj");
      else if (cb.id === "boe") this.cbIndex.set("GBR", "boe");
      else if (cb.id === "boc") this.cbIndex.set("CAN", "boc");
      else if (cb.id === "rba") this.cbIndex.set("AUS", "rba");
      else if (cb.id === "snb") this.cbIndex.set("CHE", "snb");
      else if (cb.id === "pboc") this.cbIndex.set("CHN", "pboc");
      else if (cb.id === "rbi") this.cbIndex.set("IND", "rbi");
      else if (cb.id === "bok") this.cbIndex.set("KOR", "bok");
      else if (cb.id === "mas") this.cbIndex.set("SGP", "mas");
      else if (cb.id === "bcb") this.cbIndex.set("BRA", "bcb");
      else if (cb.id === "banxico") this.cbIndex.set("MEX", "banxico");
      else if (cb.id === "sarb") this.cbIndex.set("ZAF", "sarb");
      else if (cb.id === "rbnz") this.cbIndex.set("NZL", "rbnz");
      else if (cb.id === "cbrt" || cb.id === "tcmb") this.cbIndex.set("TUR", "cbrt");
      else if (cb.id === "boi") this.cbIndex.set("ISR", "boi");
      else if (cb.id === "sama") this.cbIndex.set("SAU", "sama");
      else if (cb.id === "cbe") this.cbIndex.set("EGY", "cbe");
      else if (cb.id === "cbn") this.cbIndex.set("NGA", "cbn");
      else if (cb.id === "bi") this.cbIndex.set("IDN", "bi");
      else if (cb.id === "bnm") this.cbIndex.set("MYS", "bnm");
      else if (cb.id === "bot") this.cbIndex.set("THA", "bot");
      else if (cb.id === "bsp") this.cbIndex.set("PHL", "bsp");
      else if (cb.id === "riksbank") this.cbIndex.set("SWE", "riksbank");
      else if (cb.id === "norges") this.cbIndex.set("NOR", "norges");
      else if (cb.id === "cbr") this.cbIndex.set("RUS", "cbr");
      else if (cb.id === "bcra") this.cbIndex.set("ARG", "bcra");
      else if (cb.id === "bcch") this.cbIndex.set("CHL", "bcch");
      else if (cb.id === "banrep") this.cbIndex.set("COL", "banrep");
      else if (cb.id === "bcrp") this.cbIndex.set("PER", "bcrp");
      else if (cb.id === "cbuae") this.cbIndex.set("ARE", "cbuae");
      else if (cb.id === "qcb") this.cbIndex.set("QAT", "qcb");
      else if (cb.id === "sbp") this.cbIndex.set("PAK", "sbp");
      else if (cb.id === "cbk") this.cbIndex.set("KEN", "cbk");
    }
  }

  /**
   * Dynamically fetch live central bank policy rate and historical series via IMF IFS REST API.
   */
  async fetchLiveIfsRate(iso3: string): Promise<{ point: MacroDataPoint<number>; history: Array<{ date: string; rate: number }> } | null> {
    const seriesCode = IFS_POLICY_SERIES_MAP[iso3.toUpperCase()];
    if (!seriesCode) return null;

    const cached = this.liveRateCache.get(iso3.toUpperCase());
    if (cached && cached.expiresAt > Date.now()) {
      return { point: cached.point, history: cached.history };
    }

    try {
      const url = `https://api.db.nomics.world/v22/series/IMF/IFS/${seriesCode}?observations=1`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSMacroEngine/2.0)" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!res.ok) return null;

      const data = await res.json();
      const doc = data?.series?.docs?.[0];
      if (!doc || !Array.isArray(doc.period) || !Array.isArray(doc.value)) {
        return null;
      }

      const periods: string[] = doc.period;
      const values: (number | null)[] = doc.value;

      // Extract valid observations
      const validHistory: Array<{ date: string; rate: number }> = [];
      for (let i = 0; i < periods.length; i++) {
        const val = values[i];
        if (val !== null && typeof val === "number" && !isNaN(val)) {
          validHistory.push({ date: periods[i], rate: Number(val.toFixed(2)) });
        }
      }

      if (validHistory.length === 0) return null;

      const latest = validHistory[validHistory.length - 1];
      const cbId = this.cbIndex.get(iso3.toUpperCase()) ?? getSovereign(iso3.toUpperCase())?.centralBankId;
      const cbName = cbId ? getCentralBank(cbId)?.name : undefined;

      const point: MacroDataPoint<number> = {
        value: latest.rate,
        status: "official_reported",
        unit: "%",
        period: latest.date,
        observationDate: latest.date,
        publishedAt: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        source: cbName ? `${cbName} (via IMF IFS ${seriesCode})` : `IMF International Financial Statistics (${seriesCode})`,
        sourceUrl: `https://db.nomics.world/IMF/IFS/${seriesCode}`,
        revision: "final",
      };

      if (this.liveRateCache.size >= 500) {
        const oldestKey = this.liveRateCache.keys().next().value;
        if (oldestKey) this.liveRateCache.delete(oldestKey);
      }

      this.liveRateCache.set(iso3.toUpperCase(), {
        point,
        history: validHistory.slice(-24), // Keep last 24 decision periods
        expiresAt: Date.now() + this.cacheTtlMs,
      });

      return { point, history: validHistory.slice(-24) };
    } catch (err) {
      console.warn(`[CentralBankProvider] Dynamic IFS fetch failed for ${iso3}:`, err);
      return null;
    }
  }

  /**
   * Fetch benchmark policy rate for a sovereign nation.
   * Priority: Live dynamic IMF IFS observation -> Cached live -> Baseline registry.
   */
  async fetchIndicator(
    iso3: string,
    indicator: MacroIndicatorKey
  ): Promise<MacroDataPoint<number> | null> {
    if (indicator !== "policyRate") return null;

    const normalizedIso3 = iso3.toUpperCase();
    let cbId = this.cbIndex.get(normalizedIso3);

    // Fall back to sovereign registry lookup
    if (!cbId) {
      const sovereign = getSovereign(normalizedIso3);
      if (sovereign?.centralBankId) {
        cbId = sovereign.centralBankId;
      }
    }

    // 1. Attempt dynamic live fetch from IMF IFS
    const liveData = await this.fetchLiveIfsRate(normalizedIso3);
    if (liveData) {
      // Hydrate registry in memory if central bank exists
      if (cbId) {
        const cb = getCentralBank(cbId);
        if (cb) {
          hydrateCentralBank(cb, {
            point: liveData.point,
            history: liveData.history,
          });
        }
      }
      return liveData.point;
    }

    // 2. Fall back to registry baseline
    if (!cbId) return null;
    const cb = getCentralBank(cbId);
    if (!cb || !cb.currentRate) return null;

    return {
      value: cb.currentRate.value,
      status: "official_reported",
      unit: cb.currentRate.unit ?? "%",
      period: cb.currentRate.period,
      observationDate: cb.lastDecisionDate,
      publishedAt: cb.currentRate.publishedAt,
      retrievedAt: cb.currentRate.retrievedAt,
      source: `${cb.name} (${cb.rateName})`,
      sourceUrl: cb.currentRate.sourceUrl ?? "https://www.bis.org/cbanks.htm",
      revision: "final",
      nextReleaseEstimatedAt: cb.nextMeetingDate,
    };
  }

  /**
   * Fetch partial profile containing policy rate.
   */
  async fetchCountryProfile(iso3: string): Promise<Partial<CountryMacroProfile> | null> {
    const rate = await this.fetchIndicator(iso3, "policyRate");
    if (!rate) return null;
    return { policyRate: rate };
  }

  /**
   * Batch hydrate all supported central banks concurrently with live IMF IFS observations.
   */
  async hydrateAllCentralBanks(): Promise<number> {
    const isoList = Object.keys(IFS_POLICY_SERIES_MAP);
    let successCount = 0;
    // Process in batches of 4
    for (let i = 0; i < isoList.length; i += 4) {
      const batch = isoList.slice(i, i + 4);
      await Promise.allSettled(
        batch.map(async (iso) => {
          const res = await this.fetchLiveIfsRate(iso);
          if (res) {
            const cbId = this.cbIndex.get(iso);
            if (cbId) {
              const cb = getCentralBank(cbId);
              if (cb) {
                hydrateCentralBank(cb, {
                  point: res.point,
                  history: res.history,
                });
                successCount++;
              }
            }
          }
        })
      );
    }
    return successCount;
  }
}

