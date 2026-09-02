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

  render(): string {
    return `${this.lines.join('\n')}\n`;
  }
}
