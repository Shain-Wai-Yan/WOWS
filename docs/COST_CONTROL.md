# WOWS cost-control rollout

## Incremental candles, telemetry, and news rollout

1. Deploy the web readers before enabling `WARM_CACHE_INCREMENTAL_WRITES=true` on the Inngest worker. Readers support existing base rows while the writer initializes the new tables. Disable the flag to return to nightly full replacements. Keep delta-capable readers deployed until the stored series have been replaced by the full writer.
2. Deploy the bot build that assigns a stable ID when it queues each telemetry event. Verify the bot can reach the paper worker over the private network. Set `PAPER_TELEMETRY_INGEST_ENABLED=true` on that worker with the existing bot auth, registration, backup-gate settings, and Redis credentials. Point `WOWS_TELEMETRY_BASE_URL` to that endpoint and verify freshness and event retries before turning off `TELEMETRY_INGEST_ENABLED` on Cloud Run. To roll back, enable Cloud Run ingress before restoring the bot's previous origin.
3. Keep hourly news refresh and set `NEWS_CONDITIONAL_RSS_SOURCE_IDS` to a small list of measured market RSS sources for the pilot. Use feeds that are collected only by the market pipeline to preserve shared fetches for crossover publishers. Compare successful refreshes, Cloud Run traffic, and feed freshness before widening the pilot.
4. Compare matching weekdays after the workload changes. Include candle refresh duration, Turso rows read and written, Cloud Run network bytes and billable time, telemetry freshness, and Inngest retries. Use these results to assess a separate concurrency-16 trial.

## Current state — November 19, 2026

The owner-authorized news/telemetry cutover and stock caching were deployed on November 15. Vercel reads stored news; the bot sends telemetry directly to Cloud Run. Historical Active CPU savings remain unverified because the current Vercel plan restricts metric history. Free plan membership is not proof of remaining capacity. The account-wide financial gate remains closed and automated reconciliation remains disabled pending complete billing/provider evidence.

The November 19 implementation adds deterministic snapshot comparison with atomic check metadata, cache-expiry renewal without redundant payload uploads, security-boundary secret bundles, persistent controller hysteresis, conditional service updates, standardized evidence artifacts, and an external bot soak observer. See [execution requirements](COST_CONTROL_EXECUTION.md). Bot OOMs were confirmed through Northflank health history; the outbox's SQLite context manager committed transactions without closing connections. The fix explicitly closes connections on every path. No trading rule or numerical precision change is required.

Current controller recovery requires two complete measurements at least one hour apart: off recovers only to hourly below 80%; hourly recovers to normal below 65%. Degradation remains immediate at 70%/85%, with unknown/stale evidence selecting off when enforcement is enabled. Observation failures interrupt the stability window; they do not stop trading. `scripts/cost-report.mjs` emits before/after JSON and Markdown with explicit confidence and coverage. `scripts/bot-soak.mjs <commit> <private-output-prefix>` observes resource logs and restart history without modifying production.

`node --env-file=.env scripts/cost-provider-observations.mjs /tmp/provider-observations.json` privately uses configured Redis/Turso database credentials for read-only operational measurements. It never promotes database memory, unspecified-window command counters or SQLite allocation estimates into verified account-wide billing evidence. Output is permission-restricted and always marks financial-gate eligibility false; unavailable observations are null rather than zero.

