"use client";

import { useMemo, useState } from "react";
import { Anchor, ChevronDown, ExternalLink, Search, X } from "lucide-react";
import type { CentralBank, CommodityFlow, RateDifferential } from "@/lib/macro/types";
import styles from "./CompactMacroMonitors.module.css";

function Change({ value, unit = "%" }: { value: number | undefined; unit?: string }) {
  const valid = typeof value === "number" && Number.isFinite(value);
  return <span className={`${styles.change} ${valid && value !== 0 ? value > 0 ? "text-positive" : "text-negative" : "text-text-muted"}`}>{valid ? `${value > 0 ? "+" : ""}${unit === "bps" ? value : value.toFixed(2)}${unit === "bps" ? " bps" : unit}` : "—"}</span>;
}

function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className={styles.search}><Search size={12} /><input value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} placeholder="Find…" />{value && <button type="button" onClick={() => onChange("")} aria-label={`Clear ${label.toLowerCase()}`}><X size={12} /></button>}</label>;
}

function RefreshStatus({ failed }: { failed?: boolean }) { return failed ? <p role="status" className={styles.notice}>Refresh unavailable · showing previous data</p> : null; }
function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" }).format(date) : "Not scheduled";
}

export function CompactCentralBanks({ centralBanks, differentials, refreshFailed }: { centralBanks: CentralBank[]; differentials: RateDifferential[]; refreshFailed?: boolean }) {
  const [view, setView] = useState("rates");
  const [query, setQuery] = useState("");
  const filter = query.trim().toLowerCase();
  const banks = centralBanks.filter((bank) => `${bank.name} ${bank.country} ${bank.currency}`.toLowerCase().includes(filter));
  const pairs = differentials.filter((pair) => `${pair.pairSymbol} ${pair.baseCurrency} ${pair.quoteCurrency}`.toLowerCase().includes(filter));
  return <section className={styles.monitor} aria-label="Central bank monitor">
    <div className={styles.toolbar}><select aria-label="Central bank view" value={view} onChange={(event) => setView(event.target.value)}><option value="rates">Policy rates</option><option value="carry">Rate spreads</option></select><SearchBox value={query} onChange={setQuery} label="Search central banks" /><span className={styles.count}>{view === "rates" ? banks.length : pairs.length}</span></div>
    <RefreshStatus failed={refreshFailed} />
    <div className={styles.list}>
      {view === "rates" ? banks.map((bank) => {
        const validRate = Number.isFinite(bank.currentRate.value) && !["not_available", "discontinued"].includes(bank.currentRate.status ?? "");
        const qualified = ["modeled_estimate", "stale_historical"].includes(bank.currentRate.status ?? "");
        return <details className={styles.item} key={bank.id}>
          <summary><div className={styles.identity}><span aria-hidden="true">{bank.flag}</span><div><strong>{bank.name}</strong><span>{bank.currency} · {bank.stance}</span></div></div><div className={styles.numbers}><strong title={`${bank.rateName} · ${bank.currentRate.period} · ${bank.currentRate.source}`}>{validRate ? `${bank.currentRate.value.toFixed(2)}%${qualified ? "*" : ""}` : "—"}</strong><Change value={bank.changeBps} unit="bps" /><time className={styles.nextDate} dateTime={bank.nextMeetingDate} title={`Next decision: ${bank.nextMeetingDate}`}>Next {formatDate(bank.nextMeetingDate)}</time></div><ChevronDown className={styles.chevron} size={12} /></summary>

          <div className={styles.detail}><p className={styles.label}>{bank.rateName}</p><p>{bank.lastDecisionSummary || "Decision commentary unavailable."}</p><p className={styles.source}>{bank.currentRate.period} · {bank.currentRate.source}{qualified ? ` · ${bank.currentRate.status?.replaceAll("_", " ")}` : ""}{bank.currentRate.sourceUrl && <a href={bank.currentRate.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Source for ${bank.name}`}><ExternalLink size={12} /></a>}</p></div>
        </details>;
      }) : pairs.map((pair) => <details className={styles.item} key={pair.pairSymbol}><summary><div className={styles.identity}><div><strong>{pair.pairSymbol}</strong><span>{pair.baseCurrency} / {pair.quoteCurrency}</span></div></div><div className={styles.numbers}><Change value={pair.spread} /><span>Policy spread</span></div><ChevronDown className={styles.chevron} size={12} /></summary><div className={styles.detail}><div className={styles.tradeColumns}><div><span className={styles.label}>{pair.baseCurrency} rate</span><strong>{Number.isFinite(pair.baseRate) ? `${pair.baseRate.toFixed(2)}%` : "—"}</strong></div><div><span className={styles.label}>{pair.quoteCurrency} rate</span><strong>{Number.isFinite(pair.quoteRate) ? `${pair.quoteRate.toFixed(2)}%` : "—"}</strong></div></div><p>{pair.commentary}</p></div></details>)}
      {(view === "rates" ? banks : pairs).length === 0 && <p className={styles.empty}>No matches. Clear the search to show all {view === "rates" ? "banks" : "pairs"}.</p>}
    </div>
    <footer className={styles.footer}>{view === "rates" ? "Policy benchmarks · expand a bank for its source" : "Nominal policy-rate differences · expand for context"}</footer>
  </section>;
}

export function CompactCommodityFlows({ commodities, refreshFailed }: { commodities: CommodityFlow[]; refreshFailed?: boolean }) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const categories = useMemo(() => Array.from(new Set(commodities.map((item) => item.category))), [commodities]);
  const filter = query.trim().toLowerCase();
  const rows = commodities.filter((item) => (category === "All" || item.category === category) && `${item.name} ${item.symbol ?? ""} ${item.strategicChokepoint ?? ""}`.toLowerCase().includes(filter));
  return <section className={styles.monitor} aria-label="Commodity flow monitor">
    <div className={styles.toolbar}><select value={category} aria-label="Commodity category" onChange={(event) => setCategory(event.target.value)}><option value="All">All commodities</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select><SearchBox value={query} onChange={setQuery} label="Search commodities" /><span className={styles.count}>{rows.length}</span></div>
    <RefreshStatus failed={refreshFailed} />
    {(category !== "All" || query) && <div className={styles.filterState}><span>{category === "All" ? "Filtered" : category}</span><button type="button" onClick={() => { setCategory("All"); setQuery(""); }}>Clear filters <X size={11} /></button></div>}
    <div className={styles.list}>{rows.map((item) => <details className={styles.item} key={item.id}>
      <summary><div className={styles.identity}><div><strong>{item.name}</strong><span>{item.category}{item.unit ? ` · ${item.unit}` : ""}</span></div></div><div className={styles.numbers}><strong>{item.priceIndicator || "—"}</strong><Change value={item.change24h} /></div><ChevronDown size={12} className={styles.chevron} /></summary>
      <div className={styles.detail}>
        {item.strategicChokepoint && <p className={styles.chokepoint}><Anchor size={13} />{item.strategicChokepoint}</p>}
        <div className={styles.tradeColumns}>{[["Net exporters", item.netExporters], ["Net importers", item.netImporters]].map(([label, countries]) => <div key={label as string}><span className={styles.label}>{label as string}</span>{(countries as CommodityFlow["netExporters"]).map((country) => <p className={styles.country} key={country.country}><span>{country.flag} {country.country}</span><span>{country.share}</span></p>)}</div>)}</div>
        <p>{item.macroImpact}</p>
        {item.source && <p className={styles.source}>{item.source}{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Source for ${item.name}`}><ExternalLink size={12} /></a>}</p>}
      </div>
    </details>)}{rows.length === 0 && <p className={styles.empty}>No matching commodities.</p>}</div>
    <footer className={styles.footer}>Expand a commodity for trade flows and chokepoints</footer>
  </section>;
}
