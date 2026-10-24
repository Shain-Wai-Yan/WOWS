# WOWS — Technical Architecture

A reference description of how the application is built: stack, structure, subsystems, data flow, and the notable design decisions. Scope is the application architecture only — no product/marketing framing.

---

## 1. Overview

WOWS is a full-stack **Next.js 16 (App Router)** application written in **TypeScript (strict)**. It is server-rendered with React Server Components, uses **Server Actions** as its primary write path, and exposes a set of **Route Handlers** (`app/api/*`) for the browser-side charting library and other client fetches. Persistence is **MongoDB via Mongoose**; auth is **Better Auth**; durable lifecycle/cache jobs run on **Inngest**; high-frequency paper trading and alerts run in a standalone worker; transactional email uses **Resend**.

The app is organized around a handful of largely independent subsystems that share the same auth, database, and market-data plumbing:

- **Market analysis surface** — dashboards, watchlists, news, stock detail pages, cross-symbol comparison, a curated directory.
- **Charting** — a self-hosted **TradingView Advanced Charts** library backed by a custom **UDF datafeed** implemented as Route Handlers.
- **Live data streaming** — a standalone **stream-worker** service re-broadcasts Finnhub/Binance price ticks over SSE, while the native browser crypto engine manages venue-specific public WebSocket subscriptions across nine exchanges.
- **Warm bar cache** — a **Turso/libSQL** store of daily bars for the curated symbol set, refreshed nightly, so a chart's opening view is served without racing a live provider.
- **AI Analyst** — a streaming chat endpoint with multi-provider model failover and portfolio/news context injection.
- **Paper trading** — a layered, deterministic trading engine with its own persistence and a background fill/margin worker.
- **Price alerts** — a layered engine (mirroring paper trading's shape) evaluated by the always-on paper worker about every 60 seconds.
- **Content & SEO surface** — a curated symbol directory, glossary, blog (headless CMS), and a centralized structured-data/canonicalization layer, built for organic search rather than app functionality per se.
- **Background jobs** — the paper worker handles order processing and alert sweeps; Inngest handles bar warming and lifecycle/digest email.
- **Founder observability** — sampled, sanitized Next.js traces go directly to Grafana Cloud. On Northflank's two-service tier, the paper-worker container also runs the authoritative aggregate exporter and a supervised Alloy process; the stream worker remains the second service. This monitoring path is opt-in and fail-open with respect to trading and product requests.

---

## 2. Tech stack

| Concern | Choice |
|---|---|
| Framework / runtime | Next.js 16 (App Router, Turbopack), React 19, Node |
| Language | TypeScript (strict; `ignoreBuildErrors: false`) |
| UI | Tailwind CSS v4, shadcn/Radix UI primitives, Framer Motion, Recharts, Sonner (toasts) |
| Auth | Better Auth (email/password) + MongoDB adapter, cookie sessions |
| Database | MongoDB + Mongoose (ODM) |
| Warm bar cache | Turso (libSQL), one row per symbol, refreshed nightly |
| Background jobs / cron | Inngest |
| Email | Resend |
| Charting | Self-hosted TradingView Advanced Charts library + custom UDF datafeed |
| Live ticks | Standalone Node "stream-worker" service (Finnhub + Binance WebSockets), fanned out over SSE |
| Market data | Finnhub + Yahoo Finance for equities; nine public crypto venues normalized through the native market engine; CoinGecko for crypto metadata |
| AI | Google Gemini (primary) + Groq (fallback), streaming, multi-key rotation per provider |
| Content | Strapi (headless CMS) for the blog, consumed via `lib/blog.ts` |
| Validation / forms | Zod, React Hook Form |

---

## 3. Directory layout (relevant parts)

```
app/
  (auth)/                 # sign-in / sign-up routes + layout
  (root)/                 # app shell (force-dynamic layout; public + private routes)
    page.tsx              # marketing landing page when signed out
    dashboard/            # the dashboard proper — public; split from `/` so
                           #   "Dashboard" in the nav has somewhere to go signed out
    markets/               # movers & screener, per-tab routes
    crypto-dashboard/
    calendar/              # economic + earnings calendar
    compare/  compare/[pair]/  # symbol-vs-symbol comparison; canonical pair slugs
    search/                # full-page search results
    stocks/                # curated directory: browse by sector/exchange, live session state
    stocks/[symbol]/       # stock detail (chart, news, trade/alert/watchlist buttons)
    glossary/  glossary/[term]/  # term index + individual definitions (SEO content)
    charts/  price-alerts/  data-sources/  about/  # public marketing/SEO feature pages
    trade/                 # paper trading dashboard (protected)
    ai-analyst/            # branches on session: marketing content signed out, chat signed in
    alerts/                # price-alert management (protected)
    watchlist/             # branches on session, same pattern as ai-analyst
    settings/              # profile, email prefs, password, delete account (protected)
    unsubscribe/           # signed, session-free digest opt-out
    blogs/  blogs/[slug]/
    (legal)/               # terms, privacy, disclaimer
  api/
    auth/[...all]/         # Better Auth handler
    inngest/               # Inngest serve() endpoint
    ai-analyst/            # streaming AI chat endpoint
    markets/movers/        # Yahoo predefined screeners, cached
    news/  blogs/  logo/
    tradingview/           # UDF datafeed: config, symbols, history, search, quote, time
  layout.tsx  sitemap.ts  robots.ts

components/
  trade/                  # paper-trading UI (dashboard, ticket, charts, tables)
  stocks/                 # directory browsing UI
  marketing/              # shared shell for the public SEO feature pages (FeaturePage)
  ui/                     # shadcn primitives
  forms/                  # input/select/country fields
  *.tsx                   # Header, AIAnalyst, AdvancedChart, Watchlist*, News*, etc.
  WatchlistProvider.tsx   # client context
  PaperTradingProvider.tsx# client context

lib/
  actions/                # 'use server' server actions (auth, user, watchlist, finnhub, paperTrading, alerts)
  paper-trading/          # engine, pricing, order-engine, types
  alerts/                 # pure engine + persistence, mirrors paper-trading's split
  warm-cache/             # Turso store, freshness/window logic, nightly refresh
  seo/                    # curated symbol universe, compare-pair slugs, glossary data
  seo.ts                  # structured-data (Person/Organization/WebSite) + canonical-URL helpers
  inngest/                # client, functions, prompts
  better-auth/auth.ts     # getAuth() singleton
  email/                  # Resend transport + templates
  blog.ts                 # Strapi CMS client
  exchange-metadata.ts    # per-exchange session hours + timezones, live market-status
  live-ticks.ts  live-price-cache.ts  # stream-worker client + fast-path quote cache
  datafeeds/udf/          # TradingView's official UDF adapter (vendored)
  charting-library-loader.ts, udf-datafeed.ts, constants.ts, utils.ts

database/
  mongoose.ts             # cached connection singleton
  models/                 # watchlist.model.ts, paperTrading.model.ts, alert.model.ts

services/
  stream-worker/          # standalone SSE tick relay — separate deploy, own README/Dockerfile

proxy.ts                  # route-level auth gate (project root)
public/charting_library/  # self-hosted TradingView Advanced Charts assets
```

**Route groups:** `(auth)` and `(root)` are Next.js route groups (parentheses = no URL segment). The `(root)` layout is the shell for both public and authenticated routes; several of its pages (`ai-analyst`, `watchlist`) render different content depending on whether a session is present rather than redirecting, so a signed-out visitor and a crawler both get real content instead of a bounce to `/sign-in`.

---

## 4. Rendering & runtime model

- **App Router with Server Components by default.** Interactive pieces are Client Components (`'use client'`), notably the two context providers, the charting components, and the trade UI.
- The **`(root)` layout is `export const dynamic = 'force-dynamic'`** — it resolves the Better Auth session and the user's watchlist symbols on every request (SSR), then mounts the client providers with that initial state.
- **Server Actions (`'use server'`) are the primary write/read path** for app data (auth, watchlist, paper trading). They run on the server, resolve the session, and talk to Mongo directly — no separate REST layer for these.
- **Public trader profiles** are read through `lib/trader-profile/data.ts`, a server-only DTO boundary. Random public IDs live in a dedicated profile collection; raw user IDs and open orders never cross the React server/client boundary. Public-by-default position and recent-trade disclosure can be disabled in Settings.
- **Route Handlers (`app/api/*`)** exist where a non-Action HTTP surface is required: the TradingView library's UDF calls, the streaming AI endpoint, Better Auth, Inngest's `serve()`, and normalized JSON surfaces for crypto Pulse, candles, screener metadata, news and blogs.

---

## 5. Authentication & authorization

- **Library:** Better Auth with the **MongoDB adapter**, email/password enabled (`minPasswordLength: 8`, email verification required, no auto-sign-in), Google OAuth, and the `nextCookies()` plugin for cookie handling. Handler mounted at `app/api/auth/[...all]/route.ts`. A Google identity with a verified email implicitly links only to an already-verified same-email user; different-email and unverified-local-user linking remain blocked. Linking adds an `account` record and preserves the existing WOWS user ID and profile.
- **Singleton:** `lib/better-auth/auth.ts` exposes `getAuth()` which lazily constructs the Better Auth instance once, after ensuring the Mongo connection, and reuses it (module-level `authInstance`).
- **Server-side session:** resolved via `auth.api.getSession({ headers: await headers() })` in the `(root)` layout and inside server actions.
- **Route gate:** `proxy.ts` (Next 16's middleware convention) checks the Better Auth session cookie against an explicit **allowlist of protected paths** (`/trade`, `/alerts`, `/settings`) — everything else is public by default and redirects unauthenticated visitors only for those three. This is the inverse of an earlier version that allowlisted public routes and redirected everything else: that shape meant any mistyped URL, dead link, or stale crawler memory 307'd to `/sign-in`, which Google reads as a soft 404 and which was quietly burning crawl budget across the whole site. `ai-analyst` and `watchlist` are deliberately *not* on the protected list — their pages branch on session internally so a signed-out visitor gets real marketing content instead of a redirect. The matcher excludes `api`, Next static assets, the charting library, favicon/manifest/robots/sitemap, and the auth pages. `proxy.ts` also owns host canonicalization (redirecting any non-canonical host to the production domain, exempting preview deployments) and canonical-URL redirects for `/compare` and `/markets`.
- **Two-layer auth:** middleware provides coarse route protection; server actions independently re-check the session before any mutation (defense in depth — actions never trust the middleware alone).
- **Custom user fields:** `country`, `investmentGoals`, `riskTolerance`, `preferredIndustry`, `dailyDigestOptOut` and the internal `welcomeEmailSent` marker are declared as Better Auth `additionalFields` in `lib/better-auth/auth.ts`. This allows `signUpEmail` to persist the profile fields and lets settings read them back; the marker keeps a verification link from creating duplicate welcome emails. All profile fields are optional — accounts predating the declaration carry none of them, so every read must tolerate `undefined`. The instance is constructed through a named `createAuth` factory so its type is inferred from those exact options; annotating the cached instance as `ReturnType<typeof betterAuth>` widens the type and `signUpEmail` then rejects the additional fields.
- **Sign-up specifics:** public email registration requires verification. Production additionally requires Cloudflare Turnstile (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`) and a Resend key; a missing security dependency fails closed with `503`. Better Auth applies shared MongoDB-backed limits of five email sign-ups and ten social sign-in starts per IP per minute. `signUpWithEmail` passes profile fields through to the user document. Email users finalize through `afterEmailVerification`; already-verified Google users finalize during creation and skip the unverified-account expiration workflow. Both paths use the same idempotent welcome marker and deterministic Inngest event ID. Profile creation failures do not suppress welcome queueing, and a session-creation hook retries missing profiles and pending verified registrations. An internal `registrationFinalizationPending` field restricts retries to new registrations, excluding historical users. The auth layout passes only a boolean provider-availability flag to the client, hiding the Google button when credentials are incomplete.
- **Account deletion:** `deleteAccount` (`lib/actions/profile.actions.ts`) removes every `userId`-keyed collection, including durable order receipts, quotas, conversations, and outbound email content, together with Better Auth's `user`, `session`, and `account` documents in one MongoDB transaction. Better Auth reference fields are matched in both ObjectId and legacy string form. Anonymous deletion telemetry is recorded only after commit and cannot turn a completed deletion into a retryable error.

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

### 6.3 Native crypto data engine
`lib/market-engine/` keeps exchange-specific payloads below a normalized domain boundary. The browser-capable venue set is Binance, OKX, Bybit, Bitget, Kraken, HTX, Crypto.com, Bitvavo and Upbit. `CcxtVenueRuntime` exposes ticker, trade, order-book and candle capabilities through one adapter; shared subscriptions are reference-counted and teardown removes timers/listeners so remounts do not leak sockets.

- **Cross-venue live views:** venue identity and native quote currency are preserved. EUR, KRW and BTC-quoted prices enter a USD best-price ranking only when the FX graph has a current observed conversion; otherwise the row remains visible but unranked.
- **Market Pulse:** `lib/market-engine/crypto-pulse/` concurrently collects server-side ticker universes from Binance, OKX, Bybit, Bitget and Kraken, canonicalizes verified assets, computes breadth/movers/volume, and serves a stale-while-revalidate snapshot through `/api/crypto/market-pulse`.
- **History and technicals:** `/api/crypto/sparkline` requests real OHLCV candles from the primary venue, then tries alternate stablecoin pairs and the other four candle adapters. The response records the venue and quote actually used; it never synthesizes a trend from the current price.
- **Screener:** `/api/crypto/screener` uses CoinGecko for market cap, rank, supply and broad asset coverage, then overlays exchange-derived price/volume fields where available.
- **News:** `/api/crypto/news` normalizes Finnhub plus Cointelegraph, Decrypt, CoinDesk, Blockworks and crypto-filtered Ad Hoc News RSS, validates query bounds and feed sizes, de-duplicates URLs, clusters related coverage and tags asset mentions.
- **Execution simulation:** crypto market orders require a fresh, valid, non-crossed exchange REST BBO. Yahoo is allowed only as a valuation fallback and is never accepted for a fresh market-order fill.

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

A **synced multi-chart grid** on the dashboard and the **`/compare`** view are both built on this same datafeed rather than a separate charting path.

---

## 7a. Live data streaming (stream-worker)

`services/stream-worker/` is a **standalone Node service, deployed separately** from the Next.js app (Vercel's serverless functions cannot hold a WebSocket open for the app itself to do this in-process).

- **Why it exists:** Finnhub's free tier allows exactly **one WebSocket connection per API key**, undocumented but measured — opening a second silently closes the first. Browsers therefore cannot connect to Finnhub directly (the second visitor would kill the first visitor's socket); one process holds the sockets and re-broadcasts to every browser client over SSE.
- **Providers:** Finnhub for equities, Binance's public WebSocket for crypto (no key required, and it doesn't consume a Finnhub slot).
- **Capacity & sharding:** 50 symbols per Finnhub key (key count = shard count; multiple keys raise the ceiling), Binance capped at 1024 streams. Symbols hash to a shard so the same ticker always lands on the same connection and viewers share one upstream subscription. Beyond capacity, the worker reports the symbol as rejected rather than silently dropping it, so the client can label the chart honestly and fall back to polling.
- **What streams and what doesn't:** price only. The free feed is a single venue — measured volume is 15-40x off the consolidated tape — so streamed volume is never used; `lib/live-bar.ts` carries the polled (Yahoo) volume through untouched. Price agrees with consolidated data to within 0.03%.
- **Client integration:** `lib/live-ticks.ts` (browser) and `lib/live-price-cache.ts` (server-side fast-path for order fills/alerts, ahead of a Yahoo round trip, always fail-open to Yahoo). Both are **purely additive** — `NEXT_PUBLIC_STREAM_URL` / `STREAM_WORKER_URL` unset means every chart runs on its original poll cycle with no behavior change.
- **Operational constraint:** exactly one instance may run per set of Finnhub keys — two replicas sharing keys disconnect each other continuously, which reads (from either side) like an ordinary upstream outage rather than a self-inflicted one.
- **Endpoints:** `GET /stream` (SSE ticks, coalesced per-client every 250ms), `GET /quote` (last-known-price snapshot, filtered to ticks <30s old — the fast-path `lib/live-price-cache.ts` reads), `GET /health`. Full protocol, capacity math, and deploy notes live in [`services/stream-worker/README.md`](../services/stream-worker/README.md).

---

## 7b. Warm bar cache (Turso)

`lib/warm-cache/` fronts a **Turso/libSQL** table (`warm_bars`, one row per curated symbol) holding two years of daily bars, so the history route doesn't have to race Yahoo's ~1.5-2.2s per-ticker latency on every chart open — measured as the dominant cost on a cold four-pane dashboard.

- **Shape:** one row per symbol (~403 rows for the curated universe) rather than one row per bar (~200,000 rows), storing the already-columnar payload the history route returns. This also sidesteps split/dividend restatement bugs: a nightly refresh rewrites the *whole* series, so a restated close is picked up on the next run with no reconciliation logic to get wrong.
- **Refresh:** the `warm-daily-bars` Inngest function (§10) runs nightly, past every relevant market close, and refetches every curated symbol from Yahoo in chunks. Intraday bars are deliberately **not** cached — today's forming candle already arrives over the live tick stream (§7a), so caching it would only add Yahoo calls without buying anything.
- **Read path:** `app/api/tradingview/history` checks the warm store first and falls back to a live provider call on a miss or a stale row; `lib/warm-cache/window.ts` (pure, import-free, unit-tested) decides whether a stored row is still fresh enough to answer a given request.
- **Optional by construction:** `warmStoreEnabled()` gates every read and write on `TURSO_DATABASE_URL` being set. Unset, the app behaves exactly as it did before the cache existed — every request goes straight to the providers. A local file (`TURSO_DATABASE_URL=file:./warm.db`) works for development; `npm run warm:bars` fills it by hand by calling the exact same `refreshBatch` the nightly job calls, rather than a parallel copy of the fetch logic that could drift from it.
- **Why it doesn't live in stream-worker:** that service is deliberately dependency-free (no `npm install` in its Docker build) to stay simple to deploy; giving it a database client would undo that. Inngest is already the app's scheduler.

---

## 8. AI Analyst subsystem

Endpoint: `app/api/ai-analyst/route.ts` (streaming Route Handler).

- **Providers & failover:** the request names a model; the handler builds an **ordered provider list** and tries them in turn. If the model id starts with `gemini`, order is Gemini → Groq; otherwise Groq → Gemini. Each provider supports **multiple API keys** (read from env, e.g. `GOOGLE_API_KEYS`, `GROQ_API_KEYS`) for key rotation. This gives resilience to a single provider/key outage or rate limit.
- **Model routing:** Gemini calls `generativelanguage.googleapis.com/.../:streamGenerateContent`, choosing a model id from the requested tier (`...pro` → a `gemini-3` preview with a thinking config, else `gemini-2.5-flash-lite`). Groq calls the OpenAI-compatible `api.groq.com/openai/v1/chat/completions` with an open-weights model.
- **Streaming:** provider failover happens before a successful response starts streaming. Each attempt has a 25-second header timeout, replaced by a 45-second sliding inactivity timeout after headers arrive. Attempts share a 150-second request budget. Client disconnects abort upstream work; failed or cancelled streams are not cached. A normal EOF is accepted only after Gemini or Groq supplies its completion marker, including when the last SSE event has no trailing blank line. The route declares `maxDuration = 180`; hosting must support that duration.
- **Fallback rate limiting:** when Redis is unavailable, AI requests use a per-process fixed-window limiter capped at 10,000 identities. Expired entries are swept on access; at capacity, new identities are denied until space becomes available. This bounds memory without evicting active limits.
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
| Pricing | `lib/paper-trading/pricing.ts`, `crypto-pricing.ts` | Stocks use the shared quote stack. Crypto execution requires a fresh exchange BBO; Yahoo is valuation-only fallback. |
| Persistence | `database/models/paperTrading.model.ts` | Mongoose models (account, positions, orders, trades, equity points). |
| Order engine | `lib/paper-trading/order-engine.ts` | All DB mutations keyed by `userId`: place/fill/cancel, evaluate resting orders, margin liquidation, snapshot building, leaderboard. **No auth** — callers pass `userId`. |
| Server actions | `lib/actions/paperTrading.actions.ts` | Thin `'use server'` wrappers that resolve the session, then call the order engine with the resolved `userId`. |
| Client state | `components/PaperTradingProvider.tsx` | React context: snapshot, optimistic updates, toasts, fill alerts, global order ticket. |
| UI | `app/(root)/trade/*`, `components/trade/*` | Dashboard, equity curve, allocation donut, stats, order ticket, tables. |
| Background | `services/paper-trading-worker/src/worker-loop.ts` | Always-on loop: fills resting orders, runs margin checks, samples equity, and recovers stuck work. |

**Model:** margin account (Reg-T style, 50% initial / 25% maintenance), average-cost basis, signed fractional quantities (negative = short), simulated `$1` commission and `5 bps` slippage, `$100,000` starting cash. Order types: market / limit / stop; TIF: day / GTC.

**Order lifecycle:** market orders fill immediately (compute fill → execute → append immutable `PaperTrade` → margin check → save as `filled`); limit/stop orders persist as `open` and are re-evaluated both on portfolio load (active user) and by the cron. Margin breaches trigger a bounded "largest-loser-first" liquidation loop.

> A detailed spec of the financial math, data model, and known simplifications lives in [`docs/PAPER_TRADING.md`](./PAPER_TRADING.md).

---

## 9a. Price-alert subsystem

Deliberately layered the same way as paper trading, for the same reason: the identical decision has to run from the always-on worker and from any on-demand path.

| Layer | File | Responsibility |
|---|---|---|
| Pure engine | `lib/alerts/engine.ts` | `shouldTrigger`, `parseThreshold`, `firesImmediately`, `groupBySymbol`. No I/O, no clock — unit-tested in `tests/alerts-engine.test.mts`. |
| Persistence | `lib/alerts/alert-engine.ts` | `userId`-keyed CRUD plus `evaluateActiveAlerts()`. **No auth** — callers pass `userId`. |
| Server actions | `lib/actions/alerts.actions.ts` | Thin `'use server'` wrappers that resolve the session, then delegate. |
| UI | `app/(root)/alerts/`, `components/alerts/` | List, create dialog, delete/re-arm; `AlertButton` on the stock detail page. |
| Background | `runAlertGate` in `services/paper-trading-worker/src/alert-gate.ts` | Sweep, claim, notify, mark delivered. |

Two properties worth preserving:

- **Cost scales with symbols, not alerts.** `groupBySymbol` collapses every user watching a ticker into one bucket, and prices are fetched once per bucket through the existing `getPricesForSymbols`. The naive per-alert shape turns 200 users watching AAPL into 200 identical upstream calls a minute on a free tier.
- **Firing is a claim, not a read-then-write.** `evaluateActiveAlerts` flips an alert with a conditional update on `status: 'active'`, so overlapping cron runs cannot both send. The notify step then guards on `notifiedAt`, so an Inngest step retry cannot re-send either. A missing quote leaves the alert active for the next tick rather than being read as "condition not met".

---

## 10. Background jobs

The always-on paper worker owns high-frequency and queue-recovery work. Inngest remains the scheduler for lifecycle and low-frequency scheduled work through `lib/inngest/client.ts`, `app/api/inngest/route.ts`, and the registered functions in `lib/inngest/functions.ts`:

| Function | Trigger | Work |
|---|---|---|
| `paper-trading-worker` | always-on 3-second loop | Claims durable user work, sweeps orders/positions, runs margin checks, samples equity, and recovers stuck claims. |
| `paper-trading-worker` alert gate | every ~60 seconds | Sweeps active alerts, prices each distinct symbol once, claims and emails the ones that fire. |
| `paper-trading-worker` email queue | every ~60 seconds | Retries durable queued email, giving transactional streams priority over digest delivery. |
| `sendSignUpEmail` | event `app/user.created` | Generate a personalized welcome email (Gemini via `step.ai.models.gemini`) and send it (Resend). |
| `sendDailyNewsSummary` | event `app/send.daily.news` **or** cron `0 12 * * *` | Fetch news, summarize with Gemini, email a daily digest to users who have not opted out. |
| `warmDailyBars` | cron `0 23 * * 1-5` (weekdays, past US close), `concurrency: 1` | Refetch daily bars for every curated symbol from Yahoo, in chunks, and rewrite the warm cache (§7b). No-ops if `TURSO_DATABASE_URL` is unset. |

`runAlertGate` is separate from the paper-account sweep rather than folded into it because the two iterate different populations — one walks users holding a position or a resting order, the other walks symbols anyone has an alert on, and most users have one without the other.

The email retry loop is also independent: it cannot overlap itself, drains verification/password-reset/welcome/alert mail before digest mail, and catches each drain failure separately. Delivery safety remains in the shared outbox through atomic leases, idempotency keys, retry backoff, and provider rate limits; the worker only replaces the two former every-minute Inngest triggers.

The alert gate claims each row with a conditional `findOneAndUpdate`, so an overlapping run re-sends nothing. Margin liquidation also acquires a short, expiring account lease, so a second worker skips an account already being liquidated and a crashed worker can be recovered after the lease expires.

Prompts live in `lib/inngest/prompts.ts`; email transport/templates in `lib/email/`. Every template's footer is filled by the sender with an unsubscribe label and URL: the daily digest passes a signed opt-out link, transactional mail passes a link to the relevant management page.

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

Outside Mongo entirely: the **warm bar cache** (§7b) is a single `warm_bars` table in Turso/libSQL, keyed by symbol — not a Mongoose model, and not user-scoped.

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
Worker loop (every 3 seconds) → durable account claims → `evaluateUserOpenOrders` (same pure engine) → fills triggered orders, runs margin, samples equity → next portfolio load reflects it; a dedupe'd fill alert surfaces client-side.

**Live tick reaches a chart**
Browser opens an `EventSource` to `stream-worker` (`lib/live-ticks.ts`) → worker's Finnhub/Binance shard emits a trade → batched into a per-client `ticks` frame every 250ms → chart updates the forming bar in place; if the stream is absent, rejected (capacity), or unsupported for that symbol, the chart transparently stays on its normal poll cycle.

---

## 13. Content & SEO surface

A meaningful fraction of the codebase exists to be found by search engines rather than to run app functionality — a curated, deliberately bounded set of pages built to rank, rather than an unbounded pass-through of whatever a provider will resolve.

- **Curated symbol universe** (`lib/seo/symbol-universe.ts`) — ~500 hand-verified symbols (name, sector, exchange), weighted toward Asia-Pacific coverage. This is what `/stocks/[symbol]` pre-renders, what the sitemap lists, and what `/stocks` groups into a browsable directory. Every other symbol Yahoo/Finnhub can resolve still works at its own URL — there is no allowlist check — it just renders `noindex` and isn't pre-built, since Google treats large volumes of thin, automatically-generated pages as scaled content abuse rather than as a virtue.
- **Live market-session status** — `lib/exchange-metadata.ts` pairs each exchange's regular-hours session string with its IANA timezone (handling multi-segment sessions like Tokyo's lunch break) so `/stocks` and the symbol pages can show accurate open/closed state per venue, not just per market.
- **Comparison pages** (`/compare/[pair]`) — canonicalized via `lib/seo/compare-pairs.ts` and `proxy.ts` (alphabetically sorted, lowercase, one canonical slug per pair) so "AAPL vs MSFT" and "MSFT vs AAPL" don't index as duplicate content.
- **Glossary** (`/glossary`, `/glossary/[term]`) — a term index grouped by category.
- **Blog** (`/blogs`) — sourced from a headless **Strapi** CMS via `lib/blog.ts` (`NEXT_PUBLIC_STRAPI_API_URL`); absent config degrades the blog routes rather than failing the build.
- **Marketing feature pages** (`/charts`, `/price-alerts`, `/data-sources`, `/about`) — public, signed-out-facing pages pitching individual features, sharing a `FeaturePage` shell (`components/marketing/`). `/data-sources` is the YMYL trust page: what the data is, how fresh it is, and what it should not be used for.
- **Structured data & canonicalization** — `lib/seo.ts` is the single source of truth for the site's entity graph (Person/Organization/WebSite/SoftwareApplication JSON-LD) and canonical-URL helpers; every inline JSON-LD serialization escapes `<` as `\\u003c` so CMS and provider text cannot close the script element. The Person/Organization `@id`s deliberately point at the parent `shainwaiyan.com` site so Google reconciles WOWS's founder/publisher with entities it already trusts, rather than minting competing ones. `app/sitemap.ts` and `proxy.ts` both consume it to keep the sitemap, canonical tags, and host redirects in agreement.

---

## 14. Configuration (environment variables)

Core (see `README.md` for the full list): `MONGODB_URI`; `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`; Google OAuth web credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`); `NEXT_PUBLIC_BASE_URL`; Finnhub keys (`NEXT_PUBLIC_FINNHUB_API_KEY`, `FINNHUB_API_KEY`) + `FINNHUB_BASE_URL`; `GEMINI_API_KEY` and multi-key sets consumed by the AI route (`GOOGLE_API_KEYS`, `GROQ_API_KEYS`); the two server-only Resend account keys (`RESEND_EMAIL_API_KEY`, `RESEND_E_MAIL_API_KEY`) and matching webhook secrets; `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (required for public production signup). The legacy `RESEND_API_KEY` is a temporary one-account migration fallback only. Optional and purely additive if unset: `NEXT_PUBLIC_STREAM_URL` / `STREAM_WORKER_URL` (live ticks, §7a), `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` (warm bar cache, §7b), `NEXT_PUBLIC_STRAPI_API_URL` (blog CMS). Local dev also runs the Inngest dev server (`npx inngest-cli dev`) alongside `next dev`; the paper-trading worker and stream-worker are separate processes with their own service READMEs.

---

## 15. Notable design decisions

- **Pure-engine / IO-separation in paper trading and alerts** — deterministic math (`engine.ts`) is decoupled from persistence (`order-engine.ts` / `alert-engine.ts`), so identical logic serves both live server actions and the background cron; the engines are trivially unit-testable.
- **`userId`-keyed order/alert engines with auth pushed to the edge** — the engines take a `userId`; only the thin server-action wrappers resolve the session. Keeps core logic testable and reusable by the cron.
- **Server-mediated market data** — all provider calls happen server-side behind a normalization layer (actions + UDF handlers); the browser only sees same-origin endpoints, keeping keys and provider quirks off the client.
- **Multi-provider AI with key rotation and streaming** — ordered provider fallback (Gemini/Groq) plus multiple keys per provider for resilience and cost control.
- **Self-hosted UDF datafeed** — implementing the UDF protocol as local Route Handlers lets the licensed Advanced Charts library run against the app's own multi-provider backend.
- **Live streaming kept out-of-process and strictly additive** — `stream-worker` is a separate deploy specifically because a long-lived socket doesn't fit Vercel's serverless model; every integration point fails open to the existing poll behavior if it's absent, slow, or over capacity.
- **A cache that costs nothing when disabled** — the warm bar cache (§7b) and the live tick stream (§7a) are both gated behind their own env vars and designed so the app's behavior with them unset is identical to before they existed, rather than a degraded mode that needs its own testing.
- **Cached singletons** — both the Mongo connection and the Better Auth instance are memoized at module/global scope for serverless/HMR efficiency.
- **Two-layer auth** — middleware for route protection, plus independent session checks inside every mutating server action.
- **An explicit allowlist of protected routes, not of public ones** — inverting that list turned every dead link and mistyped URL into a redirect-to-login (a soft 404 to crawlers) instead of a real 404; see §5.
- **Centralized entity/structured-data graph** — one module (`lib/seo.ts`) owns canonical URLs and JSON-LD so the site can't again accumulate multiple production domains across the root layout, blog, and email templates, as it once did.

---

## 16. Known limitations (architectural)

- Paper-trading fills and resets use MongoDB transactions plus an account ledger-version guard; conflicting same-user mutations fail safely instead of double-spending or resurrecting reset state. The deployment database must support transactions (MongoDB replica set/Atlas).
- Resting-order fills are evaluated on the **~3-second worker loop or on page load**, not tick-by-tick; gaps fill at trigger ± slippage.
- The **leaderboard** re-values every account's positions per call (external quote fetches scale with total open symbols) — fine at current scale; should be cached/snapshotted for large user counts.
- **Test coverage is partial.** `npm test` runs `tests/*.test.mts` under Node's stripped-TypeScript runner and covers the pure, I/O-free modules — chart metrics, history chunking, the UDF datafeed, exchange metadata, poll scheduling, the route cache, the alert engine and the paper-trading engine. That runner **cannot resolve the `@/` alias**, which is the constraint that decides where new code goes: a pure function belongs in an import-free module (`lib/paper-trading/engine.ts`, `lib/alerts/engine.ts`) or it cannot be tested at all. The DB-operating layers (`order-engine.ts`, `alert-engine.ts`) remain uncovered — there is no integration harness.
- Market data comes from **free/public provider endpoints**. Crypto views include native order books and BBO, but the simulator still does not model queue position, partial fills or real market impact. Provider surfaces can shift or be regionally unavailable; Yahoo's batch quote endpoint now requires a crumb, which is why equity movers are read from predefined screeners instead.
- **The live tick feed is a single free-tier venue**, not the consolidated tape — good enough for price (within 0.03%) but never used for volume (off by 15-40x), and coverage is uneven across symbols. It also requires running exactly one `stream-worker` instance per key set; a second replica sharing keys will fight the first.
- **The warm bar cache only covers the curated symbol set and only daily resolution.** A symbol outside the curated ~500, or an intraday resolution, always goes straight to a live provider — there is no cache miss path that populates itself on demand, only the nightly job.
- **Vercel's build cache can serve a stale CSS/asset bundle after a large class-rename-style change**, even though the corresponding HTML/JS is current — observed after a bulk CSS refactor where Turbopack's incremental build reused a prior deployment's compiled CSS chunk. The fix is a cache-cleared redeploy; there is currently no automated guard against it recurring.
- **Price alerts fire on the ~15-second worker gate**, so an alert triggers on the first sampled price that satisfies it, not on the exact tick that crossed the level. A symbol that spikes through a threshold and retraces inside the sampling window may never fire.
- **Volume-spike alerts fire late in a session, not early.** Today's volume bar is cumulative and partial while the market is open, and it is compared against twenty *complete* days — so the ratio starts near zero and climbs all day. A genuine 3× session will not read as 3× until late in it. Conservative in the right direction (no false alarms on a quiet morning), but it means a threshold chosen from a mid-morning reading will be far too low. A proper fix would compare against the same point in each prior session, which needs intraday history the free endpoint does not cheaply provide.
- **Alert conditions are evaluated independently per alert**, so a symbol with a price alert and a volume alert costs one quote and one volume-history fetch. The volume fetch (`range=3mo`) is deliberately restricted to symbols that actually have a `volumeSpike` alert and cached for five minutes, so it does not make the every-minute price sweep three times heavier for everyone.
