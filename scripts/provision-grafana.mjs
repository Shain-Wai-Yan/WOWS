import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseUrl = process.env.GRAFANA_URL?.replace(/\/$/, '');
const token = process.env.GRAFANA_SERVICE_ACCOUNT_TOKEN;
if (!baseUrl || !token) throw new Error('GRAFANA_URL and GRAFANA_SERVICE_ACCOUNT_TOKEN are required');

const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const folderUid = 'wows-founder-control-center';

async function request(path, init) {
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers: { ...headers, ...init?.headers } });
  if (!response.ok && response.status !== 412) {
    throw new Error(`Grafana request ${path} failed with HTTP ${response.status}`);
  }
  return response;
}

await request('/api/folders', {
  method: 'POST',
  body: JSON.stringify({ uid: folderUid, title: 'WOWS Founder Control Center' }),
});

const directory = fileURLToPath(new URL('../observability/grafana/dashboards/', import.meta.url));
for (const file of (await readdir(directory)).filter((name) => name.endsWith('.json')).sort()) {
  const dashboard = JSON.parse(await readFile(join(directory, file), 'utf8'));
  await request('/api/dashboards/db', {
    method: 'POST',
    body: JSON.stringify({ dashboard, folderUid, overwrite: true, message: 'Provisioned from the WOWS repository' }),
  });
  console.log(`[grafana] provisioned ${dashboard.title}`);
}
