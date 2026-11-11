/* eslint-disable @typescript-eslint/no-explicit-any -- OpenTelemetry processors are structurally typed across runtimes. */
import type { Instrumentation } from 'next';
import { sanitizeTelemetryAttributes, safeSpanName } from './lib/observability/privacy.ts';

const privacyProcessor = {
  onStart(): void {},
  onEnd(span: any): void {
    const attributes = sanitizeTelemetryAttributes(span.attributes ?? {});
    span.attributes = attributes;
    span.name = safeSpanName(String(span.name ?? 'operation'), attributes);
    if (Array.isArray(span.events)) {
      for (const event of span.events) {
        event.attributes = sanitizeTelemetryAttributes(event.attributes ?? {});
        if (typeof event.name === 'string' && /exception|error/i.test(event.name)) event.name = 'exception';
      }
    }
  },
  forceFlush: async (): Promise<void> => {},
  shutdown: async (): Promise<void> => {},
};

export function shouldEnableOtel(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() ||
    /^(1|true|yes)$/i.test(env.VERCEL_OTEL_ENABLED ?? ''),
  );
}

export async function register(): Promise<void> {
  if (!shouldEnableOtel()) return;
  const { registerOTel } = await import('@vercel/otel');
  registerOTel({
    serviceName: 'wows-nextjs',
    traceSampler: 'parentbased_traceidratio',
    spanProcessors: [privacyProcessor, 'auto'],
    instrumentationConfig: {
      fetch: { resourceNameTemplate: '{http.method} {http.host}' },
    },
    spanLimits: {
      attributeCountLimit: 32,
      attributeValueLengthLimit: 160,
      eventCountLimit: 8,
    },
  });
}

export const onRequestError: Instrumentation.onRequestError = async (_error, _request, context) => {
  if (!shouldEnableOtel()) return;
  const { trace } = await import('@opentelemetry/api');
  const span = trace.getActiveSpan();
  if (!span) return;
  span.setAttribute('error.type', 'server_error');
  span.setAttribute('next.route', context.routePath);
};
