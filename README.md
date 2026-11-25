<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/assets/icons/wows-mark-dark.png">
    <img src="public/assets/icons/wows-mark-light.png" alt="WOWS" width="360">
  </picture>

  <h3><i>by Shain Studio</i></h3>

  <p><strong>A trading desk that fits in a browser tab.</strong></p>
  <p>Licensed real-time charts, an AI market analyst, and a full paper-trading engine — one app, no install.</p>

  <br />

  <div>
    <img src="https://img.shields.io/badge/-Next.js%2016-black?style=for-the-badge&logoColor=white&logo=next.js&color=black"/>
    <img src="https://img.shields.io/badge/-TypeScript-black?style=for-the-badge&logoColor=white&logo=typescript&color=3178C6"/>
    <img src="https://img.shields.io/badge/-MongoDB-black?style=for-the-badge&logoColor=white&logo=mongodb&color=00A35C"/>
    <img src="https://img.shields.io/badge/-TailwindCSS-black?style=for-the-badge&logoColor=white&logo=tailwindcss&color=38B2AC"/><br/>
    <img src="https://img.shields.io/badge/-Better%20Auth-black?style=for-the-badge&logoColor=white&logo=betterauth&color=black"/>
    <img src="https://img.shields.io/badge/-Inngest-black?style=for-the-badge&logoColor=white&logo=inngest&color=black"/>
    <img src="https://img.shields.io/badge/-TradingView-black?style=for-the-badge&logoColor=white&color=131722"/>
    <img src="https://img.shields.io/badge/-Turso-black?style=for-the-badge&logoColor=white&color=4FF8D2"/>
  </div>
</div>

---

> **Proprietary software.** WOWS is closed-source, developed and maintained by Shain Studio. This repository is private; it is documented here for the people building it, not as an open template to fork.

## Table of Contents

