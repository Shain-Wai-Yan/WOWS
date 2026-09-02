import { normalizeMetricLabels, type MetricLabels } from './contracts.ts';

function escapeHelp(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/"/g, '\\"');
}

export class PrometheusDocument {
  private readonly lines: string[] = [];
  private readonly described = new Set<string>();

  metric(
    name: string,
    type: 'counter' | 'gauge',
    help: string,
    value: number,
    labels: MetricLabels = {},
  ): void {
    if (!/^wows_[a-z0-9_:]+$/.test(name)) throw new Error(`Invalid WOWS metric name: ${name}`);
    if (!Number.isFinite(value)) return;
    if (!this.described.has(name)) {
      this.lines.push(`# HELP ${name} ${escapeHelp(help)}`, `# TYPE ${name} ${type}`);
      this.described.add(name);
    }
    const entries = Object.entries(normalizeMetricLabels(labels));
    const suffix = entries.length
      ? `{${entries.map(([key, item]) => `${key}="${escapeLabel(item)}"`).join(',')}}`
      : '';
    this.lines.push(`${name}${suffix} ${value}`);
  }

  histogram(
    name: string,
    help: string,
    buckets: ReadonlyArray<{ le: number; count: number }>,
    sum: number,
    count: number,
    labels: MetricLabels = {},
  ): void {
    if (!/^wows_[a-z0-9_:]+$/.test(name)) throw new Error(`Invalid WOWS metric name: ${name}`);
    if (!Number.isFinite(sum) || !Number.isFinite(count)) return;
    if (!this.described.has(name)) {
      this.lines.push(`# HELP ${name} ${escapeHelp(help)}`, `# TYPE ${name} histogram`);
      this.described.add(name);
    }
    const baseLabels = normalizeMetricLabels(labels);
    for (const bucket of buckets) {
      if (!Number.isFinite(bucket.count)) continue;
      const entries = Object.entries({ ...baseLabels, le: String(bucket.le) });
      this.lines.push(`${name}_bucket{${entries.map(([key, item]) => `${key}="${escapeLabel(item)}"`).join(',')}} ${bucket.count}`);
    }
    const suffix = Object.entries(baseLabels).length
      ? `{${Object.entries(baseLabels).map(([key, item]) => `${key}="${escapeLabel(item)}"`).join(',')}}`
      : '';
    this.lines.push(`${name}_sum${suffix} ${sum}`, `${name}_count${suffix} ${count}`);
  }

  render(): string {
    return `${this.lines.join('\n')}\n`;
  }
}
