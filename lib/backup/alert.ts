/** Best-effort operator alerting for jobs that cannot rely on the app outbox. */
export async function sendBackupAlert(event: string, detail: string): Promise<void> {
  const url = process.env.BACKUP_ALERT_WEBHOOK_URL;
  if (!url) return;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service: 'wows-database-backup', event, detail, at: new Date().toISOString() }),
    signal: AbortSignal.timeout(10_000),
  }).catch((error) => console.error('[backup-alert] delivery failed', error));
}
