import React from 'react';
import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { VenueDiagnosticsHarness } from '@/components/market-engine/VenueDiagnosticsHarness';

export const metadata: Metadata = buildMetadata({
  title: 'Crypto Venue Browser Diagnostics | WOWS',
  description: 'Interactive test harness to validate CCXT Pro browser connections across Tier A, B, and C crypto exchanges.',
  path: '/crypto/diagnostics',
  noindex: true,
});

export default function CryptoDiagnosticsPage() {
  return (
    <main className="min-h-screen bg-black py-8">
      <VenueDiagnosticsHarness />
    </main>
  );
}
