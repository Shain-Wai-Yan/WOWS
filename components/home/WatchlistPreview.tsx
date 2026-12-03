import Link from "next/link";
import { ArrowRight, Star, PanelRightClose } from "lucide-react";
import SymbolLogo from "@/components/SymbolLogo";
import { displaySymbol } from "@/lib/symbol-logo";
import { Button } from "@/components/ui/button";
import type { Mover } from "@/lib/markets/screener";

/**
 * Compact public replacement for the authenticated watchlist.
 *
 * It deliberately shares the workstation's dense table rhythm, while the
 * parent grid stretches it to the exact height of the Advanced Chart.
 */
const money = (value: number) =>
    `$${value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: value < 1 ? 6 : 2,
    })}`;

interface WatchlistPreviewProps {
    movers: Mover[];
    onSelectSymbol?: (symbol: string) => void;
    activeSymbol?: string;
    onTogglePanel?: () => void;
    className?: string;
}

const WatchlistPreview = ({
    movers,
    onSelectSymbol,
    activeSymbol,
    onTogglePanel,
    className = "",
}: WatchlistPreviewProps) => {
    const topGainers = movers.slice(0, 10);

    return (
        <section className={`relative flex h-full flex-col min-h-0 flex-1 neu-well overflow-hidden rounded-xl sm:rounded-2xl ${className}`}>
            <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] px-3">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="neu-inset-sm h-5 w-1.5 rounded-full bg-brand-400/80 shrink-0 block" aria-hidden="true" />
                    <Star className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
                    <h2 className="truncate text-xs font-bold tracking-tight text-gray-100">
                        Top Gainers
                    </h2>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <Button
                        asChild
                        className="h-7 shrink-0 gap-1 neu-btn bg-yellow-500 px-2.5 text-[10px] font-bold text-ink rounded-lg hover:bg-yellow-400"
                    >
                        <Link href="/sign-up">
                            Sign up
                            <ArrowRight className="h-3 w-3" aria-hidden />
                        </Link>
                    </Button>
                    {onTogglePanel && (
                        <button
                            type="button"
                            onClick={onTogglePanel}
                            title="Hide watchlist tools"
                            aria-label="Hide watchlist tools"
                            className="neu-btn tap-target flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:text-accent-ink transition-all"
                        >
                            <PanelRightClose className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </header>

            <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_88px_72px] items-center border-b border-[var(--neu-rim-dark)] bg-[var(--neu-surface-sunken)] px-3 py-1.5 text-[10px] font-medium uppercase tracking-widest text-zinc-500">
                <div>Symbol</div>
                <div className="text-right">Last</div>
                <div className="text-right">Chg%</div>
            </div>

            {topGainers.length === 0 ? (
                <p className="flex flex-1 items-center justify-center px-4 py-10 text-center text-xs text-gray-400">
                    Gainers are unavailable right now.
                </p>
            ) : (
                <ul className="flex min-h-0 flex-1 flex-col divide-y divide-[var(--neu-rim-dark)]/50 overflow-y-auto scrollbar-thin">
                    {topGainers.map((mover) => {
                        const isSelected = activeSymbol && mover.symbol.toUpperCase() === activeSymbol.toUpperCase();
                        return (
                            <li key={mover.symbol} className="flex min-h-14 flex-1">
                                {onSelectSymbol ? (
                                    <button
                                        type="button"
                                        onClick={() => onSelectSymbol(mover.symbol)}
                                        title={mover.name}
                                        className={`group grid w-full grid-cols-[minmax(0,1fr)_88px_72px] items-center gap-0 px-3 transition-all text-left ${
                                            isSelected
                                                ? "neu-inset-sm border-l-3 border-brand-400 text-gray-100"
                                                : "hover:bg-[var(--neu-surface-raised)]/40"
                                        }`}
                                    >
                                        <span className="flex min-w-0 items-center gap-3 pr-1">
                                            <SymbolLogo symbol={mover.symbol} type="stock" size="lg" eager />
                                            <span className={`min-w-0 truncate text-base font-bold tracking-tight transition-colors ${
                                                isSelected ? "text-accent-ink" : "text-gray-300 group-hover:text-accent-ink"
                                            }`}>
                                                {displaySymbol(mover.symbol)}
                                            </span>
                                        </span>
                                        <span className="tnum text-right text-sm font-medium text-gray-100">
                                            {money(mover.price).replace("$", "")}
                                        </span>
                                        <span className={`tnum text-right text-sm font-semibold ${
                                            mover.changePercent >= 0 ? "text-emerald-500 dark:text-emerald-400" : "text-rose-500 dark:text-rose-400"
                                        }`}>
                                            {mover.changePercent >= 0 ? "+" : ""}
                                            {mover.changePercent.toFixed(2)}%
                                        </span>
                                    </button>
                                ) : (
                                    <Link
                                        href={`/stocks/${mover.symbol}`}
                                        prefetch={false}
                                        title={mover.name}
                                        className="group grid w-full grid-cols-[minmax(0,1fr)_88px_72px] items-center gap-0 px-3 transition-colors hover:bg-tint-strong"
                                    >
                                        <span className="flex min-w-0 items-center gap-3 pr-1">
                                            <SymbolLogo symbol={mover.symbol} type="stock" size="lg" eager />
                                            <span className="min-w-0 truncate text-base font-bold tracking-tight text-gray-300 transition-colors group-hover:text-accent-ink">
                                                {displaySymbol(mover.symbol)}
                                            </span>
                                        </span>
                                        <span className="tnum text-right text-sm font-medium text-gray-100">
                                            {money(mover.price).replace("$", "")}
                                        </span>
                                        <span className={`tnum text-right text-sm font-semibold ${
                                            mover.changePercent >= 0 ? "text-emerald-500 dark:text-emerald-400" : "text-rose-500 dark:text-rose-400"
                                        }`}>
                                            {mover.changePercent >= 0 ? "+" : ""}
                                            {mover.changePercent.toFixed(2)}%
                                        </span>
                                    </Link>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            <footer className="flex shrink-0 items-center justify-between border-t border-[var(--neu-rim-dark)] bg-[var(--neu-surface-sunken)] px-3 py-2">
                <span className="truncate text-[10px] text-zinc-500">Sign in to build your watchlist</span>
                <Link href="/sign-in" className="ml-2 shrink-0 text-[10px] font-semibold text-accent-ink hover:underline">
                    Sign in
                </Link>
            </footer>
        </section>
    );
};

export default WatchlistPreview;
