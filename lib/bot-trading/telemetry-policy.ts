export function telemetryIngestEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.TELEMETRY_INGEST_ENABLED !== 'true') return false;
  if (env.VERCEL || !env.K_SERVICE || env.TELEMETRY_BUDGET_APPROVED !== 'true') {
    throw new Error('Telemetry ingestion requires an approved Cloud Run deployment');
  }
  if (!env.BOT_API_KEY || !env.MONGODB_URI || !(env.BOT_REGISTERED_IDS || env.BOT_REGISTERED_ID)) {
    throw new Error('Telemetry ingestion requires bot authentication, registration, and MongoDB configuration');
  }
  if (env.BACKUP_GATE_ENABLED !== 'true') throw new Error('Telemetry ingestion requires the shared backup write gate');
  return true;
}
