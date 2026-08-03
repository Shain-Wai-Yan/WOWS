'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search as SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The query input for `/search`.
 *
 * A real form with a GET-shaped submit rather than a live-filtering input: the
 * point of this page is that a query is a URL you can link, share and reload,
 * so the address bar has to be the source of truth. The ⌘K palette is still
 * there for the fast path.
 */
const SearchForm = ({ initialQuery }: { initialQuery: string }) => {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = value.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  };

  return (
    <form onSubmit={onSubmit} className="flex gap-2">
      <div className="relative flex-1">
        <SearchIcon
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
          aria-hidden
        />
        <input
          type="search"
          name="q"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ticker or company name — AAPL, Siemens, 7203…"
          aria-label="Search stocks"
          className="h-11 w-full rounded-lg border border-hairline bg-surface-1 pl-9 pr-3 text-sm text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong"
        />
      </div>
      <Button
        type="submit"
        className="h-11 shrink-0 bg-yellow-500 px-5 text-sm font-bold text-ink hover:bg-yellow-400"
      >
        Search
      </Button>
    </form>
  );
};

export default SearchForm;
