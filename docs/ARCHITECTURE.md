# WOWS — Technical Architecture

A reference description of how the application is built: stack, structure, subsystems, data flow, and the notable design decisions. Scope is the application architecture only — no product/marketing framing.

---

## 1. Overview

WOWS is a full-stack **Next.js 16 (App Router)** application written in **TypeScript (strict)**. It is server-rendered with React Server Components, uses **Server Actions** as its primary write path, and exposes a set of **Route Handlers** (`app/api/*`) for the browser-side charting library and other client fetches. Persistence is **MongoDB via Mongoose**; auth is **Better Auth**; scheduled/background work runs on **Inngest**; transactional email uses **Nodemailer**.

The app is organized around a handful of largely independent subsystems that share the same auth, database, and market-data plumbing:

- **Market analysis surface** — dashboards, watchlists, news, stock detail pages.
- **Charting** — a self-hosted **TradingView Advanced Charts** library backed by a custom **UDF datafeed** implemented as Route Handlers.
- **AI Analyst** — a streaming chat endpoint with multi-provider model failover and portfolio/news context injection.
- **Paper trading** — a layered, deterministic trading engine with its own persistence and a background fill/margin worker.
- **Background jobs** — Inngest functions for order processing and lifecycle email.

---

## 2. Tech stack

| Concern | Choice |
|---|---|
| Framework / runtime | Next.js 16 (App Router, Turbopack), React 19, Node |
| Language | TypeScript (strict; `ignoreBuildErrors: false`) |
| UI | Tailwind CSS v4, shadcn/Radix UI primitives, Framer Motion, Recharts, Sonner (toasts) |
| Auth | Better Auth (email/password) + MongoDB adapter, cookie sessions |
| Database | MongoDB + Mongoose (ODM) |
| Background jobs / cron | Inngest |
| Email | Nodemailer |
| Charting | Self-hosted TradingView Advanced Charts library + custom UDF datafeed |
| Market data | Finnhub + Yahoo Finance endpoints (multi-provider abstraction) |
| AI | Google Gemini (primary) + Groq (fallback), streaming |
| Validation / forms | Zod, React Hook Form |

---

## 3. Directory layout (relevant parts)

```
app/
  (auth)/                 # sign-in / sign-up routes + layout
  (root)/                 # app shell (force-dynamic layout; public + private routes)
    page.tsx              # landing page when signed out, dashboard when signed in
    markets/              # movers & screener
    crypto-dashboard/
    calendar/             # economic + earnings calendar
    compare/              # multi-symbol comparison
    search/               # full-page search results
    trade/                # paper trading dashboard
    ai-analyst/
    alerts/               # price alerts
    watchlist/
    settings/             # profile, email prefs, password, delete account
    unsubscribe/          # signed, session-free digest opt-out
    stocks/[symbol]/      # stock detail (chart, news, trade/alert/watchlist buttons)
    blogs/
    (legal)/              # terms, privacy, disclaimer
  api/
    auth/[...all]/        # Better Auth handler
    inngest/              # Inngest serve() endpoint
    ai-analyst/           # streaming AI chat endpoint
    markets/movers/       # Yahoo predefined screeners, cached
    news/  blogs/
    tradingview/          # UDF datafeed: config, symbols, history, search, quote, time
  layout.tsx  sitemap.ts  robots.ts

components/
  trade/                  # paper-trading UI (dashboard, ticket, charts, tables)
  ui/                     # shadcn primitives
  forms/                  # input/select/country fields
  *.tsx                   # Header, AIAnalyst, AdvancedChart, Watchlist*, News*, etc.
  WatchlistProvider.tsx   # client context
  PaperTradingProvider.tsx# client context

lib/
  actions/                # 'use server' server actions (auth, user, watchlist, finnhub, paperTrading)
  paper-trading/          # engine, pricing, order-engine, types
  inngest/                # client, functions, prompts
  better-auth/auth.ts     # getAuth() singleton
  nodemailer/             # transport + templates
  datafeeds/udf/          # TradingView's official UDF adapter (vendored)
  charting-library-loader.ts, udf-datafeed.ts, constants.ts, utils.ts

database/
  mongoose.ts             # cached connection singleton
  models/                 # watchlist.model.ts, paperTrading.model.ts

proxy.ts                  # route-level auth gate (project root)
public/charting_library/  # self-hosted TradingView Advanced Charts assets
```

