/**
 * One-time, atomic R2 lifecycle configuration. The Cloudflare dashboard can
 * replace a previous rule while adding another, so all backup rules are sent
 * together. It makes no remote change without `--commit`.
 */
type LifecycleRule = {
  id: string;
  enabled: boolean;
  conditions: { prefix: string };
  deleteObjectsTransition?: { condition: { type: 'Age'; maxAge: number } };
  abortMultipartUploadsTransition?: { condition: { type: 'Age'; maxAge: number } };
};

const DAY = 86_400;
const rules: LifecycleRule[] = [
  {
    id: 'abort-multipart-uploads-after-7-days',
    enabled: true,
    conditions: { prefix: '' },
    abortMultipartUploadsTransition: { condition: { type: 'Age', maxAge: 7 * DAY } },
  },
  {
    id: 'daily-expire-35-days',
    enabled: true,
    conditions: { prefix: 'daily/' },
    deleteObjectsTransition: { condition: { type: 'Age', maxAge: 35 * DAY } },
  },
  {
    id: 'weekly-expire-91-days',
    enabled: true,
    conditions: { prefix: 'weekly/' },
    deleteObjectsTransition: { condition: { type: 'Age', maxAge: 91 * DAY } },
  },
  {
    id: 'monthly-expire-731-days',
    enabled: true,
    conditions: { prefix: 'monthly/' },
    deleteObjectsTransition: { condition: { type: 'Age', maxAge: 731 * DAY } },
  },
  {
    id: 'staging-expire-7-days',
    enabled: true,
    conditions: { prefix: 'staging/' },
    deleteObjectsTransition: { condition: { type: 'Age', maxAge: 7 * DAY } },
  },
];

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured`);
  return value;
}

async function request(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null) as { success?: boolean; errors?: Array<{ message?: string }> } | null;
  if (!response.ok || !body?.success) {
    throw new Error(body?.errors?.map((error) => error.message).filter(Boolean).join('; ') || `Cloudflare API request failed (${response.status})`);
  }
  return body;
}

async function main(): Promise<void> {
  const commit = process.argv.includes('--commit');
  if (!commit) {
    console.log(JSON.stringify({ bucket: process.env.BACKUP_R2_BUCKET || 'wows-db-backups-prod', rules }, null, 2));
    console.log('Dry run only. Rerun with --commit after setting the temporary Cloudflare configuration token.');
    return;
  }

  const accountId = required('CLOUDFLARE_ACCOUNT_ID');
  const token = required('CLOUDFLARE_R2_CONFIG_TOKEN');
  const bucket = process.env.BACKUP_R2_BUCKET || 'wows-db-backups-prod';
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${bucket}/lifecycle`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  await request(endpoint, { method: 'PUT', headers, body: JSON.stringify({ rules }) });
  const verified = await request(endpoint, { method: 'GET', headers });
  const actual = verified as { result?: { rules?: Array<{ id?: string }> } };
  const actualIds = new Set(actual.result?.rules?.map((rule) => rule.id) ?? []);
  const missing = rules.map((rule) => rule.id).filter((id) => !actualIds.has(id));
  if (missing.length > 0) throw new Error(`Cloudflare accepted the update but verification is missing: ${missing.join(', ')}`);
  console.log(`[r2-lifecycle] configured and verified ${rules.length} rules for ${bucket}`);
}

main().catch((error) => {
  console.error('[r2-lifecycle] failed', error);
  process.exitCode = 1;
});
