import { NextResponse } from "next/server";
import { getLatestReleasePointer } from "@/lib/macro/storage/r2";
import { getRedis } from "@/lib/macro/storage/redis";
import { SOVEREIGN_REGISTRY } from "@/lib/macro/registry/sovereigns";
import { WORLD_INDICATORS_SNAPSHOT } from "@/lib/macro/snapshots/world-indicators";
import { CENTRAL_BANKS_REGISTRY } from "@/lib/macro/registry/central-banks";
import { macroEngine } from "@/lib/macro/providers";

export const dynamic = "force-dynamic";

/**
 * Health & Telemetry Probe for WOWS Macro Engine
 *
 * Reports:
 * - Active R2 release ID & freshness
 * - Redis hot-tier connectivity
 * - Registered institutional providers (FRED, Central Banks, World Bank, IMF SDMX 2.1, DBnomics)
 * - Sovereign registry capacity (100+ sovereigns, 39 central banks)
 */
export async function GET() {
  const startTime = Date.now();
  let redisStatus = "unreachable";
  let redisPingMs = 0;

  try {
    const redis = getRedis();
    if (redis) {
      const pingStart = Date.now();
      await redis.ping();
      redisPingMs = Date.now() - pingStart;
      redisStatus = "connected";
    } else {
      redisStatus = "disabled_or_unconfigured";
    }
  } catch (err) {
    redisStatus = `error: ${err instanceof Error ? err.message : String(err)}`;
  }

  let releasePointer = null;
  let r2Status = "configured";
  try {
    releasePointer = await getLatestReleasePointer();
    if (!releasePointer) {
      r2Status = "no_active_release_or_fallback";
    }
  } catch (err) {
    r2Status = `error: ${err instanceof Error ? err.message : String(err)}`;
  }

  const providers = macroEngine.getRegisteredProviders().map((p) => ({
    id: p.metadata.id,
    name: p.metadata.name,
    priority: p.metadata.priority,
    supportedIndicators: p.metadata.supportedIndicators,
  }));

  const isHealthy =
    providers.length > 0 &&
    (redisStatus === "connected" || redisStatus === "disabled_or_unconfigured");

  return NextResponse.json(
    {
      status: isHealthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startTime,
      storage: {
        activeReleaseId: releasePointer?.activeReleaseId ?? "snapshot_fallback",
        r2Status,
        redis: {
          status: redisStatus,
          pingMs: redisPingMs,
        },
      },
      coverage: {
        registeredSovereigns: SOVEREIGN_REGISTRY.length,
        baselineSnapshots: WORLD_INDICATORS_SNAPSHOT.length,
        centralBanks: CENTRAL_BANKS_REGISTRY.length,
      },
      providers,
    },
    {
      status: isHealthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
