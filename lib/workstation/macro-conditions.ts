import type { CountryMacroProfile, MacroDataPoint } from "../macro/types.ts";

export const CONDITION_COLUMNS = [
  { key: "gdpGrowthYoY", label: "Growth", description: "Real GDP growth, year over year" },
  { key: "inflationCPI", label: "CPI", description: "Consumer price inflation, year over year" },
  { key: "policyRate", label: "Policy", description: "Central bank policy rate" },
  { key: "sovereign10YYield", label: "10Y", description: "Sovereign 10-year bond yield" },
] as const;
export type ConditionKey = (typeof CONDITION_COLUMNS)[number]["key"];

export function conditionValue(point: MacroDataPoint<number> | undefined): number | null {
  return point && point.status !== "not_available" && point.status !== "discontinued" && Number.isFinite(point.value) ? point.value : null;
}

export function conditionMedian(profiles: CountryMacroProfile[], key: ConditionKey) {
  // Historical and modeled observations remain inspectable in the table, but
  // do not silently contribute to a current reported-data summary.
  const values = profiles.flatMap((profile) => {
    const point = profile[key];
    const value = conditionValue(point);
    return value === null || point.status !== "official_reported" ? [] : [value];
  }).sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return { value: values.length ? values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2 : null, count: values.length };
}

export function sortConditions(profiles: CountryMacroProfile[], key: ConditionKey, ascending: boolean) {
  return [...profiles].sort((a, b) => {
    const first = conditionValue(a[key]);
    const second = conditionValue(b[key]);
    if (first === null || second === null) return first === second ? a.name.localeCompare(b.name) : first === null ? 1 : -1;
    return (first - second) * (ascending ? 1 : -1) || a.name.localeCompare(b.name);
  });
}
