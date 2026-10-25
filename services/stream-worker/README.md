# WOWS Stream Worker

Fans live trade ticks out to the charts over SSE. Optional: with
`NEXT_PUBLIC_STREAM_URL` unset the app never contacts it and every chart runs on
the 60-second poll it always used.

## Why this exists as a separate service

Finnhub's free tier allows **one WebSocket connection per API key**. This is not
documented; it was measured. Opening a second connection on the same key
silently closes the first:

```
AAPL   0 ticks   open@1118ms | close(1006)@4077ms   ← killed when NVDA connected
NVDA   0 ticks   open@1073ms | close(1006)@4105ms   ← killed when MSFT connected
MSFT  58 ticks   open@1144ms                        ← last one wins
```

So browsers cannot connect to Finnhub directly — the second visitor would
disconnect the first. One process holds the sockets and re-broadcasts. It cannot
live on Vercel, whose serverless functions cannot hold a connection open.

## What the data is, and is not

The free feed is a **single venue**. Measured against the consolidated tape over
the same 120-second window:

| symbol | streamed volume | consolidated | share |
|---|---|---|---|
| AAPL | 11,474 | 183,122 | 6.27% |
| NVDA | 10,297 | 442,369 | 2.33% |
| TSLA | 8,641 | 203,203 | 4.25% |

Prices agree with consolidated data to within **0.03%**, so the price is worth
streaming. Volume is wrong by 15-40x and is **never** used — `lib/live-bar.ts`
carries the polled volume through untouched, and Yahoo remains the source of
truth for all OHLCV. Coverage is also uneven: over 60s, AAPL 112 ticks, QQQ 39,
KO 11, SPY 2, IWM and VOO none at all.

## Capacity

- **50 symbols per key.** Three keys is 150 equity slots.
- Symbols are hashed to a shard so a ticker always lands on the same connection
  and two viewers share one subscription.
- Crypto goes to Binance's public WebSocket instead — no key needed and it costs
  zero Finnhub slots, but it is *not* unlimited: Binance caps a connection at
  **1024 streams**, which the pool enforces the same way it enforces Finnhub's 50.
- Beyond capacity the worker cleanly reports the symbol as rejected and that
  chart stays on its poll.

### Control-message batching

Binance allows **5 incoming messages per second** on a connection, disconnects
one that exceeds it, and warns that repeatedly disconnected IPs may be banned.
A single client subscribing its symbol list — index.ts does that in one
synchronous loop — would put one frame per symbol on the wire at once and blow
straight through that, and every reconnect replayed the same burst.

Subscribe/unsubscribe changes are therefore buffered and flushed once per tick,
and Binance takes many streams in one frame's `params` array, so a whole client's
worth of symbols costs **one** message. Finnhub's protocol carries one symbol per
frame and publishes no per-second limit, so it is unbatched by necessity.

A symbol subscribed and dropped within the same tick sends nothing at all, and
re-subscribing one whose unsubscribe has not flushed yet cancels that instead of
duplicating a stream the far end still holds.

Backoff is only reset once a connection has *stayed* up for 30s. Resetting it on
`open` meant a socket that connects and is immediately dropped — a rejected key,
or exactly the rate-limit disconnect above — would retry at the floor forever
instead of backing off.

After four consecutive failures with no connection ever reaching that 30s mark,
the log names the likeliest cause: **another process using the same API key**.
Finnhub allows one connection per key and silently closes the older one, so two
workers fight indefinitely and each looks, from its own side, like an ordinary
upstream outage.

> ⚠️ **Run exactly one instance.** More than one replica sharing
> `FINNHUB_STREAM_KEYS` will not scale the feed — the replicas will disconnect
> each other continuously. Crypto is unaffected (Binance has no such rule), so
> the symptom is "equities stopped, crypto fine".

## Connection limits

`/stream` is public and unauthenticated, which is right for a read-only feed of
public market data, but the symbol cap alone bounds one *connection*, not how
many a caller opens. So: **200 concurrent connections**, and **10 per caller**.

