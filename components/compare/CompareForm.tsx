'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import SymbolLogo from "@/components/SymbolLogo";
import { pairSlugFor } from "@/lib/seo/compare-pairs";

/**
 * Symbol picker for `/compare` and `/compare/[pair]` alike.
 *
 * Writes to a URL rather than holding state, so a comparison is a link you
 * can share — which is most of the point of having this as a page instead of
 * a widget. Two or more symbols navigate to the pretty, indexable
 * `/compare/aapl-vs-msft` path directly; a single symbol has no "vs" to be
 * indexable, so that case keeps the query-string form.
 */
const CompareForm = ({ symbols, max }: { symbols: string[]; max: number }) => {
  const router = useRouter();
  const [draft, setDraft] = useState("");

  const navigate = (next: string[]) => {
    const unique = Array.from(new Set(next.map((s) => s.trim().toUpperCase()).filter(Boolean)));
    if (unique.length >= 2) {
      router.push(`/compare/${pairSlugFor(unique)}`);
    } else if (unique.length === 1) {
      router.push(`/compare?symbols=${unique[0]}`);
    } else {
      router.push("/compare");
    }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const value = draft.trim().toUpperCase();
    if (!value) return;
    if (symbols.length >= max) return;

    navigate([...symbols, value]);
    setDraft("");
  };

  const atLimit = symbols.length >= max;

  return (
    <div className="neu-card flex flex-col gap-3 rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 sm:p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 mr-1 text-[11px] font-bold uppercase tracking-wider text-text-muted shrink-0">
          <span>Comparing</span>
          <span className="neu-pill-inset px-1.5 py-0.5 rounded-md font-mono text-[10px] text-accent-ink border border-[var(--neu-rim-dark)]">
            {symbols.length}/{max}
          </span>
        </div>
        {symbols.map((symbol) => (
          <span
            key={symbol}
            className="neu-pill-inset inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--neu-rim-dark)] py-1 pl-1.5 pr-1 text-xs sm:text-sm font-bold font-mono text-text-primary shadow-inner"
          >
            <SymbolLogo symbol={symbol} size="sm" />
            <span className="tracking-tight">{symbol}</span>
            <button
              type="button"
              onClick={() => navigate(symbols.filter((s) => s !== symbol))}
              aria-label={`Remove ${symbol}`}
              className="neu-btn flex h-6 w-6 sm:h-5 sm:w-5 items-center justify-center rounded-lg border border-[var(--neu-rim-dark)] text-text-muted hover:text-red-400 hover:border-red-500/30 transition-all cursor-pointer touch-manipulation"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>

      <form onSubmit={add} className="flex shrink-0 items-center gap-2 w-full sm:w-auto">
        <div className="relative flex-1 sm:w-48">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={atLimit ? `Limit is ${max}` : "Add ticker (e.g. NVDA)"}
            disabled={atLimit}
            aria-label="Add a symbol to compare"
            autoComplete="off"
            spellCheck={false}
            className="h-10 sm:h-9 w-full neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] bg-[var(--neu-bg)] px-3 text-xs font-mono font-bold uppercase tracking-wider text-text-primary placeholder:font-sans placeholder:normal-case placeholder:text-text-muted placeholder:font-medium placeholder:text-[11px] focus:border-amber-500/40 outline-none transition-all disabled:opacity-50"
          />
        </div>
        <button
          type="submit"
          disabled={atLimit || !draft.trim()}
          aria-label="Add symbol"
          className="neu-btn flex h-10 sm:h-9 px-4 sm:px-3.5 items-center justify-center gap-1.5 rounded-xl border border-[var(--neu-rim-dark)] bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 hover:text-amber-400 font-bold text-xs transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs cursor-pointer shrink-0 touch-manipulation"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>
    </div>
  );
};

export default CompareForm;