**Route groups:** `(auth)` and `(root)` are Next.js route groups (parentheses = no URL segment). The `(root)` layout is the authenticated app shell.

---

## 4. Rendering & runtime model

- **App Router with Server Components by default.** Interactive pieces are Client Components (`'use client'`), notably the two context providers, the charting components, and the trade UI.
- The **`(root)` layout is `export const dynamic = 'force-dynamic'`** — it resolves the Better Auth session and the user's watchlist symbols on every request (SSR), then mounts the client providers with that initial state.
- **Server Actions (`'use server'`) are the primary write/read path** for app data (auth, watchlist, paper trading). They run on the server, resolve the session, and talk to Mongo directly — no separate REST layer for these.
- **Route Handlers (`app/api/*`)** exist where a non-Action HTTP surface is required: the TradingView library's UDF calls, the streaming AI endpoint, Better Auth, Inngest's `serve()`, and a few JSON fetches (news, blogs).

---

## 5. Authentication & authorization

- **Library:** Better Auth with the **MongoDB adapter**, email/password enabled (`minPasswordLength: 8`, `autoSignIn: true`, email verification off), `nextCookies()` plugin for cookie handling. Handler mounted at `app/api/auth/[...all]/route.ts`.
- **Singleton:** `lib/better-auth/auth.ts` exposes `getAuth()` which lazily constructs the Better Auth instance once, after ensuring the Mongo connection, and reuses it (module-level `authInstance`).
- **Server-side session:** resolved via `auth.api.getSession({ headers: await headers() })` in the `(root)` layout and inside server actions.
- **Route gate:** `proxy.ts` (Next 16's middleware convention) checks the Better Auth session cookie. Public routes (`/`, `/markets`, `/crypto-dashboard`, `/calendar`, `/compare`, `/search`, `/stocks/*`, `/blogs`, `/unsubscribe`, and the legal pages) pass through; other matched routes redirect to `/sign-in` when unauthenticated. The matcher excludes `api`, Next static assets, favicon, and the auth pages.
- **Two-layer auth:** middleware provides coarse route protection; server actions independently re-check the session before any mutation (defense in depth — actions never trust the middleware alone).
- **Custom user fields:** `country`, `investmentGoals`, `riskTolerance`, `preferredIndustry` and `dailyDigestOptOut` are declared as Better Auth `additionalFields` in `lib/better-auth/auth.ts`, which is what allows `signUpEmail` to persist them and the settings page to read them back. All are optional — accounts predating the declaration carry none of them, so every read must tolerate `undefined`. The instance is constructed through a named `createAuth` factory so its type is inferred from those exact options; annotating the cached instance as `ReturnType<typeof betterAuth>` widens the type and `signUpEmail` then rejects the additional fields.
- **Sign-up specifics:** `signUpWithEmail` gates registration behind an invitation code (`process.env.SHAIN_STUDIO_INVITATION_CODE`) and passes the profile fields through to be persisted alongside the account. It emits an `app/user.created` Inngest event for the welcome-email workflow.
- **Account deletion:** `deleteAccount` (`lib/actions/profile.actions.ts`) cascades across every `userId`-keyed collection — watchlist, alerts, and all five paper-trading collections — before removing Better Auth's own `user`, `session` and `account` documents. Better Auth deletes only the latter; orphaned paper-trading rows would otherwise keep being processed by the per-minute cron indefinitely.

---

## 6. Data layer & external providers

### 6.1 Database connection
`database/mongoose.ts` implements the standard Next.js **cached global connection** pattern: a `global.mongooseCache` holding `{ conn, promise }` so hot reloads and serverless invocations reuse one connection. `connectToDatabase()` fails fast (`serverSelectionTimeoutMS: 5000`, `bufferCommands: false`) and throws if `MONGODB_URI` is unset.

### 6.2 Market-data abstraction
Market data is **multi-provider**, normalized behind server code rather than hitting providers from the client:

- **Finnhub** — search, news, quotes (`lib/actions/finnhub.actions.ts`: `getNews`, `searchStocks`, `getStockQuote`).
- **Yahoo Finance** — used both as a search/quote source and as the pricing source for the trading engine (`query1.finance.yahoo.com/v8/finance/chart`, `/v1/finance/search`).
- The **history** route additionally carries resolution mappings for **Polygon** and **Binance** styles, i.e. the datafeed is written to normalize multiple candle providers to one shape.

`lib/actions/finnhub.actions.ts` wraps fetches with a small `fetchJSON` helper (optional `revalidate`) and uses React `cache()` for `searchStocks`.

---

## 7. Charting subsystem (TradingView Advanced Charts + UDF datafeed)

The app **self-hosts the TradingView Advanced Charts library** (the licensed, self-hosted charting product — not the public embed widget). Assets live in `public/charting_library/` (`charting_library.standalone.js`, `.esm.js`, `.cjs.js`, `.d.ts`).

- **Loader:** `lib/charting-library-loader.ts` injects `/charting_library/charting_library.standalone.js` at most once per page session and resolves when `window.TradingView` is available, so multiple chart components can share a single load.
- **Datafeed:** the library is fed by a **UDF (Universal Data Feed) datafeed**. `lib/datafeeds/udf/` is TradingView's official UDF adapter (vendored), and the UDF HTTP endpoints are implemented locally as Route Handlers under `app/api/tradingview/`:

| Endpoint | Role in the UDF protocol |
|---|---|
| `config` | Advertises capabilities: `supported_resolutions` (`1,5,15,30,60,D,W,M`), supported features. |
| `symbols` | Symbol resolution / metadata; maps exchanges to provider suffixes. |
| `history` | OHLCV bars for a symbol + resolution; normalizes across providers (Finnhub/Yahoo/Polygon/Binance resolution maps). |
| `search` | Symbol search; queries **both** Finnhub and Yahoo and merges results. |
| `quote` | Snapshot quotes (Yahoo `v8/finance/chart`), used for quote pulses. |
| `time` | Server time (UDF server-time endpoint). |

- **Caching:** `symbols`/`quote` responses set `Cache-Control` and there is in-memory caching of symbol lookups to reduce provider calls.
- **Effect:** the browser talks only to same-origin `/api/tradingview/*`; provider keys and provider-specific quirks stay server-side.

There are also lighter-weight TradingView **embed widgets** (`components/TradingViewWidget.tsx`, `hooks/useTradingViewWidget.tsx`) used for non-interactive overview strips, separate from the full Advanced Charts integration.

---

## 8. AI Analyst subsystem

Endpoint: `app/api/ai-analyst/route.ts` (streaming Route Handler).

- **Providers & failover:** the request names a model; the handler builds an **ordered provider list** and tries them in turn. If the model id starts with `gemini`, order is Gemini → Groq; otherwise Groq → Gemini. Each provider supports **multiple API keys** (read from env, e.g. `GOOGLE_API_KEYS`, `GROQ_API_KEYS`) for key rotation. This gives resilience to a single provider/key outage or rate limit.
- **Model routing:** Gemini calls `generativelanguage.googleapis.com/.../:streamGenerateContent`, choosing a model id from the requested tier (`...pro` → a `gemini-3` preview with a thinking config, else `gemini-2.5-flash-lite`). Groq calls the OpenAI-compatible `api.groq.com/openai/v1/chat/completions` with an open-weights model.
- **Streaming:** responses are streamed back to the client; the handler tracks the active provider so a mid-stream fallback is handled coherently.
- **Auth:** a `getSessionUserId()` gate returning **401**, before the body is even parsed. `proxy.ts` excludes `/api` and nothing else checked, so an unauthenticated POST previously reached the providers and spent a key. The page is separately gated; this closes direct requests and the stale-cookie case.
- **Context injection:** when context is requested, the handler fetches the user's **paper portfolio**, **watchlist** (`getWatchlistItems`) and **recent news** in parallel and prepends a **system message** containing that data. The system message is placed first to keep context anchored, and each source is caught independently so a news outage costs the answer its headlines rather than its portfolio.
- **The portfolio block is read-only by construction.** It reads `PaperAccountModel` + `PaperPositionModel` and values them with the pure `valuePortfolio`, and deliberately does *not* call `getPortfolio()` — that action fills resting orders and can liquidate positions, so routing it through here would mean asking a question could place a trade. Per-position **portfolio weight** is the field that matters: it is what turns "you hold Tesla" into "you already have 35% of your book in Tesla".
- **Message shaping:** provider-specific transforms (Gemini `role: 'user' | 'model'` with `parts`; Groq OpenAI-style `role/content`). Note that the Gemini branch maps every non-user role to `'model'`, so the system message becomes a pseudo-model turn rather than a `systemInstruction` — anything added to the context block grows that turn, which is why it is kept compact.
- **Persistence:** conversations are saved per completed turn to `Conversation` (`lib/actions/conversations.actions.ts`), listed in the sidebar's third tab, and reloadable. Messages are **embedded** in the conversation document — they are only ever read as a whole thread, never queried across threads — which is safe only because `boundMessages` caps the array first. Titles are derived once from the first user message and never rewritten; a title that shifted as the thread grew would make the sidebar unrecognisable. `streamResponse` **returns** the completed turn rather than having the caller read it back out of state, because the streaming loop mutates the last message object in place inside a `setState` updater and persistence must not depend on that quirk holding.

---

## 9. Paper-trading subsystem

A self-contained simulated brokerage. The defining design choice is a **pure, I/O-free math engine** separated from all persistence, so the same logic runs identically on-demand (server action, active user) and in the background (cron). Layers:

| Layer | File | Responsibility |
|---|---|---|
| Pure engine | `lib/paper-trading/engine.ts` | Deterministic calculations: fill price, average-cost application, realized/unrealized P&L, valuation, buying power, margin, stats, trigger conditions. No I/O — unit-testable. |
| Pricing | `lib/paper-trading/pricing.ts` | Live execution prices/quotes via `getStockQuote` (stocks & crypto; crypto mapped to Yahoo `-USD`). |
| Persistence | `database/models/paperTrading.model.ts` | Mongoose models (account, positions, orders, trades, equity points). |
| Order engine | `lib/paper-trading/order-engine.ts` | All DB mutations keyed by `userId`: place/fill/cancel, evaluate resting orders, margin liquidation, snapshot building, leaderboard. **No auth** — callers pass `userId`. |
| Server actions | `lib/actions/paperTrading.actions.ts` | Thin `'use server'` wrappers that resolve the session, then call the order engine with the resolved `userId`. |
| Client state | `components/PaperTradingProvider.tsx` | React context: snapshot, optimistic updates, toasts, fill alerts, global order ticket. |
| UI | `app/(root)/trade/*`, `components/trade/*` | Dashboard, equity curve, allocation donut, stats, order ticket, tables. |
| Background | `lib/inngest/functions.ts` (`processPaperOrders`) | Per-minute cron: fills resting orders, runs margin checks, samples equity. |

**Model:** margin account (Reg-T style, 50% initial / 25% maintenance), average-cost basis, signed fractional quantities (negative = short), simulated `$1` commission and `5 bps` slippage, `$100,000` starting cash. Order types: market / limit / stop; TIF: day / GTC.

**Order lifecycle:** market orders fill immediately (compute fill → execute → append immutable `PaperTrade` → margin check → save as `filled`); limit/stop orders persist as `open` and are re-evaluated both on portfolio load (active user) and by the cron. Margin breaches trigger a bounded "largest-loser-first" liquidation loop.

> A detailed spec of the financial math, data model, and known simplifications lives in [`docs/PAPER_TRADING.md`](./PAPER_TRADING.md).

---

## 9a. Price-alert subsystem

Deliberately layered the same way as paper trading, for the same reason: the identical decision has to run from the every-minute cron and from any on-demand path.

| Layer | File | Responsibility |
|---|---|---|
| Pure engine | `lib/alerts/engine.ts` | `shouldTrigger`, `parseThreshold`, `firesImmediately`, `groupBySymbol`. No I/O, no clock — unit-tested in `tests/alerts-engine.test.mts`. |
| Persistence | `lib/alerts/alert-engine.ts` | `userId`-keyed CRUD plus `evaluateActiveAlerts()`. **No auth** — callers pass `userId`. |
| Server actions | `lib/actions/alerts.actions.ts` | Thin `'use server'` wrappers that resolve the session, then delegate. |
| UI | `app/(root)/alerts/`, `components/alerts/` | List, create dialog, delete/re-arm; `AlertButton` on the stock detail page. |
| Background | `processPriceAlerts` in `lib/inngest/functions.ts` | Sweep, notify, mark delivered. |

Two properties worth preserving:

- **Cost scales with symbols, not alerts.** `groupBySymbol` collapses every user watching a ticker into one bucket, and prices are fetched once per bucket through the existing `getPricesForSymbols`. The naive per-alert shape turns 200 users watching AAPL into 200 identical upstream calls a minute on a free tier.
- **Firing is a claim, not a read-then-write.** `evaluateActiveAlerts` flips an alert with a conditional update on `status: 'active'`, so overlapping cron runs cannot both send. The notify step then guards on `notifiedAt`, so an Inngest step retry cannot re-send either. A missing quote leaves the alert active for the next tick rather than being read as "condition not met".

---

## 10. Background jobs (Inngest)

Client: `lib/inngest/client.ts` (`new Inngest({ id: 'wows-background-jobs', ai: { gemini: {...} } })`). Endpoint: `app/api/inngest/route.ts` via `serve()`. Registered functions (`lib/inngest/functions.ts`):

| Function | Trigger | Work |
|---|---|---|
| `processPaperOrders` | cron `* * * * *` (every minute), `concurrency: 1` | Load tick state + prices once, sweep every user **holding a position or a resting order** in chunks of 25 (evaluate resting orders, run the margin check, sample equity), then prune expired intraday equity points. |
| `processPriceAlerts` | cron `* * * * *` (every minute) | Sweep every active alert, price each distinct symbol once, claim and email the ones that fire. |
| `sendSignUpEmail` | event `app/user.created` | Generate a personalized welcome email (Gemini via `step.ai.models.gemini`) and send it (Nodemailer). |
| `sendDailyNewsSummary` | event `app/send.daily.news` **or** cron `0 12 * * *` | Fetch news, summarize with Gemini, email a daily digest to users who have not opted out. |

`processPriceAlerts` is separate from `processPaperOrders` rather than folded into it because the two iterate different populations — one walks users holding a position or a resting order, the other walks symbols anyone has an alert on, and most users have one without the other.

`processPaperOrders` sets `concurrency: { limit: 1 }` where `processPriceAlerts` does not: alerts claim each row with a conditional `findOneAndUpdate`, so an overlapping run re-sends nothing, whereas margin liquidation is read-then-write with no claim and overlapping runs could double-liquidate. Liquidation is additionally gated behind `PAPER_MARGIN_LIQUIDATION=enabled`; unset, it logs what it would sell and writes nothing.

Prompts live in `lib/inngest/prompts.ts`; email transport/templates in `lib/nodemailer/`. Every template's footer is filled by the sender with an unsubscribe label and URL: the daily digest passes a signed opt-out link, transactional mail passes a link to the relevant management page.

---

## 11. Data models (Mongoose)

**Watchlist** (`database/models/watchlist.model.ts`): per-user tracked symbols (`userId`, `symbol`, `company`, …).

**Price alerts** (`database/models/alert.model.ts`): `userId`, `symbol`, `company`, `assetType`, `condition` (`above`/`below`), `threshold`, `status` (`active`/`triggered`/`cancelled`), `triggeredPrice?`, `triggeredAt?`, `notifiedAt?`. Indexed `{userId, status}` for listing and `{status, symbol}` for the cron sweep. Capped at 50 active per user, since each one costs a quote lookup per tick.

**Paper trading** (`database/models/paperTrading.model.ts`), 5 collections:

| Collection | Key fields | Constraints |
|---|---|---|
| `PaperAccount` | `userId`, `cash`, `startingCash`, `resetCount` | `userId` unique |
| `PaperPosition` | `userId`, `symbol`, `assetType`, `quantity` (signed/fractional), `avgCost` | unique `{userId, symbol}` |
| `PaperOrder` | `userId`, `symbol`, `side`, `type`, `quantity`, `limitPrice?`, `stopPrice?`, `timeInForce`, `status`, `filledPrice?`, `reason?`, `thesis?` | index `{userId, status}` |
| `PaperTrade` | `userId`, `symbol`, `side`, `quantity`, `price`, `commission`, `realizedPnl`, `executedAt`, `note?` | execution facts immutable; `note` is the editable journal |
| `PaperEquityPoint` | `userId`, `equity`, `cash`, `timestamp`, `kind`, `day?` | `intraday` swept after 7d; `daily` kept indefinitely, unique `{userId, day}` |
| `Conversation` | `userId`, `title`, `messages[]` (embedded `{role, content, thought?}`), `createdAt`, `updatedAt` | index `{userId, updatedAt: -1}`; array capped by `boundMessages` |
| `Watchlist` | `userId`, `symbol`, `company`, `addedAt`, `targetPrice?`, `note?`, `listName` | unique `{userId, symbol}`; `listName` defaults to `Default` |
| `PriceAlert` | `userId`, `symbol`, `condition`, `threshold`, `status`, … | `threshold` means dollars, percent or a volume multiple depending on `condition` |

Better Auth manages its own user/session collections through the MongoDB adapter.

**Two conventions worth knowing before adding a field here.** Mongoose's `maxlength` counts **UTF-16 units**, while every cap in this codebase (`normalizeNote`, `deriveTitle`, `boundMessages`) is expressed in **code points** — so a schema cap must be sized at 2× the pure one, or a legitimately-bounded value full of emoji is rejected as too long. And `deleteAccount` ([lib/actions/profile.actions.ts](lib/actions/profile.actions.ts)) cascades across every collection in this table; a new user-owned collection must be added there or it outlives the account.

---

## 12. Representative data flows

**Render an interactive chart on a stock page**
`stocks/[symbol]` (server) → renders chart client component → `charting-library-loader` injects TradingView lib → library calls same-origin `/api/tradingview/{config,symbols,history,quote,time}` → those handlers fetch/normalize Finnhub/Yahoo → bars/quotes returned in UDF shape.

**Place a paper trade**
Order ticket (client, in `PaperTradingProvider`) → `placeOrder` server action → resolves session → `order-engine.placeOrderForUser(userId, …)` → `pricing.getExecutionPrice` → pure `engine` computes fill/affordability/margin → Mongo writes (position/cash/trade) → returns a fresh `PortfolioSnapshot` → provider updates context optimistically + toasts.

**Ask the AI Analyst about a holding**
Chat UI → `POST /api/ai-analyst` → **401 unless signed in** → (optional) fetch portfolio + watchlist + news in parallel → prepend system context → stream from Gemini, falling back to Groq on failure → tokens streamed to the client.

**Resting limit order fills overnight**
Inngest cron (every minute) → `processPaperOrders` → for each user with open orders, `evaluateUserOpenOrders` (same pure engine) → fills triggered orders, runs margin, samples equity → next portfolio load reflects it; a dedupe'd fill alert surfaces client-side.

---

## 13. Configuration (environment variables)

Core (see `README.md` for the full list): `MONGODB_URI`; `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`; `NEXT_PUBLIC_BASE_URL`; Finnhub key + `FINNHUB_BASE_URL`; `GEMINI_API_KEY` (Inngest) and multi-key sets consumed by the AI route (`GOOGLE_API_KEYS`, `GROQ_API_KEYS`); `NODEMAILER_EMAIL` / `NODEMAILER_PASSWORD`; `SHAIN_STUDIO_INVITATION_CODE`. Local dev also runs the Inngest dev server (`npx inngest-cli dev`) alongside `next dev`.

---

## 14. Notable design decisions

- **Pure-engine / IO-separation in paper trading** — deterministic math (`engine.ts`) is decoupled from persistence (`order-engine.ts`), so identical logic serves both live server actions and the background cron; the engine is trivially unit-testable.
- **`userId`-keyed order engine with auth pushed to the edge** — the engine takes a `userId`; only the thin server-action wrappers resolve the session. Keeps core logic testable and reusable by the cron.
- **Server-mediated market data** — all provider calls happen server-side behind a normalization layer (actions + UDF handlers); the browser only sees same-origin endpoints, keeping keys and provider quirks off the client.
- **Multi-provider AI with key rotation and streaming** — ordered provider fallback (Gemini/Groq) plus multiple keys per provider for resilience and cost control.
- **Self-hosted UDF datafeed** — implementing the UDF protocol as local Route Handlers lets the licensed Advanced Charts library run against the app's own multi-provider backend.
- **Cached singletons** — both the Mongo connection and the Better Auth instance are memoized at module/global scope for serverless/HMR efficiency.
- **Two-layer auth** — middleware for route protection, plus independent session checks inside every mutating server action.

---

## 15. Known limitations (architectural)

- Paper-trading order processing is **not wrapped in DB transactions/locks**; rapid concurrent orders from the same user could race (acceptable for single-user simulation; would need optimistic locking for high concurrency).
- Resting-order fills are evaluated on the **~1-minute cron or on page load**, not tick-by-tick; gaps fill at trigger ± slippage.
- The **leaderboard** re-values every account's positions per call (external quote fetches scale with total open symbols) — fine at current scale; should be cached/snapshotted for large user counts.
- **Test coverage is partial.** `npm test` runs `tests/*.test.mts` under Node's stripped-TypeScript runner and covers the pure, I/O-free modules — chart metrics, history chunking, the UDF datafeed, exchange metadata, poll scheduling, the route cache, the alert engine and the paper-trading engine. That runner **cannot resolve the `@/` alias**, which is the constraint that decides where new code goes: a pure function belongs in an import-free module (`lib/paper-trading/engine.ts`, `lib/alerts/engine.ts`) or it cannot be tested at all. The DB-operating layers (`order-engine.ts`, `alert-engine.ts`) remain uncovered — there is no integration harness.
- Market data comes from **free/public provider endpoints** (no order book, no partial fills, no bid/ask beyond fixed slippage). Provider surfaces also shift: Yahoo's batch quote endpoint now requires a crumb, which is why movers are read from the predefined screeners instead.
- **Price alerts fire on the ~1-minute cron**, so an alert triggers on the first sampled price that satisfies it, not on the exact tick that crossed the level. A symbol that spikes through a threshold and retraces inside a minute may never fire.
- **Volume-spike alerts fire late in a session, not early.** Today's volume bar is cumulative and partial while the market is open, and it is compared against twenty *complete* days — so the ratio starts near zero and climbs all day. A genuine 3× session will not read as 3× until late in it. Conservative in the right direction (no false alarms on a quiet morning), but it means a threshold chosen from a mid-morning reading will be far too low. A proper fix would compare against the same point in each prior session, which needs intraday history the free endpoint does not cheaply provide.
- **Alert conditions are evaluated independently per alert**, so a symbol with a price alert and a volume alert costs one quote and one volume-history fetch. The volume fetch (`range=3mo`) is deliberately restricted to symbols that actually have a `volumeSpike` alert and cached for five minutes, so it does not make the every-minute price sweep three times heavier for everyone.
```