1. [Overview](#overview)
2. [Tech stack](#tech-stack)
3. [Features](#features)
4. [Local development](#local-development)
5. [Repository map](#repository-map)

## <a name="overview">Overview</a>

WOWS is a full-stack market-analysis and paper-trading platform: licensed TradingView charts (not the free embed widget), live streaming quotes, an AI analyst grounded in a user's own watchlist and portfolio, price alerts, and a simulated brokerage with real margin/order logic — all served from one Next.js application.

It's built to feel like a professional trading terminal without asking anyone to install one. Public sign-up is available during the beta preview; market data, charts, and search are open to everyone.

For how it's actually built — subsystems, data flow, background jobs, design decisions — see **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**.

---

## <a name="tech-stack">⚙️ Tech Stack</a>

- **[Next.js 16](https://nextjs.org/docs)** (App Router, Turbopack) on React 19 — Server Components, Server Actions as the primary write path, and a handful of Route Handlers where a non-Action HTTP surface is required.
- **[TypeScript](https://www.typescriptlang.org/)** in strict mode across the app.
- **[MongoDB](https://www.mongodb.com/)** via Mongoose for user data, watchlists, alerts, paper-trading state, and AI conversation history.
- **[Turso](https://turso.tech/) / libSQL** as a warm cache of daily bars for the curated symbol set, so a chart's opening view doesn't have to wait on a live provider round trip.
- **[Better Auth](https://www.better-auth.com/)** for email/password auth, sessions, and account lifecycle.
- **[Inngest](https://www.inngest.com/)** for durable lifecycle/digest email and nightly cache warming. The always-on paper worker owns order fills, margin checks, and price-alert sweeps.
- **TradingView Advanced Charts** — the licensed, self-hosted charting library — fed by a custom UDF datafeed built on top of Finnhub, Yahoo Finance, and exchange candle providers.
- A native **crypto market engine** normalizing public quotes, trades and order books from Binance, OKX, Bybit, Bitget, Kraken, HTX, Crypto.com, Bitvavo and Upbit. Market Pulse aggregates a five-venue server-side subset; native candle history powers trends and technical analysis.
- **Google Gemini + Groq**, with multi-key rotation and provider failover, powering the AI Analyst and generated email copy.
- **[TailwindCSS v4](https://tailwindcss.com/)** + shadcn/Radix primitives for UI, on a themeable design-token system (light/dark).
- **[Resend](https://resend.com/)** for transactional, alert, and digest email.
- A standalone **stream-worker** service (see [`services/stream-worker`](./services/stream-worker)) that holds the Finnhub/Binance WebSocket connections Vercel's serverless functions can't, and re-broadcasts ticks over SSE.

## <a name="features">🔋 Features</a>

#### Market dashboard
A single view of the market: indices, a live-updating chart, top movers, your watchlist, and the day's headlines.

#### Crypto markets
A multi-exchange terminal with nine-venue live market data, a currency-safe venue ladder, native order books and trade tape, five-venue Market Pulse aggregation, real exchange-candle trends, technical gauges, screener metadata and a normalized crypto news feed.

#### AI Analyst
A streaming chat analyst (Gemini, failing over to Groq) that can see the asking user's own watchlist, portfolio, and recent news when asked about them — so "should I be worried about this position" is answered against the position that actually exists, not a generic template. Conversations are saved and reloadable.

#### Advanced charting
The licensed TradingView Advanced Charts engine, self-hosted — full indicator and drawing-tool support, saved layouts, on any stock or crypto symbol — backed by a live SSE tick stream where available and a poll fallback everywhere else. A synced multi-chart grid and a side-by-side comparison view sit on top of the same datafeed.

#### Paper trading
A simulated brokerage with a margin account (Reg-T style), market/limit/stop orders, day/GTC time-in-force, realistic commission and slippage, and an always-on background engine that fills resting orders and runs margin checks every few seconds — whether or not anyone has the tab open.

#### Watchlists & price alerts
Multiple named watchlists, and price/volume alerts that are evaluated in the background and delivered by email, not dependent on a browser session staying open.

#### Search, directory & comparison
Cross-provider symbol search, a curated directory browsable by sector and exchange with live market-session status, and a canonical `/compare` view for putting two symbols side by side.

#### News & market calendar
Aggregated financial news, plus an economic and earnings calendar.

---

## <a name="local-development">🤸 Local development</a>

**Prerequisites**

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/en) 22.23.4 or a newer patched 22.x release (`.nvmrc` pins the tested version)
- npm

**Install**

```bash
git clone <repository-url>
cd WOWS
nvm install
nvm use
npm ci
```

Worker Dockerfiles pin the same security release. After a runtime update,
rebuild and redeploy every worker image, and redeploy the web app so running
processes pick up the patched dependencies. Updating these files does not
restart an existing production deployment.

**Production releases**

The Vercel configuration disables automatic deployments from `main`. Review
the exact release commit on a separate branch and wait for **App checks** to
pass before approving a production deployment. Record the previous deployment
so it can be restored if the smoke checks fail.

The Inngest Zod override uses the patched root Zod package, which retains
the `zod/v3` entry point required by Inngest 3. Recheck that compatibility when
updating Inngest or Zod.

**Environment variables**

Create a `.env` in the project root:

```env
NODE_ENV=development
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# ANALYTICS — set only in Vercel's Production environment
# NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX

# FINNHUB — search, news, quotes
NEXT_PUBLIC_FINNHUB_API_KEY=
FINNHUB_API_KEY=
FINNHUB_BASE_URL=https://finnhub.io/api/v1

# MONGODB
MONGODB_URI=

# BETTER AUTH
BETTER_AUTH_SECRET=
# Must be an absolute origin with a hostname (no path or trailing auth route).
BETTER_AUTH_URL=http://localhost:3000

# GOOGLE SIGN-IN — OAuth 2.0 Web application credentials, server-only
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# PUBLIC SIGN-UP PROTECTION — both required in Production
# Create the widget in Cloudflare Turnstile for your production hostname.
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=

# AI ANALYST — comma-separated keys; either provider list may hold more than one for rotation
GOOGLE_API_KEYS=
GROQ_API_KEYS=
# Used separately by the Inngest welcome-email job
GEMINI_API_KEY=

# EMAIL — two paid Resend accounts, all server-only. Verify each matching
# domain in its own account and point its signed webhook to:
# /api/webhooks/resend/email or /api/webhooks/resend/e-mail
RESEND_EMAIL_API_KEY=
RESEND_EMAIL_FROM_DOMAIN=email.wows.shainwaiyan.com
RESEND_EMAIL_WEBHOOK_SECRET=
RESEND_E_MAIL_API_KEY=
RESEND_E_MAIL_FROM_DOMAIN=e-mail.wows.shainwaiyan.com
RESEND_E_MAIL_WEBHOOK_SECRET=
WOWS_EMAIL_REPLY_TO=support@wows.shainwaiyan.com
RESEND_ACCOUNT_RATE_LIMIT_PER_SECOND=5
# Transitional only: supported while moving to the two account keys.
# RESEND_API_KEY=

# BLOG CONTENT (optional) — Strapi CMS base URL; blog routes degrade gracefully if unset
NEXT_PUBLIC_STRAPI_API_URL=

# LIVE TICKS (optional)
# Browser-facing URL of the stream-worker service (see services/stream-worker).
# Leave unset and every chart runs on its poll/page-load behavior exactly as before.
NEXT_PUBLIC_STREAM_URL=
# Same worker, reached from the server (order engine, alerts) instead of the browser.
STREAM_WORKER_URL=

# WARM BAR CACHE (optional)
# A Turso/libSQL database holding two years of daily bars for the curated symbol
# set. Leave unset and every request goes straight to the providers instead —
# the cache is purely an accelerator. Accepts a local file for development:
# TURSO_DATABASE_URL=file:./warm.db
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=
```

For Google sign-in, create an OAuth 2.0 **Web application** client in Google
Cloud Console and add these exact Authorized redirect URIs:

- Development: `http://localhost:3000/api/auth/callback/google`
- Production: `https://woww.tech/api/auth/callback/google`

`BETTER_AUTH_URL` must use the matching origin. Google sign-in requests only
the standard OpenID, email, and profile identity scopes; both Google variables
must be present before the provider is enabled.

Get credentials from: [MongoDB Atlas](https://www.mongodb.com/products/platform/atlas-database), [Google AI Studio](https://aistudio.google.com/) (Gemini), [Groq](https://console.groq.com/), [Inngest](https://www.inngest.com/), [Finnhub](https://finnhub.io), [Turso](https://turso.tech/).

**Run**

```bash
npm run dev
npx inngest-cli@latest dev
```

Open [http://localhost:3000](http://localhost:3000).

The live-tick stream worker is a separate optional service — see its own setup in [`services/stream-worker/README.md`](./services/stream-worker/README.md). Without it, charts fall back to their normal poll cycle; nothing else depends on it being up.

## <a name="repository-map">🔗 Repository map</a>

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — how the app is actually built: subsystems, data flow, design decisions, known limitations.
- [`docs/PAPER_TRADING.md`](./docs/PAPER_TRADING.md) — the trading engine's financial math and data model in detail.
- [`services/stream-worker/`](./services/stream-worker) — the standalone live-tick relay service and its own setup/deploy docs.
