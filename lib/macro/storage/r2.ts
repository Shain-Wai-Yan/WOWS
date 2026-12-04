import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import type { CountryMacroProfile } from "../types.ts";
import type {
  CountryHistoricalSeries,
  ImmutableReleaseManifest,
  MacroIndicatorKey,
  ReleasePointer,
} from "../providers/types.ts";

let _s3Client: S3Client | null = null;
let _bucket: string | null = null;

/**
 * Returns the S3Client configured for Cloudflare R2, or null if credentials are not configured.
 * Deliberately fail-open: never throws on missing credentials.
 */
export function getR2Client(): { client: S3Client; bucket: string } | null {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return null;
  }

  const hasMacroConfig = Boolean(process.env.MACRO_R2_BUCKET);
  const bucket = hasMacroConfig ? process.env.MACRO_R2_BUCKET : process.env.BACKUP_R2_BUCKET;
  const endpoint = hasMacroConfig ? process.env.MACRO_R2_ENDPOINT : process.env.BACKUP_R2_ENDPOINT;
  const accessKeyId = hasMacroConfig
    ? process.env.MACRO_R2_ACCESS_KEY_ID
    : process.env.BACKUP_R2_ACCESS_KEY_ID;
  const secretAccessKey = hasMacroConfig
    ? process.env.MACRO_R2_SECRET_ACCESS_KEY
    : process.env.BACKUP_R2_SECRET_ACCESS_KEY;

  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return null;
  }

  if (!_s3Client) {
    _s3Client = new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });
    _bucket = bucket;
  }

  return { client: _s3Client, bucket: _bucket! };
}

/**
 * Low-level JSON object reader from Cloudflare R2.
 */
export async function getR2Json<T>(key: string, signal?: AbortSignal): Promise<T | null> {
  const r2 = getR2Client();
  if (!r2) return null;

  try {
    const cmd = new GetObjectCommand({
      Bucket: r2.bucket,
      Key: key,
    });
    const res = await r2.client.send(cmd, { abortSignal: signal });
    if (!res.Body) return null;

    const text = await res.Body.transformToString();
    return JSON.parse(text) as T;
  } catch (err: unknown) {
    const errorObj = err as { name?: string; $metadata?: { httpStatusCode?: number }; message?: string } | null;
    if (errorObj?.name === "NoSuchKey" || errorObj?.$metadata?.httpStatusCode === 404) {
      return null;
    }
    console.warn(`[MacroR2] Failed to read ${key}:`, errorObj?.message || err);
    return null;
  }
}

/**
 * Low-level JSON object writer to Cloudflare R2.
 */
export async function putR2Json(
  key: string,
  data: unknown,
  cacheControl = "public, max-age=31536000, immutable"
): Promise<boolean> {
  const r2 = getR2Client();
  if (!r2) return false;

  try {
    const jsonStr = JSON.stringify(data);
    const cmd = new PutObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      Body: jsonStr,
      ContentType: "application/json",
      CacheControl: cacheControl,
    });
    await r2.client.send(cmd);
    return true;
  } catch (err: unknown) {
    const errorObj = err as { message?: string } | null;
    console.warn(`[MacroR2] Failed to write ${key}:`, errorObj?.message || err);
    return false;
  }
}

// ── High-Level Release Lake Operations ──

/**
 * Fetch the active release pointer from `latest.json` (60s TTL).
 */
export async function getLatestReleasePointer(signal?: AbortSignal): Promise<ReleasePointer | null> {
  return getR2Json<ReleasePointer>("latest.json", signal);
}

/**
 * Atomically update the active release pointer at `latest.json`.
 */
export async function putLatestReleasePointer(pointer: ReleasePointer): Promise<boolean> {
  return putR2Json("latest.json", pointer, "public, max-age=60, s-maxage=60, must-revalidate");
}

/**
 * Write a complete release manifest into `releases/{releaseId}/manifest.json`.
 */
export async function putReleaseManifest(
  releaseId: string,
  manifest: ImmutableReleaseManifest
): Promise<boolean> {
  return putR2Json(`releases/${releaseId}/manifest.json`, manifest);
}

/**
 * Write a compiled country profile summary into `releases/{releaseId}/summary.json`.
 */
export async function putReleaseSummary(
  releaseId: string,
  profiles: CountryMacroProfile[]
): Promise<boolean> {
  return putR2Json(`releases/${releaseId}/summary.json`, profiles);
}

/**
 * Fetch a compiled country profile summary from `releases/{releaseId}/summary.json`.
 */
export async function getReleaseSummary(
  releaseId: string,
  signal?: AbortSignal
): Promise<CountryMacroProfile[] | null> {
  return getR2Json<CountryMacroProfile[]>(`releases/${releaseId}/summary.json`, signal);
}

/**
 * Fetch a release manifest from `releases/{releaseId}/manifest.json`.
 */
export async function getReleaseManifest(
  releaseId: string
): Promise<ImmutableReleaseManifest | null> {
  return getR2Json<ImmutableReleaseManifest>(`releases/${releaseId}/manifest.json`);
}

/**
 * Write a decoupled country profile into `releases/{releaseId}/countries/{iso3}/profile.json`.
 */
export async function putCountryProfile(
  releaseId: string,
  iso3: string,
  profile: CountryMacroProfile
): Promise<boolean> {
  const normalized = iso3.toUpperCase();
  return putR2Json(`releases/${releaseId}/countries/${normalized}/profile.json`, profile);
}

/**
 * Fetch a country profile from `releases/{releaseId}/countries/{iso3}/profile.json`.
 */
export async function getCountryProfile(
  releaseId: string,
  iso3: string,
  signal?: AbortSignal,
): Promise<CountryMacroProfile | null> {
  const normalized = iso3.toUpperCase();
  return getR2Json<CountryMacroProfile>(`releases/${releaseId}/countries/${normalized}/profile.json`, signal);
}

/**
 * Write a global indicator ranked summary into `releases/{releaseId}/indicators/{indicator}/summary.json`.
 */
export async function putIndicatorSummary(
  releaseId: string,
  indicator: MacroIndicatorKey,
  summary: unknown
): Promise<boolean> {
  return putR2Json(`releases/${releaseId}/indicators/${indicator}/summary.json`, summary);
}

/**
 * Fetch a global indicator ranked summary from `releases/{releaseId}/indicators/{indicator}/summary.json`.
 */
export async function getIndicatorSummary<T = unknown>(
  releaseId: string,
  indicator: MacroIndicatorKey
): Promise<T | null> {
  return getR2Json<T>(`releases/${releaseId}/indicators/${indicator}/summary.json`);
}

/**
 * Write on-demand historical series into `releases/{releaseId}/countries/{iso3}/series/{indicator}.json`.
 */
export async function putCountryHistoricalSeries(
  releaseId: string,
  series: CountryHistoricalSeries
): Promise<boolean> {
  const normalized = series.iso3.toUpperCase();
  return putR2Json(
    `releases/${releaseId}/countries/${normalized}/series/${series.indicator}.json`,
    series
  );
}

/**
 * Fetch on-demand historical series from `releases/{releaseId}/countries/{iso3}/series/{indicator}.json`.
 */
export async function getCountryHistoricalSeries(
  releaseId: string,
  iso3: string,
  indicator: MacroIndicatorKey
): Promise<CountryHistoricalSeries | null> {
  const normalized = iso3.toUpperCase();
  return getR2Json<CountryHistoricalSeries>(
    `releases/${releaseId}/countries/${normalized}/series/${indicator}.json`
  );
}
