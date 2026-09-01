# WOWS Paper Trading Worker

A standalone, long-running Node.js worker responsible for stateful, high-frequency background tasks that cannot survive in a serverless (Vercel) environment. 

## 1. What it does

This worker runs a continuous internal event loop to process tasks asynchronously:

1. **Paper Trading Engine (`worker-loop.ts`)**
   - Sweeps the database every **3 seconds** for unfilled resting orders and margin calls.
   - Fetches current live prices, evaluates the orders, and executes trades almost instantly.
2. **Price Alert Engine (`alert-gate.ts`)**
   - Sweeps the database every **15 seconds** for active price/volume alerts.
   - Identifies triggered conditions and fires off Resend emails to users instantly.
3. **Legacy welcome-email webhook (`index.ts` & `welcome-email.ts`)**
   - Retains an internal `POST /trigger/signup` endpoint for manual/legacy deployments.
   - The canonical signup path now emits `app/user.created` to Inngest, so a frontend signup does not depend on this worker's public URL.

## 2. Why this exists as a separate service

Previously, these tasks were handled by **Inngest** scheduled cron jobs running on Vercel's serverless infrastructure. That architecture had major flaws for a trading app:

*   **Latency:** A high-frequency serverless cron is a poor fit for paper trading. This worker brings resting-order and margin-check cadence down to about 3 seconds, with alerts gated at about 15 seconds.
*   **Timeouts & Costs:** Sweeping thousands of accounts and alerts takes time. Vercel Hobby tier aggressively terminates functions after 10-60 seconds. Furthermore, Inngest charges per invocation step. A 3-second loop on serverless would cost thousands of dollars a month. 
*   **The Fix:** By moving this to a standalone micro-container (e.g., Northflank), the process can run an infinite `while(true)` loop holding a persistent MongoDB connection for a flat monthly rate of a few dollars.

## 3. How it gets prices (Fast Path vs Slow Path)

Because this worker needs to evaluate prices every 3 seconds, blindly hitting Yahoo Finance APIs would result in severe rate-limiting. It uses a dual-path pricing model (see `lib/live-price-cache.ts`):

*   **Fast Path (Zero Latency):** If `STREAM_WORKER_URL` is configured, it sends an internal HTTP request to the `wows-stream-worker` `/quote` endpoint. Because the stream worker maintains live WebSockets to Finnhub/Binance, it returns the exact millisecond-accurate price directly from its RAM without making a single external API call.
*   **Slow Path (Fallback):** If the stream worker is unreachable or doesn't have the symbol cached (i.e. nobody is looking at the chart for it right now), the paper trading worker safely falls back to direct Yahoo Finance API batch requests.

## 4. Architecture / Code Flow

*   **`src/index.ts`:** Entrypoint. Initializes the database connection and spins up a tiny HTTP server on Port 8787 for `/health` and the legacy `/trigger/signup` webhook.
*   **`src/worker-loop.ts`:** The heartbeat of the worker. Uses `setTimeout` to safely iterate a loop every 3 seconds without overflowing the call stack.
*   **`src/session-watcher.ts`:** Monitors market hours. Wakes up the worker to begin processing orders at the market open and pauses processing when markets are closed to save CPU/Database I/O.
*   **Shared Code:** The worker heavily imports from `../../../lib/` and `../../../database/`. It deliberately reuses the exact same Mongoose models and execution logic as the Next.js frontend to guarantee consistency.

## 5. Required Environment Variables

To run this worker in production, the container MUST have these injected:

*   `MONGODB_URI` (Production Atlas database)
*   `RESEND_EMAIL_API_KEY`, `RESEND_E_MAIL_API_KEY` (server-only Resend account keys; the alert dispatcher chooses a healthy account and persists its choice). `RESEND_API_KEY` remains a temporary migration fallback.
*   `GEMINI_API_KEY` (For personalizing Welcome emails)
*   `ALPACA_API_KEY` / `ALPACA_API_SECRET` (Required by shared pricing libs)
*   `FINNHUB_API_KEY` (Required by shared pricing libs)
*   `STREAM_WORKER_URL` *(Optional, but highly recommended for fast-path pricing)*
*   `PAPER_WORKER_WEBHOOK_SECRET` (Only required if the legacy `/trigger/signup` webhook is enabled)

## 6. Deployment Instructions (Docker)

Because this worker imports files from the repository root (e.g., `lib` and `database`), the Docker build context MUST be the repository root, not the worker directory.

**Dockerfile Path:** `services/paper-trading-worker/Dockerfile`
**Build Context:** `.` (The repository root)

**Vercel Configuration:**
The frontend does not require a public worker URL for signup emails; it emits the `app/user.created` event to Inngest. Keep the legacy webhook private or remove it once any old deployment no longer uses it.