The per-caller bucket keys on `X-Forwarded-For` only, and its absence means *no*
per-caller limit rather than falling back to the socket address. Behind a proxy
that failed to set the header every connection carries the proxy's address, and
keying on that would read the whole internet as one caller and lock everyone
out — an outage traded for a cap this service does not critically need. The
total cap still applies to unidentifiable callers.

A client whose socket stops draining (a suspended laptop, a dead mobile link) is
dropped once ~1MB is queued unsent, rather than buffering without limit. Its
`EventSource` reconnects when genuinely back, and the poll reconciles the gap.

## Run it

```bash
FINNHUB_STREAM_KEYS=key1,key2,key3 npm start
```

| Variable | Meaning |
|---|---|
| `FINNHUB_STREAM_KEYS` | Comma-separated. The key count *is* the shard count. Works with one. |
| `ALLOWED_ORIGINS` | Comma-separated CORS allowlist. Required in production (for example `https://woww.tech,https://wows.shainwaiyan.com`). |
| `STREAM_WORKER_TOKEN_SECRET` | Required in production. Shared with the app only to generate/verify the stream bearer token. |
| `NODE_ENV` | Set to `production` to enable origin and token enforcement. |
| `PORT` | Default 8787. |

Then point the app at it: `NEXT_PUBLIC_STREAM_URL=https://<host>`. Generate a token with
`STREAM_WORKER_TOKEN_SECRET=<secret> node scripts/generate-stream-token.mjs` and set the
output as Vercel's `NEXT_PUBLIC_STREAM_TOKEN`.

## Endpoints

```
GET /stream?symbols=AAPL,BTCUSDT     text/event-stream
GET /quote?symbols=AAPL,BTCUSDT      JSON: last known price per symbol
GET /health                          JSON: connections, symbol counts, free slots
```

`/stream` opens with a `ready` event naming which symbols were `accepted`,
`rejected` (no capacity) and `unsupported` (no free feed exists), so the client
can label the chart honestly instead of waiting for ticks that are not coming.

Ticks are coalesced into one `event: ticks` frame **per client** per 250ms
flush, carrying every symbol that client watches as a JSON array — not one
frame per symbol. BTCUSDT alone arrives at ~13 trades/second and a chart
cannot render that regardless; the per-symbol coalescing cuts it to ~4/s with
no visible difference, and batching across symbols keeps that cost flat as a
client's watchlist grows rather than multiplying it by symbol count.

`/quote` is the server-side counterpart to `/stream`: a plain JSON snapshot of
whatever this worker last saw for each requested symbol, filtered to ticks no
older than 30s. Built for `lib/live-price-cache.ts` (see the main app), which
uses it as a fast-path ahead of Yahoo for order fills — never a replacement,
always fail-open. A symbol this worker isn't currently streaming, or hasn't
ticked recently enough, is simply absent from the response; the caller reads
that exactly like a cache miss.

## Deploy

**Northflank free sandbox** is the recommended target: its free tier is
*always-on*, so there is no cold start.

**Render free tier** also works but spins down after 15 minutes idle with a
30-60s cold start. SSE traffic resets the idle timer, so it stays warm while
anyone is on the site; the first visitor after a quiet spell gets poll-only
charts for that first minute.

```bash
# Build context is the REPO ROOT — the worker shares lib/stream/ with the browser
docker build -f services/stream-worker/Dockerfile -t wows-stream-worker .
```

The image also includes `lib/market-engine/types.ts`: the shared symbol router
uses its runtime venue registry. The Docker build validates these imports.
`tests/stream-worker-image.test.mts` stages the Dockerfile's copied files in an
isolated directory, starts the real worker entry point and probes `/health`.
This catches dependencies available in a checkout but missing from the image.

## Note on multiple keys

Running several free keys to raise the symbol ceiling may conflict with
Finnhub's terms; their policy on multiple free accounts could not be verified.
The key count is environment-driven, so dropping to a single key — or one paid
key — is a config change, not a code change.
