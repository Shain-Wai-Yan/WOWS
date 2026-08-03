# Paper Trading System — Technical Documentation & Feature Audit

**Module:** WOWS Stock Analyzer · Paper Trading
**Status:** Implemented, builds clean (Next.js 16 / TypeScript strict, type-checked & ESLint-clean)
**Access:** Authenticated users only (Better Auth session)
**Last updated:** 2026-06-29

This document is written for a technical reviewer. It describes the architecture, the
financial math, the data model, the public surface (server actions), the order lifecycle,
the full feature inventory, and the known limitations/assumptions.

---

## 1. Overview & Scope

A self-contained paper-trading (simulated brokerage) feature that lets a logged-in user
practice trading **stocks and crypto** with a virtual **$100,000** account using **real
live prices**. It supports market/limit/stop orders, long and short positions on a Reg-T
style margin account, fractional quantities, simulated commission & slippage, a performance
dashboard (equity curve, allocation, stats), a public leaderboard, and account reset.

It is a **simulation** — no real money, no real broker, no real order routing.

---

## 2. Architecture (layered)

| Layer | File(s) | Responsibility |
|---|---|---|
| Pure math engine | `lib/paper-trading/engine.ts` | Deterministic, I/O-free calculations: fills, average cost, P&L, valuation, buying power, margin, stats, triggers. Unit-testable. |
| Pricing | `lib/paper-trading/pricing.ts` | Live price/quote lookup (Yahoo v8 via existing `getStockQuote`); stock & crypto. |
| Persistence | `database/models/paperTrading.model.ts` | Mongoose models (account, positions, orders, trades, equity points). |
| Order engine (DB ops) | `lib/paper-trading/order-engine.ts` | All DB mutations keyed by `userId`; order placement/fill/cancel, evaluation of resting orders, margin liquidation, snapshot building, leaderboard. **No auth** (callers supply userId). |
| Server actions | `lib/actions/paperTrading.actions.ts` | Thin **session-gated** wrappers (`'use server'`). |
| Client state | `components/PaperTradingProvider.tsx` | React context: snapshot, optimistic actions, toasts, fill alerts, global order ticket. |
| UI | `app/(root)/trade/*`, `components/trade/*` | Dashboard, charts, ticket, tables. |
| Background jobs | `lib/inngest/functions.ts`, `app/api/inngest/route.ts` | Cron that fills resting orders & runs margin checks. |
| Shared types | `lib/paper-trading/types.ts` | Serializable DTOs shared client/server. |

**Design note:** the order engine is pure-by-userId and shared by both the server actions
(on-demand, while a user is active) and the Inngest cron (background), so order fills behave
identically regardless of trigger.

---

## 3. Financial Model & Formulas (the math to audit)

**Account type:** margin account. **Cost basis:** average cost. **Quantity:** signed
(negative = short), fractional allowed.

Configuration constants (`lib/paper-trading/engine.ts`):

| Constant | Value | Meaning |
|---|---|---|
| `STARTING_CASH` | 100,000 | Initial & reset balance |
| `INITIAL_MARGIN` | 0.50 | Reg-T initial requirement (50%) |
| `MAINTENANCE_MARGIN` | 0.25 | Maintenance requirement (25%) |
| `COMMISSION` | 1.00 | $ per filled order |
| `SLIPPAGE_BPS` | 5 | Adverse slippage (0.05%) |

**Fill price** (`computeFillPrice`)
- Market: `live × (1 + 0.0005)` for buys, `live × (1 − 0.0005)` for sells.
- Limit: fills at the limit price ± slippage.
- Stop: becomes a market order on trigger (live ± slippage).

**Applying a fill** (`applyFill`) — sign-aware, handles increase / reduce / close / flip:
- `cashDelta = −(signedDelta × fillPrice) − commission` (buy spends, sell/short receives).
- Increasing exposure → weighted-average `avgCost`; no realized P&L.
- Reducing/closing → realized P&L on the closed quantity; remaining `avgCost` unchanged.
- Flipping through zero → realize on the old quantity, open remainder at `fillPrice`.

**Realized P&L** (per closing fill)
- Long close: `(fill − avgCost) × closedQty`
- Short close: `(avgCost − fill) × closedQty`

