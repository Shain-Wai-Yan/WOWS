import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

/** @param {{container:string,restarts:number,startedAt:string,lastObservedAt:string,invalidations:number}|null} previous
 * @param {{at:string,container:string,restarts:number,memory:{limitBytes:number|null,workingSetEstimateBytes:number|null,oomKills?:number|null}}} sample
 */
export function assessSoak(previous, sample) {
  const time = Date.parse(sample.at);
  const memory = sample.memory;
  const ratio = memory?.limitBytes > 0 && Number.isFinite(memory?.workingSetEstimateBytes)
    ? memory.workingSetEstimateBytes / memory.limitBytes : null;
  const gap = previous && time - Date.parse(previous.lastObservedAt) > 600000;
  const changed = previous && (previous.container !== sample.container || previous.restarts !== sample.restarts);
  const invalid = !sample.container || !Number.isFinite(time) || !Number.isInteger(sample.restarts)
    || ratio === null || memory?.oomKills > 0
    || ratio >= .8 || (!previous && sample.restarts > 0) || gap || changed;
  const start = invalid || !previous ? sample.at : previous.startedAt;
  return { container: sample.container, restarts: sample.restarts, startedAt: start,
    lastObservedAt: sample.at, workingSetRatio: ratio, lastSampleHealthy: !invalid,
    // Persist failures/gaps instead of presenting disconnected observations as a soak.
    invalidations: (previous?.invalidations ?? 0) + (invalid ? 1 : 0),
    stableHours: invalid ? 0 : (time - Date.parse(start)) / 3600000,
    passed: !invalid && time - Date.parse(start) >= 86400000 };
}

async function main() {
  const [commit, prefix] = process.argv.slice(2);
  if (!commit || !prefix) throw Error('Commit and output prefix required');
  const start = Date.now();
  let state = null;
  while (Date.now() - start < 48 * 3600000) {
    try {
      const config = JSON.parse(fs.readFileSync(process.env.HOME + '/.northflank/config.json'));
      const context = Object.values(config.contexts).find(x => x.name === 'wows-production');
      if (!context?.token) throw Error('Northflank login unavailable');
      const api = async suffix => {
        const r = await fetch(context.host + '/v1/projects/default/services/wows-crypto-trading-bot' + suffix,
          { headers: { authorization: 'Bearer ' + context.token }, signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw Error('Northflank observation unavailable');
        return (await r.json()).data;
      };
      const service = await api('');
      if (!service.deployment.internal.deployedSHA.startsWith(commit)) throw Error('Expected commit not deployed yet');
      const health = await api('/health');
      if (health.current?.hasMore || health.current?.containers?.length !== 1) throw Error('Incomplete container coverage');
      const container = health.current.containers[0];
      const logs = await api('/logs?type=runtime&queryType=range&duration=600&lineLimit=30&direction=backward&textIncludes=Bot%20resource%20sample');
      const row = (logs ?? []).find(row => row.containerId === container.name && row.log?.includes('Bot resource sample: '));
      if (!row || Date.now() - Date.parse(row.ts) > 180000) throw Error('Fresh resource sample unavailable');
      const memory = JSON.parse(row.log.split('Bot resource sample: ')[1]);
      const sample = { at: new Date().toISOString(), container: container.name, restarts: container.restartCount,
        memory, confidence: 'Measured', source: 'Northflank health and Linux resource logs' };
      state = assessSoak(state, sample);
      fs.appendFileSync(prefix + '.jsonl', JSON.stringify(sample) + '\n', { mode: 0o600 });
      fs.writeFileSync(prefix + '.status.json', JSON.stringify(state, null, 2), { mode: 0o600 });
      if (state.passed) { console.log('24-hour resource observation passed'); return; }
    } catch {
      fs.appendFileSync(prefix + '.jsonl', JSON.stringify({ at: new Date().toISOString(), confidence: 'Unavailable', note: 'Observation unavailable; this interval cannot establish stability' }) + '\n', { mode: 0o600 });
      // A failed observation interrupts continuity even if the next poll succeeds.
      state = null;
      fs.writeFileSync(prefix + '.status.json', JSON.stringify({ passed: false, observationAvailable: false }), { mode: 0o600 });
    }
    await delay(300000);
  }
  console.log('Observation ended without a verified continuous 24-hour pass');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error('Bot observation stopped; no credentials displayed'); process.exitCode = 1; });
}
