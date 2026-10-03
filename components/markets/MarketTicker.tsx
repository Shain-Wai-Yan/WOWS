'use client';

import TradingViewWidget from "@/components/TradingViewWidget";
import useIsCompactViewport from "@/hooks/useIsCompactViewport";
import { STATIC_TICKER_CONFIG } from "@/lib/constants";

/**
 * The four headline quotes — S&P 500, Nasdaq 100, Bitcoin, Gold — used under
 * the landing hero and at the top of the dashboard.
 *
 * TradingView's `tickers` widget lays its symbols out in one horizontal strip
 * and does not wrap. That is right on a desktop and useless on a phone, where
 * the strip is narrower than two of its own items: it silently drops to showing
 * S&P 500 alone and the other three never appear. Anyone on a phone was getting
 * a quarter of the widget with no way to reach the rest.
 *
 * So the widths get different arrangements of the same widget — one strip of
 * four above `sm`, four strips of one in a 2×2 below it. Using the same widget
 * at both sizes rather than swapping in `single-quote` is what keeps the names
 * consistent: `single-quote` ignores a title and prints the underlying contract,
 * so "Nasdaq 100" on a desktop became "NAS100 · US 100 CASH CFD" on a phone.
 *
 * Chosen at runtime rather than with `hidden sm:block`, and that distinction is
 * the whole reason this is a client component. CSS would hide one arrangement
 * while still mounting it, and every one of these is an iframe holding a
 * websocket — a desktop would quietly pay for five live connections to show one
 * strip.
 */

const SCRIPT_BASE = "https://s3.tradingview.com/external-embedding/embed-widget-";

/** One quote card in the 2×2. Tall enough for the price and the change row. */
const CARD_HEIGHT = 84;

const MarketTicker = () => {
    const compact = useIsCompactViewport();

    // Unknown on the server and the first client render. The placeholder is
    // sized per breakpoint in CSS so whichever branch lands next drops into a
    // box the right height and nothing below it moves.
    if (compact === null) {
        return (
            <div
                className="h-[180px] rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:h-[76px] sm:rounded-2xl"
                aria-hidden
            />
        );
    }

    if (compact) {
        return (
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {STATIC_TICKER_CONFIG.symbols.map((symbol) => (
                    <div
                        key={symbol.proName}
                        className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1"
                    >
                        {/* One symbol per strip rather than the `single-quote`
                            widget, which ignores a title and prints the raw
                            contract instead — "NAS100 · US 100 CASH CFD" where
                            the desktop says "Nasdaq 100". Same widget as the
                            desktop strip means the same names on both. */}
                        <TradingViewWidget
                            scriptUrl={`${SCRIPT_BASE}tickers.js`}
                            config={{ ...STATIC_TICKER_CONFIG, symbols: [symbol] }}
                            height={CARD_HEIGHT}
                            hideAttribution
                        />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
            <TradingViewWidget
                scriptUrl={`${SCRIPT_BASE}tickers.js`}
                config={STATIC_TICKER_CONFIG}
                height={76}
            />
        </div>
    );
};

export default MarketTicker;
