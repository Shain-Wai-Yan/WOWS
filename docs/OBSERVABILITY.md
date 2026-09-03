# WOWS Founder Control Center

WOWS uses Grafana Cloud as a visualization, alerting, and telemetry layer. It
does not use Grafana as a product database. Users, sessions, trades, alerts,
email state, backup runs, and durable usage accounting remain authoritative in
MongoDB and the existing WOWS stores.

## Data paths

The production deployment fits Northflank's two-service free-project limit:

```text
Vercel / Next.js ── sampled + sanitized OTLP traces ─────► Grafana Cloud

Northflank service 1
  Paper worker ─────────────── /metrics ──┐
  Product exporter (same Node process) /metrics/product ─┼─► embedded Alloy ─► Grafana Metrics
                                                        │
Northflank service 2                                    │
  Stream worker ────────────── /metrics ────────────────┘
```

The product exporter is embedded in the paper worker process to avoid a third
service and a second Node runtime. Alloy is a separately supervised process in
the same container. The paper worker is the critical process: if it exits,
Northflank restarts the container. If Alloy exits, the supervisor restarts only
Alloy with bounded backoff, leaving trading and alerts online. The feature is
opt-in through `OBSERVABILITY_EMBEDDED_ENABLED=true`; without that flag, the
paper-worker image starts only the original worker.

The standalone collector and standalone Alloy image remain supported for a
future paid/dedicated topology. They must not be deployed in addition to the
embedded copies, because that would duplicate every scraped series.

The exporter implementation remains reusable through
`services/observability-collector`, while the free-tier deployment exposes the
same implementation from the paper worker. It polls only authoritative stores
and systems that cannot push. It keeps producing durable daily rollups even
when Grafana is unavailable. Every telemetry write is fail-open so monitoring
can never block authentication, paper trading, alerts, email, or backups.

Grafana plan limits were rechecked against the official pricing and usage
documentation on 2026-09-02. The dashboard reads active-series usage from the
special `grafanacloud-usage` data source; it does not estimate that value from
the application scrape.

## Privacy and cardinality contract

Only the bounded labels documented in `lib/observability/contracts.ts` are
accepted. User IDs are HMAC-pseudonymized inside MongoDB activity events and are
never exported as labels. Emails, IPs, symbols, account/order/request IDs,
prompts, responses, portfolios, watchlists, request bodies, query-string URLs,
tokens, and raw error messages are prohibited.

`OBSERVABILITY_PSEUDONYM_KEY` is the preferred independent HMAC key. If it is
temporarily absent, the application falls back to the already-required
`BETTER_AUTH_SECRET` so meaningful activity is not silently stored without an
actor pseudonym. Configure the dedicated key for stable long-term identities.

Next.js tracing uses a 10% parent-based sample by default. The privacy processor
uses a strict allowlist before the exporter sees a completed span. Do not add a
trace attribute without adding a privacy test first.

## Initial Grafana Cloud setup

1. Create a Grafana Cloud Free stack and an email contact point.
2. From the OpenTelemetry connection tile, copy the OTLP endpoint and Basic
   authorization header into the Vercel variables shown in `.env.example`.
3. Create a `metrics:write` access-policy token. Put its remote-write URL,
   username, and token only on the Northflank paper-worker service.
4. Generate one strong pseudonym key and one separate metrics bearer token.
   Put the pseudonym key on Vercel. Put the same metrics bearer token on both
   Northflank workers; it is unrelated to the Grafana access-policy token.
5. Redeploy the existing paper-worker image with embedded observability enabled.
   Its Dockerfile already contains Alloy. Set the stream-worker target to the
   second service's private `host:port` and keep its scheme as `http`. Do not
   create additional Northflank services or run Grafana's Linux install script.
6. Create a Grafana service-account token with dashboard write permission and
   run `npm run observability:provision`.
   When prompted by a dashboard, map `Grafana Usage` to the built-in
   `grafanacloud-usage` Prometheus data source.
7. Load the recording and alert rules in `observability/grafana/rules` using
   Grafana Cloud's documented Mimir rules workflow, then route `critical` and
   `warning` to the email contact point. Resolved notifications stay enabled.

No credential belongs in Git. The dashboard provisioner only prints dashboard
titles and never prints tokens, endpoints, or response bodies.

## Service visibility

Every named technology appears in the Technology Inventory dashboard. Runtime
systems report one of these numeric states through `wows_service_health`:

| Value | State |
|---:|---|
| `1` | Healthy |
| `0` | Down |
| `-1` | Unavailable — configured, but no trustworthy health source is connected |
| `-2` | Not configured |

React, TypeScript, Mongoose, and similar build/library components report version
and configuration status rather than fake uptime. External services stay
`Unavailable` until their native Grafana integration or a credentialed adapter
is connected.

Quota panels use exactly one confidence value: `reported`, `estimated`, or
`unavailable`. A provider without an authoritative quota endpoint never gets a
fabricated percentage. Account-specific provider adapters can be added later
without changing the metric contract.

Provider state is evidence-driven. Application adapters durably record bounded
request counts plus last-attempt, last-success, and last-failure timestamps in
MongoDB. A recent success reports healthy, a newer recent failure reports down,
and old evidence becomes unavailable instead of pretending the provider is
still healthy. The exporter publishes current-UTC-day request accounting as an
estimate. It uses `reported` quota confidence only when a fresh authoritative
provider response supplied quota data; Resend quota and rate headers are the
first such adapter. Each write is fail-open and each provider is isolated from
the product request it observes.

Direct checks for the public app, MongoDB, Redis, and Turso run concurrently
behind independent five-second deadlines. Their last-check timestamp and probe
duration are exported, so one hung dependency cannot hold the whole scrape
open. Alert rules treat a product snapshot older than five minutes as critical,
and quota alerts consume only fresh provider-reported utilization.

## Northflank two-service deployment checklist

- Vercel: OTLP variables and `OBSERVABILITY_PSEUDONYM_KEY`.
- Stream worker: `OBSERVABILITY_METRICS_TOKEN` only. Its existing provider and
  streaming variables remain unchanged.
- Paper worker: `OBSERVABILITY_EMBEDDED_ENABLED=true`, the same
  `OBSERVABILITY_METRICS_TOKEN`, `WOWS_STREAM_WORKER_METRICS_TARGET`,
  `WOWS_STREAM_WORKER_METRICS_SCHEME=http`, the three Grafana remote-write
  variables, public app URL, Redis/Turso variables when monitored, and explicit
  capacity limits. `ALLOY_GOMEMLIMIT=160MiB` reserves most of the 512 MB free
  service for the Node paper worker. Its existing trading/email/provider
  variables remain intact.
- Do not put a Grafana token on the stream worker, either scheduled job, or
  Vercel. Do not deploy the standalone collector or Alloy image in this mode.
- Grafana: dashboards, recording rules, alert rules, native MongoDB
  Atlas/Redis/Cloudflare integrations, and a tested email contact point.

The Prometheus targets `wows_product`, `wows_paper_worker`, and
`wows_stream_worker` must all report `up == 1`, and a controlled test alert must
reach email before the dashboard is considered production-ready.
