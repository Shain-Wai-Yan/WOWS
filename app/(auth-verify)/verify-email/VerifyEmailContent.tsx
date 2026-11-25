'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import VerifyEmailNotice from '@/components/auth/VerifyEmailNotice';
import { readVerificationEmail } from '@/lib/better-auth/verification-draft';

export default function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const redirect = searchParams.get('redirect') || '';
  useEffect(() => {
    setEmail(readVerificationEmail());
  }, []);

  return (
    <VerifyEmailNotice
      email={email}
      redirect={redirect}
      compact={false}
    />
  );
}
