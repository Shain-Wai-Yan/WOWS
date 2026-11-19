import { expect, it } from 'vitest';
import { evidenceReport, reportMarkdown } from '../scripts/cost-report.mjs';
const snapshot = (value: number | null = 1, confidence = 'Measured') => ({ deployment: 'test', metrics: [{
  name: 'cpu', unit: 'ms', value, confidence, source: 'monitoring', coverage: 'complete project',
  start: '2026-11-18T00:00:00Z', end: '2026-11-19T00:00:00Z', rawCredentials: 'must-not-copy',
}] });
it('preserves unknowns, confidence and windows without copying extra fields', () => {
  const report = evidenceReport(snapshot(null, 'Unavailable'), snapshot(0));
  expect(report.before.metrics[0].value).toBeNull();
  expect(report.after.metrics[0].value).toBe(0);
  expect(JSON.stringify(report)).not.toContain('must-not-copy');
  expect(reportMarkdown(report)).toContain('Unavailable');
});
it('rejects fabricated zero unknowns and mismatched comparison units', () => {
  expect(() => evidenceReport(snapshot(0, 'Unavailable'), snapshot())).toThrow();
  const other = snapshot(); other.metrics[0].unit = 's';
  expect(() => evidenceReport(snapshot(), other)).toThrow('units');
});