**Valuation** (`valuePortfolio`)
- `longMV = Σ_{qty>0} qty × price`
- `shortMV = Σ_{qty<0} |qty| × price`
- `grossExposure = longMV + shortMV`
- **`equity (net liquidation) = cash + longMV − shortMV`**
- **`buyingPower = max(0, 2 × equity − grossExposure)`** (50% initial margin)
- `maintenanceRequirement = 0.25 × grossExposure`
- `marginCall = grossExposure > 0 AND equity < maintenanceRequirement`
- Per position: `unrealizedPnl = (price − avgCost) × quantity`; `unrealizedPnlPercent = unrealizedPnl / (|qty| × avgCost)`; `portfolioWeight = |marketValue| / grossExposure`; `dayChangePercent` from quote.
- `totalReturnPercent = (equity − startingCash) / startingCash × 100`

**Order admissibility** (`canAfford`)
- Only the *opening* portion of an order consumes buying power; pure reductions/closes are always allowed (commission never blocks a close).
- `openingNotional + commission ≤ buyingPower`.

**Trigger conditions** (`shouldFill`)
- Limit buy fills when `live ≤ limit`; limit sell when `live ≥ limit`.
- Stop buy fills when `live ≥ stop`; stop sell when `live ≤ stop`.

**Margin-call liquidation** (`runMarginCall`)
- While `marginCall`: liquidate the position with the largest unrealized loss at market; repeat (bounded loop) until `equity ≥ maintenanceRequirement` or no positions remain.

**Statistics** (`computeStats`)
- `realizedTotal = Σ realizedPnl`; `wins`/`losses` from non-zero closing trades; `winRate = wins/(wins+losses)`; `bestTrade`/`worstTrade`; `tradeCount`.

**Today's P&L** (`buildSnapshot`)
- `todayPnl = currentEquity − equityAtLastPointBeforeStartOfTodayUTC` (falls back to startingCash).

---

## 4. Data Model (`database/models/paperTrading.model.ts`)

| Collection | Key fields | Constraints |
|---|---|---|
| `PaperAccount` | `userId`, `cash`, `startingCash`, `resetCount`, `createdAt` | `userId` unique |
| `PaperPosition` | `userId`, `symbol`, `assetType`, `quantity` (signed/fractional), `avgCost`, `updatedAt` | unique `{userId, symbol}` |
| `PaperOrder` | `userId`, `symbol`, `assetType`, `side`, `type`, `quantity`, `limitPrice?`, `stopPrice?`, `timeInForce`, `status`, `filledPrice?`, `filledQty?`, `reason?`, `thesis?`, `createdAt`, `filledAt?` | index `{userId,status}` |
| `PaperTrade` | `userId`, `symbol`, `side`, `quantity`, `price`, `commission`, `realizedPnl`, `executedAt`, `note?` | execution facts immutable; `note` editable |
| `PaperEquityPoint` | `userId`, `equity`, `cash`, `timestamp`, `kind`, `day?` | unique `{userId,day}` where `kind:'daily'` |

**`PaperEquityPoint` is two series in one collection.** `intraday` rows are dense and
swept after 7 days; `daily` rows are one per user per UTC day, upserted in place and kept
indefinitely. The split is what makes max drawdown and the 1M/All chart ranges answerable —
the previous single series was capped at 500 rows per user, which at a one-minute sample is
about eight hours of history.

**`thesis` / `note` are the trade journal.** `thesis` is captured on the order ticket and
copied onto every `PaperTrade` the order produces, including fills that happen days later
on a resting order — by then the reasoning is gone, and when the cron is what filled it
there is nobody to ask. `note` is then editable from the History tab, because the most
useful thing you can say about a trade is often only obvious once it is closed. Both are
normalized and capped by the pure `normalizeNote` (500 code points) before they are stored.

Enums: `assetType ∈ {stock, crypto}`, `side ∈ {buy, sell}`, `type ∈ {market, limit, stop}`,
`timeInForce ∈ {day, gtc}`, `status ∈ {open, filled, cancelled, rejected}`.

---

## 5. Public Surface — Server Actions (`lib/actions/paperTrading.actions.ts`)

All resolve the Better Auth session first; unauthenticated calls return an unauthenticated
snapshot or `{ success:false, error:'Not authenticated' }`.

