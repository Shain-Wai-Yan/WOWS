import type { Metadata } from 'next';
import { Suspense } from 'react';
import VerifyEmailContent from './VerifyEmailContent';

export const metadata: Metadata = {
  title: 'Verify your email | WOWS',
  description: 'Verify your email address to complete your WOWS account activation.',
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-gray-400">
          Loading verification details…
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
