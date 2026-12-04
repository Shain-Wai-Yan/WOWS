import { getRedis } from "../../redis/client.ts";
export { getRedis };
import type { CentralBank, CountryMacroProfile, GlobalPulse } from "../types.ts";
import type { ReleasePointer } from "../providers/types.ts";

export const MACRO_HOT_PROFILES_KEY = "wows:macro:top50:summary:v2";
export const MACRO_HOT_PROFILES_TTL_SECONDS = 93_600; // 26h so daily/weekly syncs stay warm
export const MACRO_CENTRAL_BANKS_KEY = "wows:macro:central_banks:v2";
export const MACRO_CENTRAL_BANKS_TTL_SECONDS = 93_600; // 26h buffer across daily 06:00 UTC runs

const MACRO_REDIS_KEYS = {
  MANIFEST_POINTER: "wows:macro:manifest:v2",
  GLOBAL_PULSE: "wows:macro:global_pulse:v2",
  YIELD_SPREADS: "wows:macro:yield_spreads:v2",
} as const;

const TTL_SECONDS = {
  MANIFEST: 93_600,    // 26 hours
  PULSE: 93_600,       // 26 hours
  SPREADS: 43_200,     // 12 hours across overnight/weekend gaps
} as const;

/**
 * Read the hot cached Top 50 sovereign profiles for instant initial SSR.
 */
export async function getHotTop50Profiles(): Promise<CountryMacroProfile[] | null> {
  const redis = getRedis();
  if (!redis) return null;

  try {
    const data = await redis.get<CountryMacroProfile[]>(MACRO_HOT_PROFILES_KEY);
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch (err) {
    console.warn("[MacroRedis] Failed to get hot top 50 profiles:", err);
    return null;
  }
}

/**
 * Cache the Top 50 sovereign profiles into the private hot tier.
 */
export async function setHotTop50Profiles(profiles: CountryMacroProfile[]): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  try {
    await redis.set(MACRO_HOT_PROFILES_KEY, profiles, { ex: MACRO_HOT_PROFILES_TTL_SECONDS });
    return true;
  } catch (err) {
    console.warn("[MacroRedis] Failed to set hot top 50 profiles:", err);
    return false;
  }
}

/**
 * Read pre-computed Global Pulse score from the hot tier.
 */
export async function getHotGlobalPulse(): Promise<GlobalPulse | null> {
  const redis = getRedis();
  if (!redis) return null;

  try {
    return await redis.get<GlobalPulse>(MACRO_REDIS_KEYS.GLOBAL_PULSE);
  } catch (err) {
    console.warn("[MacroRedis] Failed to get hot global pulse:", err);
    return null;
  }
}

/**
 * Cache pre-computed Global Pulse score into the hot tier.
 */
export async function setHotGlobalPulse(pulse: GlobalPulse): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  try {
    await redis.set(MACRO_REDIS_KEYS.GLOBAL_PULSE, pulse, { ex: TTL_SECONDS.PULSE });
    return true;
  } catch (err) {
    console.warn("[MacroRedis] Failed to set hot global pulse:", err);
    return false;
  }
}

/**
 * Read active release pointer from the hot tier.
 */
export async function getHotReleasePointer(): Promise<ReleasePointer | null> {
  const redis = getRedis();
  if (!redis) return null;

  try {
    return await redis.get<ReleasePointer>(MACRO_REDIS_KEYS.MANIFEST_POINTER);
  } catch (err) {
    console.warn("[MacroRedis] Failed to get hot release pointer:", err);
    return null;
  }
}

/**
 * Cache active release pointer into the hot tier.
 */
export async function setHotReleasePointer(pointer: ReleasePointer): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  try {
    await redis.set(MACRO_REDIS_KEYS.MANIFEST_POINTER, pointer, { ex: TTL_SECONDS.MANIFEST });
    return true;
  } catch (err) {
    console.warn("[MacroRedis] Failed to set hot release pointer:", err);
    return false;
  }
}

/**
 * Read hydrated central bank rates from the hot tier.
 */
export async function getHotCentralBanks(): Promise<CentralBank[] | null> {
  const redis = getRedis();
  if (!redis) return null;

  try {
    const data = await redis.get<CentralBank[]>(MACRO_CENTRAL_BANKS_KEY);
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch (err) {
    console.warn("[MacroRedis] Failed to get hot central banks:", err);
    return null;
  }
}

/**
 * Cache hydrated central bank rates into the hot tier (26h TTL across daily syncs).
 */
export async function setHotCentralBanks(centralBanks: CentralBank[]): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  try {
    await redis.set(MACRO_CENTRAL_BANKS_KEY, centralBanks, { ex: MACRO_CENTRAL_BANKS_TTL_SECONDS });
    return true;
  } catch (err) {
    console.warn("[MacroRedis] Failed to set hot central banks:", err);
    return false;
  }
}
