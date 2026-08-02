'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Symbol picker for `/compare`.
 *
 * Writes to the query string rather than holding state, so a comparison is a
 * URL you can share — which is most of the point of having this as a page
 * instead of a widget.
 */
const CompareForm = ({ symbols, max }: { symbols: string[]; max: number }) => {
  const router = useRouter();
  const [draft, setDraft] = useState("");

  const navigate = (next: string[]) => {
    const unique = Array.from(new Set(next.map((s) => s.trim().toUpperCase()).filter(Boolean)));
    router.push(unique.length ? `/compare?symbols=${unique.join(",")}` : "/compare");
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const value = draft.trim().toUpperCase();
    if (!value) return;
    if (symbols.length >= max) return;

    navigate([...symbols, value]);
    setDraft("");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {symbols.map((symbol) => (
          <span
            key={symbol}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-2 py-1.5 pl-3 pr-1.5 text-sm font-medium text-gray-100"
          >
            {symbol}
            <button
              type="button"
              onClick={() => navigate(symbols.filter((s) => s !== symbol))}
              aria-label={`Remove ${symbol}`}
              className="rounded p-0.5 text-gray-500 transition-colors hover:bg-tint-strong hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>

      <form onSubmit={add} className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={symbols.length >= max ? `Up to ${max} symbols` : "Add a symbol — MSFT"}
          disabled={symbols.length >= max}
          aria-label="Add a symbol to compare"
          autoComplete="off"
          className="h-10 w-full max-w-xs rounded-lg border border-hairline bg-surface-1 px-3 text-sm text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong disabled:opacity-50"
        />
        <Button
          type="submit"
          disabled={symbols.length >= max || !draft.trim()}
          className="h-10 shrink-0 bg-yellow-500 px-4 text-sm font-bold text-ink hover:bg-yellow-400"
        >
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </form>
    </div>
  );
};

export default CompareForm;
