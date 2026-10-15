'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import VerifyEmailNotice from '@/components/auth/VerifyEmailNotice';

export default function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const name = searchParams.get('name') || '';
  const redirect = searchParams.get('redirect') || '';

  return (
    <VerifyEmailNotice
      email={email}
      name={name}
      redirect={redirect}
      compact={false}
    />
  );
}