| Action | Signature | Notes |
|---|---|---|
| `getPortfolio()` | `→ PortfolioSnapshot` | Evaluates the user's resting orders **and** runs the margin call, then returns the snapshot. Both are explicit here because `evaluateUserOpenOrders` no longer runs margin itself. |
| `placeOrder(input)` | `→ ActionResult<PortfolioSnapshot>` | Market fills immediately; limit/stop persist as `open`. `input.thesis` is optional. |
| `cancelOrder(orderId)` | `→ ActionResult<PortfolioSnapshot>` | Cancels an open order owned by the user. |
| `annotateTrade(tradeId, note)` | `→ ActionResult<{ note? }>` | Writes or clears a trade's journal note. Returns the stored note, not a snapshot — re-quoting every held symbol to save a sentence of prose is waste, and the client patches the one row it edited. Deliberately does **not** `revalidatePath`, which would re-run the page and therefore `getPortfolio()`. |
| `exportTrades()` | `→ ActionResult<{ csv, filename }>` | The **full** history as CSV. Built from `exportTradesForUser`, not from `recentTrades` — the latter is capped at 50 server-side, so a client-side export would silently truncate. |
| `resetAccount()` | `→ ActionResult<PortfolioSnapshot>` | Wipes positions/orders/trades **and equity points**, restores $100k, increments `resetCount`, seeds a fresh origin point. |
| `getLivePrice(symbol, assetType)` | `→ number \| null` | Live price preview for the ticket. |
| `getLeaderboard()` | `→ LeaderboardEntry[]` | Ranks all accounts by total return %. |

`PortfolioSnapshot` = `{ authenticated, valuation, openOrders[], recentTrades[], equityCurve[], stats, drawdown, todayPnl, todayPnlPercent, recentlyFilledOrders[] }`.

`equityCurve` is downsampled to 600 points for transport; `drawdown` is computed over the
**full** stored series, because thinning first could drop the very trough that defines the
answer.

---

## 6. Order Lifecycle

1. **Place** (`placeOrderForUser`): validate symbol/quantity → fetch live price → value account for buying power → `canAfford` check.
   - **Market** → `computeFillPrice` → `executeFill` (updates cash, upserts/deletes position, appends a `PaperTrade`) → margin-call check → order saved as `filled`.
   - **Limit/Stop** → saved `open`; immediately re-evaluated in case already marketable.
2. **Rest & trigger** (`evaluateUserOpenOrders`): runs on portfolio load (active user) and every minute via the Inngest cron. For each open order: expire `day` orders from prior days; if `shouldFill`, re-value for buying power, fill or `reject`. The order's `thesis` is carried onto the resulting `PaperTrade`. **Does not run the margin call** — it used to, as its last line, behind an early return for "no open orders", which meant a leveraged buy-and-hold account was never checked at all.
3. **Liquidation** (`runMarginCall`): auto-closes losers if maintenance is breached; records the liquidation as a filled order with `reason: 'Margin call liquidation'`. Every caller invokes it explicitly and unconditionally.
4. **History**: every fill appends a `PaperTrade` (commission, realized P&L, and the thesis if one was written).

---

## 7. Background Job (Inngest)

`processPaperOrders` — cron `* * * * *` (every minute), `concurrency: { limit: 1 }`.
Registered in `app/api/inngest/route.ts`. (Requires the Inngest dev server locally;
resting orders also fill on portfolio load without it.)

One `step.run` loads the tick state and prices, then accounts are swept in **chunks of 25**,
then intraday equity points past retention are pruned in a single global delete. Step count
is `ceil(N/25)+2` rather than `N+1`, and because Inngest memoizes steps, a retry reuses the
same prices and the same `now`.

**Population** is every user with a position *or* a resting order — the set whose equity can
move, whose orders can fill, or who can be margin-called. It was previously users with
resting orders only, which is what made margin calls unreachable for buy-and-hold accounts.
Not every account either: `/trade` creates one for every visitor, and an account holding
nothing cannot change between ticks.

**Liquidation is gated behind `PAPER_MARGIN_LIQUIDATION=enabled`.** Unset, the sweep runs in
dry-run: it decides what it would sell and logs `[margin-call:dry-run]`, writing nothing.
Accounts have been invisibly protected by the bug above, possibly for weeks, so enforcing
and liquidating in the same release would fire a burst of forced sales with no warning.
Review one cycle of logs before flipping it.

`concurrency: { limit: 1 }` because margin liquidation is read-then-write with no claim on
the position document — unlike the alerts cron, which uses a conditional `findOneAndUpdate`.
Overlapping runs could otherwise double-liquidate. A proper claim is the real fix.