The real Next production-cache fixture exposed build-blocking cache-isolation advisories in 16.4.3. Next, its matching third-party package and ESLint configuration were patched to 16.4.5, the minimal patched version for [GHSA-mfr8-8qww-v76h](https://github.com/advisories/GHSA-mfr8-8qww-v76h) and [GHSA-vc7v-qv4w-wrv8](https://github.com/advisories/GHSA-vc7v-qv4w-wrv8). The production-cache fixture then passed. This patch is not a general dependency-security audit or a claim that unrelated package findings are resolved.

Worker startup loads six allowlisted JSON bundles before importing application modules. Legacy individual bindings remain compatible for rollback; conflicting values or cross-boundary fields fail startup without printing credentials. Deployment preserves the existing news cadence and enforcement state instead of resetting them on every build. Disable superseded secret versions only after the replacement revision handles real telemetry/news successfully; never destroy them. Rollback re-enables the recorded old versions before restoring the saved service configuration.

Snapshot readers accept legacy JSON and a bounded versioned gzip storage encoding. Writers remain uncompressed unless `NEWS_SNAPSHOT_COMPRESSION_ENABLED=true` is explicitly set on Cloud Run **after the reader release is live**. Public API shapes are unchanged. Production payload measurements on November 19 showed roughly 402 KB → 118 KB (global) and 545 KB → 197 KB (crypto) using level-one gzip plus base64; these are measured payload sizes, not billed egress savings. Collection was reduced manually to hourly under the owner's $0 preference while complete financial evidence remains unavailable.

Before rolling back to a reader predating compression: set the collection schedule off, re-sync Inngest, verify no news run remains active, and disable the compression flag. With private database/Redis environment credentials, run `node --experimental-strip-types --env-file=.env scripts/news-storage-encoding.mjs` for a dry run, then add `--apply --confirm-writer-paused`. Only after successful durable conversion and deletion of the two news cache keys may legacy readers be restored. The helper is idempotent; it does not alter news content or unrelated Redis keys.

The following sections retain the original pre-deployment design and baseline for reference; statements about local-only work or absent deployment describe that historical stage.

## Historical implementation and baseline (before the November 15 rollout)

## Phase 1 local implementation (not activated)

The global market-news reader (`getMarketStories`) and legacy stock-news action (`getNews`) now read stored coverage only. Public refresh bypasses process memory, not storage or the financial gate. Missing ticker coverage returns an empty result instead of starting Yahoo/RSS/Finnhub work or substituting unrelated global stories. This intentionally reduces coverage until worker snapshots and separately budgeted ticker enrichment are available.

The reader deduplicates concurrent storage requests, briefly caches empty results, and retains its last good data on storage outages. It reads `news_snapshots` first and falls back to existing `news_stories` without a seven-day cutoff for migration compatibility. Reads never create tables or prune records. The explicit worker writer creates its snapshot table and atomically replaces one durable row; failed writes and empty collections retain the prior snapshot. Redis publication follows successful durable persistence and has a one-hour TTL; durable snapshots do not expire.

The optional `market-news-refresh` function uses one durable step, concurrency one, one retry, a 30-second collection deadline, at most eight concurrent feeds, at most 2 MiB and 100 items per feed, and no routine AI enrichment. Provider requests receive the deadline signal; timed-out partial collections are not published. Source refresh intervals are respected within a warm worker instance (not a distributed guarantee).

Activation is deliberately absent by default. **After Phase 0 passes**, deploy the worker first, set `NEWS_REFRESH_BUDGET_APPROVED=true` and `NEWS_REFRESH_SCHEDULE=15m` on Cloud Run, and re-sync Inngest. `K_SERVICE` must identify Cloud Run and `VERCEL` must be absent. Confirm all existing functions remain registered and run/observe one successful refresh before deploying the read-only Vercel changes. Never deploy the changed Vercel reader first. The approval flag is an operator attestation, not an automated billing check.

For manual degradation, change the schedule to `hourly` or `off` and re-sync Inngest; `off` actually removes this function from the registered graph. An environment change alone does not remove the remote cron. Snapshot persistence failures propagate to the durable step for retry. Default registry IDs and existing five functions are unchanged while news refresh is off.

The crypto pipeline and workstation reads are now covered by the worker/read separation described below. Actual production CPU savings remain unmeasured because nothing has been deployed. The read-only global market-news graph is tested to exclude collection/AI/provider-adapter imports. Stock caching, telemetry cutover and cost reconciliation are prepared locally below; none is deployed.

## Crypto-news pipeline: local implementation

Crypto collection now shares `market-news-refresh` and its **single** `collect-and-persist` durable step with global market news. There is no second cron, function registration or step per article/feed. Both pipelines finish independently; successful snapshots remain persisted if the other fails and the step retries. The existing schedule/enforcement controls apply to both pipelines. Resource forecasts must include the additional provider requests, storage and worker compute; unchanged Inngest step count does not mean unchanged resource usage.

The worker fetches Finnhub crypto/general categories (100 items each) and five publisher feeds (60 items each), with six-second request timeouts and a 20-second collection deadline. Responses are byte-limited while streaming, before JSON/XML parsing. The archive is restored from durable data across cold starts, normalized, deduplicated and clustered with a 600-item input cap. Cluster token sets are reused instead of re-tokenizing every comparison. Crypto snapshots are capped at 750,000 encoded bytes and atomically replace the `crypto` row in the existing snapshot table, independently of the global `latest` row. Redis is a disposable one-hour read cache; empty collections, aborted work and failed writes preserve the preceding durable snapshot.

Crypto API and workstation reads load memory/Redis/Turso snapshots only. They never import provider adapters, normalization/clustering code or the market-pulse aggregator. `refresh=1` refreshes stored data at most every 15 seconds, not provider data; ordinary memory reads cache for a minute, including empty results. A warm process retains its last successful snapshot during storage outages. A cold database without a published crypto snapshot returns an empty feed rather than secretly collecting data. When the owner chooses deployment, populate and verify both worker snapshots before switching the application readers.

Symbol, macro, asset-tab, search and pagination behavior is preserved. Bare stablecoin watchlists now normalize correctly, default asset-tab counts match its filtered feed, and user mention counts are reconstructed per query rather than stored. Fresh existing market-pulse state may supply price-change badges, but news reads never trigger an exchange scan. If that state is absent or stale, price changes are null rather than fabricated or refreshed at news-request time. Workstation company-news fallback collection is removed for all users; missing stored ticker coverage no longer triggers Finnhub.

Local pipeline tests use mock provider responses and a real in-memory SQLite database. They cover ingestion through API/workstation reads, archive restoration, last-good data, malformed/provider-size limits, aborts, failed writes, Redis outages, filtering and user isolation. Bundle checks verify that API/workstation reader graphs exclude collectors and the pulse refresh graph. The standalone worker still builds/boots and retains the same function IDs. No production data, cron, deployment, push or secret was changed to perform these tests.

## Phase 2 local implementation: public stock caching

`lib/stock-page-data.ts` contains page-specific public cache boundaries: quotes and stored news five minutes, profiles 24 hours, and financial metrics one hour. The financial metrics source already caches hourly, so an outer five-minute cache would not make EPS/P-E fresher; this implementation preserves that source cadence. Other callers, historical-financial widgets, live charts, order prices, watchlists and portfolios retain their existing data policies.

The stock route uses five-minute ISR, explicit `dynamicParams=true`, and `dynamic='error'` under this app's existing caching model. All storage/provider reads occur inside the public data-cache boundary. Unexpected request-time data should fail validation instead of turning the route dynamic. Sessions, headers and user IDs never enter these loaders. International exchange-qualified symbols remain distinct and do not resolve US company profiles or unrelated US ticker news.

A real Next.js production fixture imports the actual loader with local provider substitutes. It builds curated pages, serves an unseen symbol on demand, checks different session cookies, and verifies repeated visits do not repeat upstream requests or produce static-to-dynamic errors. This avoids spending production provider quotas during validation. A deployed observation period is still required to establish actual CPU savings and cache-hit changes.

## Phase 3 local implementation: telemetry and bot

Shared authentication and telemetry handlers are in `lib/bot-trading/`. The Vercel GET/POST route delegates to them and remains available for rollback. The worker has a direct POST handler at `/api/webhooks/bot/telemetry`, disabled by default. It checks authentication before reading the body/loading persistence, limits bodies to 256 KiB and five seconds, returns `no-store`, and preserves the shared JSON/status contract, registration checks, 50-event cap and backup-maintenance 503 response. It does not dispatch through Inngest or import the trading order engine.

After financial review and the owner-selected deployment checks, configure the worker with the same bot IDs, key and database as WOWS; set `BACKUP_GATE_ENABLED=true` and the matching backup-control database. Enable `TELEMETRY_BUDGET_APPROVED=true` and `TELEMETRY_INGEST_ENABLED=true`. Startup rejects missing authentication, registration, MongoDB or backup-gate configuration. Do not change fills or reconciliation routing.

The adjacent **WOWS Crypto Bot** repository (`/Users/shainwaiyan/Vs code/WOWS Crypto Bot`) is now inspected and updated. V3 previously sent from both the 60-second background reporter **and every bot loop**; the loop dispatch is removed. The client itself enforces a 60-second minimum routine interval across all callers and serializes concurrent sends. All strategy versions now honor `HEARTBEAT_INTERVAL_SEC` (60 by default, bounded to 60–120). Critical events wake the reporter independently; bursts are coalesced with a five-second minimum. Batches are at most 50 events and 240 KiB of encoded JSON, with bounded queues/details and retry backoff. Failed batches are retained; ambiguous timeouts can cause duplicate event delivery.

Bot `WOWS_TELEMETRY_BASE_URL` defaults empty, retaining the old origin during the heartbeat-only observation phase. After enabling/testing Cloud Run, set it to the worker's HTTPS origin and redeploy the bot. `WOWS_BASE_URL` remains the fills/reconciliation destination. The client never follows redirects or silently falls back to Vercel after a worker failure. Docker Compose passes both the separate URL and heartbeat interval. No bot deployment or production config was changed by these source edits.

## Phase 4 local implementation: opt-in cost reconciliation

`npm run cost:reconcile -- /path/to/evidence.json` is a dry run by default. It shares validation with Phase 0 and computes a mode using the maximum account-wide forecast ratio. At 70% it requests hourly collection; at 85% it requests no collection. **Missing/stale/invalid financial evidence selects off**, a more conservative default than hourly collection. Runtime collection also checks evidence expiry when enforcement is enabled. Daily operation does not require repeating the Vercel performance baseline export; the initial gate still does.

The `--apply` mode requires an explicit `COST_CONTROL_INITIAL_GATE_PASSED=true` attestation and an Inngest API key/signing key. It reads the existing remote registry and service, refuses unknown active functions, incomplete registries, unexpected app identities and split/pinned revision traffic, then merges only the schedule/enforcement/evidence environment variables. It preserves images, secrets and resource configuration. It syncs Inngest through the official v2 app-sync API and verifies all five original functions plus the requested news cron (or its absence). A failed sync is an error, not a reported success. See the [official API specification](https://api-docs.inngest.com/api-specs/v2.json).

The opt-in GitHub Actions workflow runs daily at 00:15 UTC (06:45 Myanmar), with a 15-minute upper bound and no dependency installation. Enable its two repository variables `COST_CONTROL_ENABLED=true` and `COST_CONTROL_INITIAL_GATE_PASSED=true` only after the reviewed gate and rollout. Configure `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_COST_CONTROL_SERVICE_ACCOUNT` for OIDC access restricted to this service, including impersonation of its existing service account. No IAM roles or identities are created by this change.

Supply `INNGEST_COST_CONTROL_API_KEY` and refreshed `COST_CONTROL_EVIDENCE_JSON` as repository secrets. The latter is the reviewed evidence JSON, not application credentials. It must be refreshed at least daily from real provider reports; this workflow does **not** invent usage or automatically obtain inaccessible billing/Redis/Turso reports. GitHub Actions minutes are an additional required free-tier budget category. Set Cloud Run `NEWS_REFRESH_OPERATOR_ENABLED=true` and its reviewed news-budget flag to permit automated recovery; an operator stop sets this latch false so the controller cannot re-enable collection accidentally.

On each apply, current evidence is stored as `COST_CONTROL_EVIDENCE_B64` with `COST_CONTROL_ENFORCEMENT=true`. Base64 is transport encoding, not encryption; never include API keys or application secrets in evidence. Missing or expired evidence stops expensive collection immediately at execution time; a remote cron can still invoke the step until the controller completes its sync. Verify failures and retry the sync rather than assuming an environment update alone removed the schedule. Critical telemetry and lifecycle functions are preserved.

Secret consolidation, image cleanup policies, provider-report ingestion credentials, production IAM/secret bindings and staged observation remain operational work behind the financial gate. No secrets were bundled, rotated or disabled and no workflow was activated. Crypto collection is now included in the existing news refresh cycle.

### Baseline collected November 15, 2026

Read-only `gcloud` inventory found:

| Item | Observation | Interpretation |
| --- | --- | --- |
| Billing-account projects | `wows-512514` and `midyear-grid-460201-n2` | Account-level free allowances must include both projects |
| WOWS Cloud Run | One worker in `us-central1`; 1 vCPU, 1 GiB, concurrency 8, request-based billing, startup CPU boost enabled | No minimum instance annotation; revision maximum 2, service maximum 20 |
| Billed-instance-time monitoring | 406.821 seconds month-to-date | Monitoring aggregate, not an invoice or direct vCPU/GiB-second total; startup boost and historical revisions require reconciliation |
| Requests | 118 month-to-date | Cloud Monitoring aggregate |
| Sent-network traffic | 77,843,268 bytes month-to-date | Includes sent network traffic; not equivalent to chargeable internet egress |
| Artifact Registry | 151,410,068 bytes in `wows-workers` | Current size, not month-integrated storage or billing-account total |
| Secret Manager | 16 enabled versions across 16 secrets | Review replicated locations, version lifetime, free allowance and access operations; no secret contents were read |
| Builds | Three global builds this month | Need eligible machine-type minutes, regional builds and source-bucket storage accounting |
| Existing budget | USD 1 monthly, notification thresholds 50%, 90%, 100% | Listed configuration has no demonstrated spend enforcement; not proof of zero cost |
| Other project's inventory | Service, registry and secret reads unavailable; monitoring returned no points | Unknown, not zero; do not enable APIs to complete an audit automatically |
| Vercel CPU API | `payment_required` / Observability Plus required | Obtain available CPU, invocation and duration totals through dashboard/export; do not upgrade as part of this work |
| BigQuery billing exports | Dataset listings returned no visible datasets in either project | No invoice/export source was discoverable through these project listings |

User-reported: Inngest approximately **301 / 50,000 executions**; Upstash and Turso are on free plans, with substantial Turso storage remaining. Record these as approximate reports, not verified billing-cycle exports. Inngest cycle dates, events, spans, retry accounting and the other providers' measured consumption remain unverified.

### Required evidence before rollout

- GCP invoice/current-cost breakdown, free-tier credits separated from promotional credits, and complete scope of both billing-account projects.
- Allocated CPU/memory usage and current-month forecasts including startup/shutdown, external I/O waiting, retries, and current/historical instance configurations. Do not reuse Vercel Active CPU accounting for Cloud Run allocation.
- Chargeable egress by destination; logging, build minutes and source storage, month-integrated image storage, secret version/location months and access operations.
- Inngest actual plan/cycle and consumed executions, events and spans; document run/step/failure/retry accounting using provider documentation and actual execution records. Use a controlled test only if the records are insufficient, within verified remaining quota.
- Upstash request and storage totals/limits; Turso row reads, row writes and storage; each external provider's applicable quota; GitHub Actions minutes for the optional daily controller. Add separate evidence rows for independent provider limits.
- Vercel CPU, invocation and duration totals, comparable observation windows and traffic volume. CDN request counts alone cannot pass the performance baseline requirement.

## Repeatable inspection and gate

```sh
rtk npm run cost:baseline -- collect /tmp/wows-cost-baseline.json
rtk npm run cost:baseline -- template /tmp/wows-cost-evidence.json
rtk npm run cost:baseline -- check /tmp/wows-cost-evidence.json
rtk proxy node --test tests/cost-budget.test.mts
```

Set `VERCEL_CLI` to an already-installed Vercel executable if it is not on PATH. The collector does not install packages, enable APIs, read secret payloads, or change cloud configuration. It writes metadata to the requested local report, never authentication tokens or environment values. It covers global Cloud Build inventory only; regional builds, Cloud Run jobs, invoice totals and providers still require reconciliation. Empty monitoring results are explicitly unavailable, not evidence of zero usage.

Use `rtk npm run cost:baseline -- capture-vercel <directory>` to record the last completed 15-minute Vercel window. Use `watch-vercel <directory>` for 72 hours of local capture. Start a new directory for each deployment and keep the machine awake. Each file records route CPU, invocations, and aggregated request counts, cache outcomes, and deployment IDs. Missing or truncated data marks its window incomplete. Compare the same hours and market conditions before and after rollout, and track Build CPU separately in Vercel Usage.

The Vercel collector uses the repository's `.vercel/project.json` link and records the project and organization IDs in each window. To target a project from an unlinked checkout, set both `VERCEL_PROJECT_ID` and `VERCEL_ORG_ID`.

Evaluate at least three comparable nights. The targets for this pass are a 30% reduction in comparison-route Active CPU per 1,000 comparison requests and projected total monthly Active CPU below 2 hours 48 minutes.

Track `/api/logo` and `/api/markets/screener-fundamentals` by requests, cache outcomes, and Active CPU. Standard curated equity logos use the Next.js Data Cache for rendered PNGs. Curated fundamentals use one bounded Redis hash with hourly successful entries and five-minute missing entries. Check Runtime Cache and Redis usage alongside CPU to account for the work shifted to these caches.

Fundamentals give each Redis HTTP request 150 ms and write the shared cache after responding. A failed cache operation pauses further attempts on that function instance for ten seconds. The browser limits missing daily history fallbacks to 16 per screener load and keeps the available batches on partial failure.

The template intentionally fails. All measured evidence must be at most 24 hours old. Each usage row requires:

- `name`: one of the template resource categories; repeat a category for independent constraints (for example each provider's daily requests and monthly tokens).
- `scope`, `scopeComplete`, `unit`, `source`: reviewed account-wide coverage and traceable export/report, with consistent units for all numbers. Never partition a shared allowance into independent full allowances per project.
- `periodStart`, `periodEnd`: the provider's current reset window, in RFC 3339. Daily quotas use their actual daily window; do not compare daily consumption with a monthly grant.
- `allowance`, `consumed`, `baselineForecast`, `proposedIncrement`: measured grant, consumed usage, forecast for existing work over that entire window, and incremental work for the proposed phase. Include failures, retries and burst scenarios. Forecasts cannot be below measured usage.

`billing.freeTierOnly` means zero costs have been verified without relying on trial/promotional credits; `allProjectsVerified` is a reviewer attestation after inspecting all attached projects. `inngestAccountingVerified` requires actual accounting verification, not a guessed multiplier. `vercelBaseline` requires measured CPU milliseconds, invocation count, duration milliseconds, the observed period and source.

The checker rejects missing/stale evidence, nonnumeric or negative values, expired periods, nonzero/unexplained charges and forecasts at or above 70% of any allowance. The inventory does not auto-populate an attestation. A successful check is a review aid, **not** an authorization token, automatic deployment hook, spend cap or proof that supplied forecasts are truthful.

For a 30-day month, quarter-hour news means 2,880 runs plus 2,880 durable steps = 5,760 nominal executions. Reserve another 5,760 conservatively for one retry per run/step until actual retry accounting is verified. A 31-day month has 5,952 nominal executions. Add existing lifecycle, email, warm-cache and regime workflows; never treat the account quota as dedicated to news.

## Staged rollout after the gate passes

1. **News:** existing Cloud Run worker, quarter-hour schedule, one durable step, concurrency one, one retry, bounded collection. Store successful snapshots before completion and preserve the last good snapshot on failures. Vercel reads stored data only, including refresh requests; no provider collection or database maintenance on the read path. Optional ticker enrichment and routine AI enrichment stay disabled. Verify the complete Cloud Run Inngest registry before disabling Vercel execution. Measure errors, freshness and CPU after the owner chooses deployment.
2. **Stock pages:** page-specific caches: profiles 24 hours, existing financial metrics one hour, quote summaries and stored news five minutes. Historical financial widgets retain their source policy. Keep live charts unchanged. Never cache sessions, portfolios or account data publicly or alter trading-price freshness. Test two users and an anonymous visitor. Verify there are no static-to-dynamic errors in local checks, then monitor after deployment.
3. **Heartbeats:** locate the bot deployment and reduce routine heartbeats to 60 seconds while preserving immediate critical events and the three-minute stale threshold. Validate the heartbeat rate locally, then confirm it after the owner-selected rollout.
4. **Telemetry:** re-run the financial gate. Add ingestion to the existing Cloud Run worker; extract dependency-light shared validation/authentication/persistence rather than importing the Next route graph. Preserve payloads, status codes, backup-write protection and database records. Switch the bot directly without Inngest or a Vercel proxy. Keep the old POST endpoint until the owner is satisfied with the cutover measurements.
5. **Enforcement:** ship manual stop controls and bounded requests with every phase. Activate the daily reconciliation workflow only after verified provider-report inputs and permissions are available. At 70% projected usage, disable enrichment and switch collection to hourly; at 85%, remove optional cron registrations and serve stored data. Merely returning “skipped” still consumes scheduled executions. Unknown usage selects no optional collection. Prioritize lifecycle and critical events. These controls cannot guarantee critical operations under unlimited traffic within a finite free grant.

Secret consolidation is a separate migration after the gate: review service access and independent rotation first, never grant the shared worker unrelated credentials, validate replacement bundles before retiring old versions, and count overlap/locations/access operations. No production credential was changed during this baseline.

Capture comparable windows before/after each phase: Vercel Active CPU, invocations, duration, route volume, stock errors/cache outcomes, global market-news collection count on Vercel (must become zero), Cloud Run allocated resources, and Inngest usage. Record absolute and traffic-normalized measurements. Registry mutations are tested with mock APIs; production reconciliation and actual cost savings remain unverified until deployment and observation.
