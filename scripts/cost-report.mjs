import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const confidence = new Set(['Measured', 'Estimated', 'Projected', 'Unavailable', 'Unverified']);
export function evidenceReport(before, after) {
  const normalize = snapshot => {
    if (!snapshot?.deployment || !Array.isArray(snapshot.metrics)) throw new Error('Deployment and metrics are required');
    const names = new Set();
    return snapshot.metrics.map(row => {
      if (!row.name || names.has(row.name) || !row.unit || !row.source || !row.coverage
        || !confidence.has(row.confidence)) throw new Error('Invalid or duplicate evidence metric');
      names.add(row.name);
      const unknown = ['Unavailable', 'Unverified'].includes(row.confidence);
      if (unknown ? row.value !== null : !Number.isFinite(row.value) || row.value < 0) throw new Error('Unknown values must be null; known values must be finite');
      if (!(Date.parse(row.start) < Date.parse(row.end))) throw new Error('Evidence requires a valid measurement window');
      // Explicit allowlist prevents raw logs, environment and credentials being copied.
      return Object.fromEntries(['name', 'unit', 'value', 'source', 'coverage', 'confidence', 'start', 'end', 'method']
        .filter(key => row[key] !== undefined).map(key => [key, row[key]]));
    });
  };
  const prior = normalize(before), current = normalize(after);
  for (const row of current) {
    const old = prior.find(x => x.name === row.name);
    if (old && old.unit !== row.unit) throw new Error('Cannot compare different units');
  }
  return { schemaVersion: 1, collectedAt: new Date().toISOString(),
    before: { deployment: String(before.deployment), metrics: prior },
    after: { deployment: String(after.deployment), metrics: current } };
}
export function reportMarkdown(report) {
  const escape = value => String(value ?? '—').replaceAll('|', '\\|').replace(/[\r\n]/g, ' ');
  return ['# Deployment evidence', '', `Before: ${escape(report.before.deployment)}; after: ${escape(report.after.deployment)}`, '',
    '| Metric | Unit | Before | After | Source / confidence | Coverage |', '| --- | --- | --- | --- | --- | --- |',
    ...report.after.metrics.map(row => {
      const prior = report.before.metrics.find(x => x.name === row.name);
      return `| ${[row.name, row.unit, prior?.value, row.value,
        `${prior?.source ?? 'unavailable'} / ${prior?.confidence ?? 'Unavailable'} → ${row.source} / ${row.confidence}`, row.coverage].map(escape).join(' | ')} |`;
    }), '', 'Measurement windows and projection methods are retained in the companion JSON artifact.', ''].join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [beforePath, afterPath, output] = process.argv.slice(2);
    if (!output) throw new Error('Usage: node scripts/cost-report.mjs before.json after.json output-prefix');
    const report = evidenceReport(JSON.parse(await readFile(beforePath, 'utf8')), JSON.parse(await readFile(afterPath, 'utf8')));
    await writeFile(output + '.json', JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
    await writeFile(output + '.md', reportMarkdown(report), { mode: 0o600 });
    console.log('Wrote sanitized deployment evidence artifacts');
  } catch { console.error('Evidence report failed validation; input values were not printed'); process.exitCode = 1; }
}
