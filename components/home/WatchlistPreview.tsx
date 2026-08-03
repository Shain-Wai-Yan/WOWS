import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import SymbolLogo from "@/components/SymbolLogo";
import { displaySymbol } from "@/lib/symbol-logo";
import { Button } from "@/components/ui/button";
import type { Mover } from "@/lib/markets/screener";

/**
 * What a signed-out visitor sees where the watchlist would be.
 *
 * `WatchlistTable` cannot be reused here even with sample rows: it filters
 * every row through `isWatched()` from `WatchlistProvider`, which is correct
 * (it makes removals optimistic) and which means a signed-out visitor would
 * watch all of them vanish and land on the empty state.
 *
 * So this shows the day's actual gainers instead of invented holdings. It is
 * live, it is genuinely worth looking at, and it is honest about being a
 * placeholder for something personal — a fabricated portfolio on a finance
 * product's front door would be exactly the wrong first impression.
 */

const money = (value: number) =>
    `$${value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: value < 1 ? 6 : 2,
    })}`;

const WatchlistPreview = ({ movers }: { movers: Mover[] }) => (
    <div className="panel">
        <div className="panel-head">
            <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface-2">
                    <Star className="h-4 w-4 text-accent-ink" aria-hidden />
                </span>
                <div className="min-w-0">
                    <h2 className="panel-title">Today&apos;s gainers</h2>
                    <p className="panel-subtitle">Sign in and this becomes your watchlist</p>
                </div>
            </div>
            <Button
                asChild
                className="hidden h-9 shrink-0 bg-yellow-500 px-4 text-xs font-bold text-ink hover:bg-yellow-400 sm:inline-flex"
            >
                <Link href="/sign-up">
                    Create an account
                    <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden />
                </Link>
            </Button>
        </div>

        {movers.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-gray-400 sm:px-6">
                Movers are unavailable right now — the market data provider may be rate
                limiting.
            </p>
        ) : (
            <ul className="divide-y divide-hairline">
                {movers.map((mover) => (
                    <li key={mover.symbol}>
                        <Link
                            href={`/stocks/${mover.symbol}`}
                            className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-tint-strong sm:px-5"
                        >
                            <SymbolLogo symbol={mover.symbol} size="sm" />

                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
                                    {displaySymbol(mover.symbol)}
                                </span>
                                <span className="block truncate text-[11px] leading-tight text-gray-500">
                                    {mover.name}
                                </span>
                            </span>

                            <span className="shrink-0 text-right">
                                <span className="tnum block text-sm font-medium text-gray-100">
                                    {money(mover.price)}
                                </span>
                                <span
                                    className={`tnum block text-xs font-semibold ${
                                        mover.changePercent >= 0 ? "text-green-400" : "text-red-400"
                                    }`}
                                >
                                    {mover.changePercent >= 0 ? "+" : ""}
                                    {mover.changePercent.toFixed(2)}%
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        )}

        {/* The header CTA is hidden below sm, where the panel head has no room
            for it, so it reappears here as a full-width row. */}
        <div className="border-t border-hairline p-3 sm:hidden">
            <Button
                asChild
                className="h-10 w-full bg-yellow-500 text-sm font-bold text-ink hover:bg-yellow-400"
            >
                <Link href="/sign-up">Create an account</Link>
            </Button>
        </div>
    </div>
);

export default WatchlistPreview;
