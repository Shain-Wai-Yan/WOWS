"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import type { CountryMacroProfile, MacroDataPoint } from "@/lib/macro/types";
import { CONDITION_COLUMNS, conditionMedian, conditionValue, sortConditions, type ConditionKey } from "@/lib/workstation/macro-conditions";
import styles from "./MacroConditionsPanel.module.css";

const format = (value: number | null) => value === null ? "—" : `${value.toFixed(1)}%`;

function Observation({ point }: { point: MacroDataPoint<number> }) {
  const value = conditionValue(point);
  const qualified = point.status === "modeled_estimate" || point.status === "stale_historical";
  const description = `${point.source} · ${point.period}${point.observationDate ? ` · observed ${point.observationDate}` : ""} · ${point.status?.replaceAll("_", " ") || "coverage unspecified"}`;
  return <span title={description} className={qualified ? "text-amber-600 dark:text-amber-400" : ""}>{format(value)}{qualified && <sup className="ml-0.5 text-[8px]">*</sup>}</span>;
}

export default function MacroConditionsPanel({ profiles, refreshFailed = false }: { profiles: CountryMacroProfile[]; refreshFailed?: boolean }) {
  const [region, setRegion] = useState("All regions");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ConditionKey>("gdpGrowthYoY");
  const [ascending, setAscending] = useState(false);
  const regions = useMemo(() => ["All regions", ...new Set(profiles.map((profile) => profile.region))], [profiles]);
  const filtered = useMemo(() => profiles.filter((profile) => (region === "All regions" || profile.region === region) && `${profile.name} ${profile.iso3}`.toLowerCase().includes(query.trim().toLowerCase())), [profiles, region, query]);
  const rows = useMemo(() => sortConditions(filtered, sort, ascending), [filtered, sort, ascending]);
  const summaries = useMemo(() => CONDITION_COLUMNS.slice(0, 3).map((column) => ({ ...column, ...conditionMedian(filtered, column.key) })), [filtered]);

  return <section className={styles.panel} aria-label="Macro conditions monitor">
    {refreshFailed && <p role="status" className="shrink-0 px-2 py-1 text-[10px] text-amber-500">Refresh unavailable. Showing the last received data.</p>}
    <div className={styles.toolbar}>
      <select aria-label="Macro region" value={region} onChange={(event) => setRegion(event.target.value)} className="h-6 max-w-36 rounded border border-hairline bg-surface-1 px-1 text-[10px]">{regions.map((value) => <option key={value}>{value}</option>)}</select>
      <label className="flex min-w-0 flex-1 items-center gap-1 rounded border border-hairline px-1.5"><Search className="h-3 w-3 shrink-0 text-text-muted" /><input aria-label="Find an economy" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find economy…" className="h-6 min-w-0 w-full bg-transparent text-[10px] outline-none" /></label>
    </div>
    <div className={styles.summary}>{summaries.map((summary) => <div key={summary.key} className="min-w-0 border-r border-hairline px-3 py-2 last:border-r-0" title={`Reported median, ${summary.count} of ${filtered.length} economies. ${summary.description}.`}><span className="block truncate text-[9px] text-text-muted">{summary.label} median</span><strong className="mt-0.5 block text-lg font-semibold tabular-nums tracking-tight">{format(summary.value)}</strong><span className="block text-[8px] text-text-muted">{summary.count}/{filtered.length} reported</span></div>)}</div>
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead><tr><th scope="col">Economy</th>{CONDITION_COLUMNS.map((column) => <th key={column.key} scope="col" aria-sort={sort === column.key ? ascending ? "ascending" : "descending" : "none"}><button type="button" title={column.description} className="inline-flex items-center gap-1" onClick={() => { if (sort === column.key) setAscending((value) => !value); else { setSort(column.key); setAscending(false); } }}>{column.label}{sort === column.key && (ascending ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />)}</button></th>)}</tr></thead>
        <tbody>{rows.map((profile) => <tr key={profile.iso3}><th scope="row"><Link href={`/economy/${profile.iso3.toLowerCase()}`} prefetch={false} target="_blank" rel="noopener noreferrer" title={`${profile.name} · open country details`} className="flex items-center gap-1.5 hover:text-blue-500"><span aria-hidden="true">{profile.flag}</span><span className="truncate">{profile.name}</span></Link></th>{CONDITION_COLUMNS.map((column) => <td key={column.key}><Observation point={profile[column.key]} /></td>)}</tr>)}</tbody>
      </table>
      {!rows.length && <p className="p-6 text-center text-xs text-text-muted">No economies match these filters.</p>}
    </div>
    <footer className={styles.footer}><span>{filtered.length} economies</span><span title="Each observation keeps its own reporting period. Hover a value to see the source and period.">* Estimate or historical · hover for source & period</span></footer>
  </section>;
}