---

## 8. Feature Inventory (checklist for review)

### Trading mechanics
- [x] Virtual **$100,000** account, **auto-created** on first visit, **isolated per user**.
- [x] **Login-only** access (server actions verify session; logged-out users see a sign-in CTA).
- [x] Order types: **Market**, **Limit**, **Stop**.
- [x] Time-in-force: **GTC** and **Day** (day orders expire next UTC day).
- [x] **Long** and **short** selling.
- [x] **Margin account** (Reg-T): 50% initial, 25% maintenance, `buyingPower = 2×equity − grossExposure`.
- [x] **Automatic margin-call liquidation** when maintenance is breached.
- [x] **Fractional** quantities (and `$ amount → shares` sizing).
- [x] **Stocks + crypto** (crypto mapped to Yahoo `-USD`).
- [x] **Commission** ($1/order) and **slippage** (5 bps) simulation.
- [x] **Average-cost basis**, sign-aware **realized & unrealized P&L**, position **flipping** (long↔short).
- [x] **Cancel** open orders; **Reset** account to starting balance.
- [x] Background **fill engine** (cron) + on-demand fills while active.

### Visualization & analytics
- [x] **Equity curve** chart of account value over time (1D/1W/1M/All) with starting-cash baseline.
- [x] **Allocation donut** (holdings + cash) with % legend.
- [x] **Performance stats** (12 cells): realized P&L (**net of commission**), unrealized P&L, win rate, # trades, best/worst trade, **max drawdown**, **profit factor**, **avg win**, **avg loss**, **expectancy**, **commission paid**.
- [x] **Today's P&L** ($ and %) and **total return** ($ and %).
- [x] **Buying-power gauge** (used vs capacity).
- [x] **Positions table**: live price, day change %, market value, unrealized P&L (%), **% of portfolio**, **sortable** columns, short badges.
- [x] **Open orders** and **trade history** tables.
- [x] **Trade journal**: an optional "Why this trade?" on the ticket, carried onto the fill(s) and editable afterwards from History.
- [x] **CSV export** of the full history (RFC 4180 quoting, UTF-8 BOM so Excel on Windows reads it correctly), with the History tab stating that the list itself shows only the 50 most recent.

### UX / quality-of-life
- [x] Global **order ticket** dialog with live price preview, buy/sell, market/limit/stop, **Shares↔Dollars** toggle, **% of buying-power presets (25/50/75/Max)**, and a plain-English **confirmation line**.
- [x] **Trade button** on every stock detail page and on each **watchlist** row (and dashboard watchlist).
- [x] **Fill alerts** — toast when a limit/stop order fills, including background fills, deduped via `localStorage`.
- [x] **Plain-English metric tooltips** on equity, today's P&L, total return, cash, buying power.
- [x] **Public leaderboard** ranking users by total return %, current user highlighted.
- [x] **Margin-call banner**, optimistic updates, Sonner toasts, dark-theme responsive UI, route loading skeleton.

---

## 9. File Inventory

**New**
- `lib/paper-trading/engine.ts` — pure math
- `lib/paper-trading/pricing.ts` — live prices/quotes
- `lib/paper-trading/order-engine.ts` — DB operations & order lifecycle
- `lib/paper-trading/types.ts` — shared DTOs
- `database/models/paperTrading.model.ts` — Mongoose models
- `lib/actions/paperTrading.actions.ts` — session-gated server actions
- `components/PaperTradingProvider.tsx` — client context + fill alerts
- `components/trade/{TradeDashboard,OrderTicket,EquityCurve,AllocationDonut,PerformanceStats,TradeNote,TradeButton,format}.tsx/ts`
- `app/(root)/trade/{page,loading}.tsx`
- `lib/csv.ts` + `tests/csv.test.mts` — RFC 4180 writer, import-free so it is testable
- `tests/paper-trading-engine.test.mts` — the pure-engine suite
- `scripts/migrate-equity-points.mjs` — one-shot, idempotent; tags existing rows `intraday`, derives daily closes, then builds the partial unique index (in that order, or the index build fails on duplicates)

**Modified**
- `lib/constants.ts` (nav entry), `app/(root)/layout.tsx` (provider mount),
  `app/(root)/stocks/[symbol]/page.tsx` (Trade button), `components/WatchlistTable.tsx` (Trade button),
  `lib/inngest/functions.ts` + `app/api/inngest/route.ts` (cron).

