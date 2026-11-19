# Cost-control execution specification

Updated 19 November 2026. Incorporates the external review of the production optimization plan. This document specifies pending work; it is not evidence that the changes have been implemented or deployed.

## Operating constraints

Target: designed for $0 operation, never “$0 verified” without complete account-level financial evidence. Preserve trading calculations, trading coverage, reconciliation, order delivery, authentication, telemetry and durable last-good news. No paid upgrades or resource increases. Degrade optional collection when free capacity cannot sustain its cadence.

## Bot diagnosis gate

Measure the actual cgroup limit, anonymous memory, process RSS, file cache, inactive file cache, reclaimable slab, memory pressure, OOM counters, process start time and container identity together. Do not sum process RSS into cgroup totals: mapped files can overlap. Report total cgroup memory and a cache-adjusted working-set estimate separately; estimates are not RSS measurements.

Live inspection on 19 November found a 512,000,000-byte limit, approximately 331 MB anonymous memory and 164 MB file cache at one sample. That container's memory.events reported zero OOM and OOM-kill events. A later process sample showed Freqtrade RSS of 444,868 KiB with nine threads. Samples are not simultaneous and do not establish a stable trend or exclude OOM in older containers. The earlier provider memory percentage alone does not establish an application leak.

Before modifying the bot, identify termination reasons and distinguish Python restarts from container replacements. Profile the pinned deployed image and effective configuration under the existing limit. Correct only demonstrated lifecycle/retention problems; do not substitute scheduled restarts or an unsupported memory configuration flag.

Validate unchanged decisions and idempotent order recovery. For the 24-hour production soak, report RSS, cgroup total, cache-adjusted working set and OOM counters independently. Target working set below 80% in steady operation and below 90% during startup, with no OOM or unexplained restarts. Cache-inclusive utilization approaching 100% is investigated with reclaim/pressure counters, not automatically classified as a leak. Any unexplained restart resets the soak. Independent worker development may continue during observation.

## Deterministic publication

Use versioned SHA-256 hashes of an explicit content projection for each pipeline. Sort object keys and unordered collections (asset sets and source attribution); sort top-level content by stable identity for comparison. Preserve actual article publication/reporting times and every field that changes public content. Exclude refresh/check times and ingestion-only metadata. Never globally remove every field named publishedAt: crypto article publication time is meaningful.

Track content hash, last successful check and last content publication separately. An unchanged nonempty collection updates check metadata without replacing the large payload. Empty/failed collection does not advance successful-check metadata or overwrite the last-good snapshot. Publish changed content and its hash atomically; make concurrent publication safe. Legacy rows without a hash are migrated compatibly from their stored payload.

Refresh Redis only after durable verification. An unchanged snapshot may renew its cache expiry without re-uploading the body; if the key is absent, repopulate it. Preserve existing public response contracts and collection/read separation. The global refresh already explicitly publishes with a one-hour Redis TTL; changing the helper's three-minute default alone is not a production optimization.

## Financial evidence and controller state

For each provider/account/resource dimension store: verified allowance and unit, billing period, measured consumption, measured-through time, collection time, source, coverage, projected remaining usage and projection method. Reject missing/invalid periods, future timestamps, unknown units, authentication failures and incomplete shared-account coverage. A successful HTTP response alone is not complete evidence.

Financial evidence is fresh for at most 24 hours from its measured-through time, never merely its retrieval time. A billing API with delayed data must disclose that delay and cannot silently refresh the age of old measurements. A configurable window may shorten this limit; extending it requires an explicit policy change. A runtime freshness check stops optional collection even if the external reconciler stops running. It does not disable critical services.

For cumulative resources compute measured utilization = consumed / allowance and projected utilization = (consumed + projected remaining usage) / allowance. For instantaneous limits such as storage/concurrency, use measured occupancy and a separately labeled projected peak, not a time extrapolation of a cumulative counter. Keep dimensions separate. System risk is the maximum valid dimension ratio; missing required evidence produces unknown risk and optional-collection mode off.

Use projected utilization for degradation and retain the limiting provider/dimension in every decision. News cadence is a common conservative lever; explain that it cannot repair unrelated trading or account usage. Never shut down a critical workload to enforce a news budget.

Persist controller mode, transition time, last successful reconciliation identity and recovery candidate. Initial valid decisions use normal below 70%, hourly at 70–85%, and off at or above 85%. Degradation and invalid-evidence transitions are immediate. Recovery requires two successive complete reconciliations with strictly newer measured-through times at least one hour apart: off recovers only to hourly below 80%; hourly recovers to normal below 65%. Recovery moves one level per completed pair. Equality does not satisfy an exit threshold. A failed/incomplete reconciliation clears the recovery candidate. Explicit operator off remains authoritative. A restart must not reset hysteresis, and concurrent reconciliations must not overwrite newer state.

Separate scheduled invocations, run units, step units, retries, events, spans and other functions in forecasts. For a 30-day month at 15 minutes: 2,880 scheduled invocations, 2,880 nominal step units and 5,760 nominal run-plus-step execution units, before retries or other functions. Verify exact account billing rules and totals before activating financial enforcement.

## Deployment evidence and release gates

Each deployment emits a sanitized JSON artifact and a human-readable table with deployment/commit identity, before/after values, units, source, measured window, coverage and confidence. Confidence must be exactly one of Measured, Estimated, Projected, Unavailable or Unverified. Unknown numeric values are null, never zero. Record formulas and assumptions for modeled values. Exclude credentials, user identifiers and raw request bodies.

Required rows: bot process RSS/working set/total memory and restart/OOM counts; snapshot payload bytes and write counts; Redis commands/storage; Turso rows read/written/storage; Cloud Run allocated compute and eligible billed egress; Vercel Active CPU, invocation count and CPU per invocation; Inngest account usage; all limiting allowance forecasts. Compare traffic-normalized windows as well as totals. Do not substitute request reduction for CPU savings or network counters for invoice charges.

Release boundaries: bot diagnosis/fix first; worker publication/traffic changes second; measured Vercel route fixes third; secrets by security boundary fourth; financial enforcement last. Live smoke tests begin immediately after each independent deployment. Soak observation is a later stability gate, not a reason to postpone independent work. Test rollback before disabling superseded secret versions. Unavailable account access remains a named evidence gap, not a fabricated approval or zero balance.

Tests must cover canonical hashes with reordered objects/sets and changed meaningful content, unchanged publication across cold starts, atomic write failure, Redis expiry/miss, both recovery boundaries and dwell conditions, stale/incomplete evidence, operator stops, controller restarts/concurrency, private cache isolation, and order/event recovery without duplicate externally applied effects. Do not claim exactly-once transport: verify durable idempotency at the receiver.
