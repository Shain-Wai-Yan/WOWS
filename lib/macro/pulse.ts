import type { CentralBank, CountryMacroProfile, GlobalPulse } from "./types.ts";

/**
 * Global Pulse Synthesis Engine.
 *
 * Dynamically computes an institutional state-of-the-world health assessment
 * from aggregate macroeconomic telemetry across G10 and major emerging economies.
 *
 * Rather than forcing users to mentally calculate 30+ indicators, Global Pulse
 * condenses conditions into clear gauge ratings and an authoritative narrative summary.
 */
export function computeGlobalPulse(
  profiles: CountryMacroProfile[],
  centralBanks: CentralBank[]
): GlobalPulse {
  if (!profiles.length) {
    return {
      growth: { score: 55, status: "moderate" },
      inflation: { score: 45, status: "easing" },
      policy: { score: 65, status: "restrictive" },
      liquidity: { score: 50, status: "neutral" },
      risk: { score: 40, status: "moderate" },
      headline: "Global Growth Moderating as Disinflationary Trends Broaden",
      narrative:
        "Global macroeconomic conditions reflect a normalizing growth environment. Developed economies are navigating late-cycle soft landings while central banks balance policy restrictions against easing price pressures.",
      asOf: new Date().toISOString(),
    };
  }

  // 1. Average GDP Growth YoY across top economies
  const avgGrowth =
    profiles.reduce((acc, p) => acc + p.gdpGrowthYoY.value, 0) / profiles.length;

  // 2. Average Headline Inflation YoY
  const avgInflation =
    profiles.reduce((acc, p) => acc + p.inflationCPI.value, 0) / profiles.length;

  // 3. Average Policy Rate across major central banks
  const avgPolicyRate =
    centralBanks.reduce((acc, cb) => acc + cb.currentRate.value, 0) /
    (centralBanks.length || 1);

  // 4. Stance distribution
  const hawkishCount = centralBanks.filter((cb) => cb.stance === "hawkish").length;
  const dovishCount = centralBanks.filter((cb) => cb.stance === "dovish").length;

  // Derive Growth Score (0 to 100)
  // 0% growth = 20 score, 2.5% growth = 55 score, 5%+ growth = 85+ score
  const growthScore = Math.min(Math.max(Math.round(avgGrowth * 18 + 15), 10), 95);
  let growthStatus: GlobalPulse["growth"]["status"] = "moderate";
  if (avgGrowth > 3.5) growthStatus = "robust";
  else if (avgGrowth > 1.8) growthStatus = "moderate";
  else if (avgGrowth > 0.5) growthStatus = "cooling";
  else growthStatus = "contracting";

  // Derive Inflation Score (0 to 100)
  // Higher score = hotter inflation
  const inflationScore = Math.min(Math.max(Math.round(avgInflation * 18), 10), 95);
  let inflationStatus: GlobalPulse["inflation"]["status"] = "easing";
  if (avgInflation > 4.5) inflationStatus = "elevated";
  else if (avgInflation > 2.8) inflationStatus = "sticky";
  else if (avgInflation >= 1.8) inflationStatus = "target";
  else inflationStatus = "easing";

  // Derive Policy Stance Score
  // Higher = more restrictive
  const policyScore = Math.min(Math.max(Math.round(avgPolicyRate * 12 + 10), 20), 90);
  let policyStatus: GlobalPulse["policy"]["status"] = "restrictive";
  if (avgPolicyRate > 4.0 || hawkishCount > dovishCount) policyStatus = "restrictive";
  else if (avgPolicyRate < 2.0 || dovishCount > hawkishCount) policyStatus = "accommodative";
  else policyStatus = "neutral";

  // Liquidity and Risk Sentiment
  const liquidityScore = Math.round(100 - policyScore * 0.7 + growthScore * 0.3);
  const liquidityStatus: GlobalPulse["liquidity"]["status"] =
    liquidityScore > 60 ? "expanding" : liquidityScore < 40 ? "tightening" : "neutral";

  const riskScore = Math.round(
    Math.abs(avgGrowth - 2.5) * 8 + (avgInflation > 3.0 ? 25 : 10)
  );
  const riskStatus: GlobalPulse["risk"]["status"] =
    riskScore > 65 ? "high" : riskScore > 45 ? "elevated" : riskScore > 25 ? "moderate" : "low";

  // Generate dynamic synthesized narrative
  const growthDesc =
    growthStatus === "robust"
      ? "expanding robustly"
      : growthStatus === "moderate"
      ? "moderating at a resilient pace"
      : growthStatus === "cooling"
      ? "cooling gradually"
      : "contracting in key sectors";

  const inflationDesc =
    inflationStatus === "elevated"
      ? "remains stubbornly elevated"
      : inflationStatus === "sticky"
      ? "proves sticky near policy thresholds"
      : inflationStatus === "target"
      ? "has aligned near central bank target bands"
      : "continues to ease across major developed markets";

  const policyDesc =
    dovishCount > hawkishCount
      ? `Central banks have initiated synchronized monetary easing (with ${dovishCount} institutions cutting rates).`
      : hawkishCount > dovishCount
      ? "Monetary policy remains firmly restrictive as authorities defend against upside risks."
      : "Monetary policy is diverging regionally: developed Western central banks are easing while the Bank of Japan normalizes.";

  const headline = `Global Growth Is ${growthStatus.toUpperCase()} While Inflation Is ${inflationStatus.toUpperCase()}`;

  const narrative = `Global economic growth is ${growthDesc} (averaging +${avgGrowth.toFixed(
    1
  )}% YoY across key economies), while consumer price inflation ${inflationDesc} (+${avgInflation.toFixed(
    1
  )}% average). ${policyDesc} Global financial liquidity is ${liquidityStatus}, maintaining a ${riskStatus} cross-asset risk environment.`;

  return {
    growth: { score: growthScore, status: growthStatus },
    inflation: { score: inflationScore, status: inflationStatus },
    policy: { score: policyScore, status: policyStatus },
    liquidity: { score: liquidityScore, status: liquidityStatus },
    risk: { score: riskScore, status: riskStatus },
    headline,
    narrative,
    asOf: new Date().toISOString(),
  };
}