---

## 10. Verification Performed

- `npm run build` passes with **TypeScript type-checking enabled** (`ignoreBuildErrors: false`); all routes incl. `/trade` compile.
- `npx eslint` clean on all new/changed files (0 errors).
- `npm test` — `tests/paper-trading-engine.test.mts` covers average cost & cash, realized P&L (long & short), long→short **flip**, equity & buying-power formulas, order triggers, `canAfford` (incl. closing at zero buying power), `computeStats`, `computeDrawdown`, `shouldRecordEquityPoint`, `utcDayKey`, `todayPnl` and `normalizeNote`. A real bug (commission blocking a close at zero buying power) was found this way and fixed.
- `annotateTradeForUser` exercised against a live Mongo under synthetic userIds: ownership scoping (another user's `tradeId` matches nothing and leaves their row untouched), a malformed id reporting not-found rather than throwing a CastError, over-length input capped rather than rejected by the schema, and clearing `$unset`ting the field rather than storing `''`.
- `exportTradesForUser` + `toCsv` exercised the same way over 60 synthetic trades: all 60 returned (not 50), oldest-first, and a note containing a comma, a double quote *and* a newline parsed back byte-for-byte through an independent RFC 4180 reader — 61 records, 8 columns each, with the embedded newline not becoming a row break.
- The equity-point migration ran against production: 38 rows tagged `intraday`, 10 daily closes derived, 0 duplicate `(userId, day)` pairs, indexes verified.

**Not verified end to end:** the ticket → resting order → cron fill → History path for a
journal note, and live margin liquidation. Both need a signed-in account with a leveraged
position, and sign-up is invite-gated. The margin path is why liquidation ships in dry-run.

---

## 11. Known Limitations & Assumptions (for the reviewer)

These are intentional simplifications of a teaching simulator — flagged for transparency:

1. **Prices** come from free Yahoo endpoints (last trade/quote), not a live order book. No bid/ask spread modelling beyond fixed slippage, **no partial fills**, no real liquidity/market-impact.
2. **Resting-order fills** are evaluated on the ~1-minute cron or on page load — **not tick-by-tick**. A price that gaps through a limit/stop fills at the trigger ± slippage, not at the gap price.
3. **Costs**: flat $1 commission and fixed 5 bps slippage. **No** margin interest, short-borrow fees, dividends, splits, or other corporate actions.
4. **Margin/liquidation** is simplified: single-pass "largest-loser-first" liquidation, evaluated between cron runs (not continuously). Short P&L uses average cost. **Currently shipping in dry-run** — see §7.
5. **Today's P&L** measures from the previous UTC day's stored `daily` close, falling back to the opening balance only for an account that has never had one. A brand-new account therefore reports its lifetime change on day one, which is also the correct answer for it.
6. **Crypto** universe is limited to symbols Yahoo resolves as `<BASE>-USD`.
7. **Concurrency**: order processing is not wrapped in DB transactions/locks. Rapid concurrent orders from the *same* user could theoretically race. Acceptable for single-user paper use; would need optimistic locking/transactions for high concurrency.
8. **Leaderboard** values every account's positions on each call (external quote fetches scale with total open symbols) — fine at current scale; should be cached/snapshotted for large user counts.
9. **`engine.ts` is covered by `tests/paper-trading-engine.test.mts`** (`npm test`). `order-engine.ts` is not — it talks to Mongo, and there is no integration harness. Note that the test runner is `node --experimental-strip-types`, which **cannot resolve the `@/` alias**: any new pure function must live in an import-free module such as `engine.ts` or it cannot be tested at all.
10. **No equity curve accrues between trades in local dev** unless the Inngest dev server is running. `buildSnapshot` deliberately no longer writes a point — reading a page is not a state change, and doing it on every load was the single largest source of point spam.

---

## 12. Suggested Follow-ups (optional)

- Claim the position document before liquidating, so `concurrency: { limit: 1 }` stops being the only thing preventing a double-liquidation.
- Add margin interest / short-borrow fees for realism.
- WebSocket or shorter-interval price refresh for the open dashboard.
- Per-symbol circuit-breaker/caching on the leaderboard valuation path.
- Integration tests for `order-engine.ts` against a throwaway Mongo.
- Pagination or a date filter on the History tab, so the 50-row cap stops being something the export has to compensate for.
