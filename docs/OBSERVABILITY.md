# WOWS Founder Control Center

WOWS uses Grafana Cloud as a visualization, alerting, and telemetry layer. It
does not use Grafana as a product database. Users, sessions, trades, alerts,
email state, backup runs, and durable usage accounting remain authoritative in
MongoDB and the existing WOWS stores.

## Data paths

```text
Next.js ── sampled + sanitized OTLP traces ───────────────► Grafana Cloud

Paper worker ── /metrics ──┐
Stream worker ── /metrics ─┼── Grafana Alloy ────────────► Grafana Metrics
Product exporter ─ /metrics┘

MongoDB / provider APIs ── product exporter or poller ───► Grafana Metrics
```

The product exporter runs as `services/observability-collector`. It polls only
authoritative stores and systems that cannot push. It keeps producing durable
daily rollups even when Grafana is unavailable. Every telemetry write is
fail-open so monitoring can never block authentication, paper trading, alerts,
email, or backups.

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

Next.js tracing uses a 10% parent-based sample by default. The privacy processor
uses a strict allowlist before the exporter sees a completed span. Do not add a
trace attribute without adding a privacy test first.

## Initial Grafana Cloud setup

1. Create a Grafana Cloud Free stack and an email contact point.
2. From the OpenTelemetry connection tile, copy the OTLP endpoint and Basic
   authorization header into the Vercel variables shown in `.env.example`.
3. Create a metrics-publisher access policy token and configure the Alloy
   remote-write variables on Northflank.
4. Generate one strong pseudonym key and one separate metrics bearer token.
   Add both to the Next.js app and relevant Northflank services.
5. Deploy the observability collector with its Dockerfile, then deploy Alloy
   with `observability/alloy/Dockerfile`. Targets are `host:port`, without a URL
   path; Alloy automatically requests `/metrics`.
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

## Deployment checklist

- Vercel: OTLP variables and `OBSERVABILITY_PSEUDONYM_KEY`.
- Paper and stream workers: `OBSERVABILITY_METRICS_TOKEN`.
- Product exporter: MongoDB, Redis/Turso when monitored, pseudonym key, metrics
  token, public app URL, and explicitly configured capacity limits.
- Alloy: three scrape targets, metrics token, and Grafana remote-write values.
- Grafana: dashboards, recording rules, alert rules, native MongoDB
  Atlas/Redis/Cloudflare integrations, and a tested email contact point.

The collector's `/health` must be healthy, all three scrape jobs must be up,
and a controlled test alert must reach email before the dashboard is considered
production-ready.
