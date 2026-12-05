import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { resolveVercelTarget } from '../scripts/cost-baseline.mjs';

test('Vercel collection uses the link or an explicit pair without falling back to old IDs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wows-vercel-target-'));
  try {
    const link = join(dir, 'project.json');
    await assert.rejects(resolveVercelTarget({}, link), /Cannot read/);
    await writeFile(link, JSON.stringify({ projectId: 'prj_Linked', orgId: 'team_Linked' }));
    assert.deepEqual(await resolveVercelTarget({}, link), { projectId: 'prj_Linked', orgId: 'team_Linked' });
    assert.deepEqual(await resolveVercelTarget({ VERCEL_PROJECT_ID: ' prj_Override ', VERCEL_ORG_ID: 'user_Owner' }, link), {
      projectId: 'prj_Override', orgId: 'user_Owner',
    });
    await assert.rejects(resolveVercelTarget({ VERCEL_PROJECT_ID: 'prj_Half' }, link), /Set both/);
    await assert.rejects(resolveVercelTarget({ VERCEL_PROJECT_ID: '--help', VERCEL_ORG_ID: 'team_Override' }, link), /Expected a Vercel project ID/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
