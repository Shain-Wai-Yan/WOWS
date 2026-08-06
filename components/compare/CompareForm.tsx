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
    <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface-1 p-3 shadow-elev-1 sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {symbols.map((symbol) => (
          <span
            key={symbol}
            className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface-2 py-1 pl-1 pr-1 text-sm font-semibold tracking-tight text-gray-100"
          >
            <SymbolLogo symbol={symbol} size="sm" />
            <span className="pl-0.5">{symbol}</span>
            <button
              type="button"
              onClick={() => navigate(symbols.filter((s) => s !== symbol))}
              aria-label={`Remove ${symbol}`}
              className="rounded-md p-1 text-gray-500 transition-colors hover:bg-tint-strong hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>

      <form onSubmit={add} className="flex shrink-0 gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={atLimit ? `Limit is ${max}` : "Add symbol"}
          disabled={atLimit}
          aria-label="Add a symbol to compare"
          autoComplete="off"
          spellCheck={false}
          className="h-9 w-full min-w-0 rounded-lg border border-hairline bg-surface-2 px-3 text-sm font-medium uppercase tracking-tight text-gray-100 outline-none transition-colors placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-gray-500 focus:border-hairline-strong disabled:opacity-50 sm:w-36"
        />
        <Button
          type="submit"
          disabled={atLimit || !draft.trim()}
          aria-label="Add symbol"
          className="h-9 shrink-0 bg-yellow-500 px-3 text-sm font-bold text-ink hover:bg-yellow-400 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
};

export default CompareForm;
