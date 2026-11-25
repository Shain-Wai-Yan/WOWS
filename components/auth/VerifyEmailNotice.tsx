'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Mail, ShieldCheck, TrendingUp, RefreshCw, ExternalLink, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { resendVerificationEmail } from '@/lib/actions/auth.actions';
import { toast } from 'sonner';
import { getSafeInternalRedirect } from '@/lib/config/visitor-gate';

type VerifyEmailNoticeProps = {
  email?: string;
  name?: string;
  redirect?: string;
  onEditEmail?: () => void;
  compact?: boolean;
};

interface WebmailInfo {
  name: string;
  url: string;
}

function detectWebmail(emailAddress: string): WebmailInfo | null {
  if (!emailAddress) return null;
  const parts = emailAddress.split('@');
  if (parts.length < 2) return null;
  const domain = parts[1].toLowerCase();

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { name: 'Gmail', url: 'https://mail.google.com' };
  }
  if (['outlook.com', 'hotmail.com', 'live.com', 'msn.com'].includes(domain)) {
    return { name: 'Outlook', url: 'https://outlook.live.com' };
  }
  if (['yahoo.com', 'ymail.com', 'myyahoo.com'].includes(domain)) {
    return { name: 'Yahoo Mail', url: 'https://mail.yahoo.com' };
  }
  if (['icloud.com', 'me.com', 'mac.com'].includes(domain)) {
    return { name: 'iCloud Mail', url: 'https://www.icloud.com/mail' };
  }
  if (['proton.me', 'protonmail.com'].includes(domain)) {
    return { name: 'Proton Mail', url: 'https://mail.proton.me' };
  }
  return null;
}

export default function VerifyEmailNotice({
  email: initialEmail = '',
  name,
  redirect,
  onEditEmail,
  compact = false,
}: VerifyEmailNoticeProps) {
  const safeSignInHref = redirect
    ? `/sign-in?redirect=${encodeURIComponent(getSafeInternalRedirect(redirect, '/'))}`
    : '/sign-in';
  const [email, setEmail] = useState(initialEmail);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resendStatus, setResendStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const webmail = useMemo(() => detectWebmail(email), [email]);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleResend = async () => {
    if (!email || cooldown > 0 || isResending) return;

    setIsResending(true);
    setResendStatus('idle');
    setStatusMessage(null);

    try {
      const result = await resendVerificationEmail(email, redirect);
      if (!result.success) {
        setResendStatus('error');
        setStatusMessage(result.error);
        toast.error(result.error);
        return;
      }

      setResendStatus('success');
      setStatusMessage('Verification email sent! Check your inbox.');
      setCooldown(60);
      toast.success('A new verification email has been sent.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not resend verification email.';
      setResendStatus('error');
      setStatusMessage(message);
      toast.error(message);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className={`w-full ${compact ? 'max-w-xl mx-auto' : 'max-w-4xl mx-auto'} py-2`}>
      {/* Header section */}
      <div className="text-center mb-8 sm:mb-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-brand-400/10 text-brand-400 border border-brand-400/20 mb-4 shadow-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-400"></span>
          </span>
          Account Verification
        </div>

        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-gray-100">
          Almost there. Verify your email.
        </h1>

        <p className="mt-3 text-sm sm:text-base text-gray-400 max-w-xl mx-auto leading-relaxed">
          {name ? `Hi ${name}, we` : 'We'}&apos;ve sent a confirmation link to{' '}
          {initialEmail ? (
            <span className="font-semibold text-gray-100 underline decoration-brand-400/40 underline-offset-4">
              {email}
            </span>
          ) : (
            'your email address'
          )}
          . Complete the simple steps below to start using WOWS.
        </p>

        {/* Input fallback if no email was passed in URL */}
        {!initialEmail && (
          <div className="mt-4 flex items-center justify-center gap-2 max-w-sm mx-auto">
            <input
              type="email"
              placeholder="Enter your email to verify"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-gray-800 border border-gray-700 text-gray-100 placeholder-gray-500 focus:outline-none focus:border-brand-400"
            />
          </div>
        )}
      </div>

      {/* 3 Step Cards Grid */}
      <div className={`grid grid-cols-1 ${compact ? 'gap-4' : 'md:grid-cols-3 gap-4 sm:gap-6'} mb-8 sm:mb-10`}>
        {/* Step 1 */}
        <div className="relative flex flex-col rounded-2xl bg-gray-800/70 border-2 border-brand-400/40 p-6 sm:p-7 shadow-lg shadow-black/30  transition-colors hover:border-brand-400/60">
          <div className="shrink-0">
            <div className="flex items-center justify-between mb-5">
              <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-brand-400 text-gray-950">
                Step 1
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-400/10 text-brand-400 border border-brand-400/20">
                <Mail className="h-5 w-5" />
              </div>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-gray-100 tracking-tight">
              Check your email
            </h2>
            <p className="mt-2 text-sm text-gray-400 leading-relaxed">
              Open the email from WOWS and click the verification button to validate your address.
            </p>
          </div>

          <div className="mt-auto pt-6 shrink-0">
            <div className="border-t border-hairline pt-4">
              {webmail ? (
                <a
                  href={webmail.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-950 bg-brand-400 hover:bg-brand-300 shadow-md shadow-brand-400/15 transition-all active:scale-[0.98]"
                >
                  Open {webmail.name}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <a
                  href="mailto:"
                  className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-200 bg-gray-700/60 hover:bg-gray-700 border border-gray-600/50 transition-all active:scale-[0.98]"
                >
                  Open email app
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Step 2 */}
        <div className="relative flex flex-col rounded-2xl bg-gray-800/40 border border-hairline p-6 sm:p-7  transition-colors hover:bg-gray-800/60">
          <div className="shrink-0">
            <div className="flex items-center justify-between mb-5">
              <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-gray-700 text-gray-300">
                Step 2
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-700/40 text-gray-400 border border-gray-600/30">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-gray-200 tracking-tight">
              Activate your account
            </h2>
            <p className="mt-2 text-sm text-gray-400 leading-relaxed">
              Your credentials, investment preferences, and security profile are verified in seconds.
            </p>
          </div>

          <div className="mt-auto pt-6 shrink-0">
            <div className="border-t border-hairline pt-4">
              <span className="text-xs text-gray-500 font-medium">Automatic confirmation upon click</span>
            </div>
          </div>
        </div>

        {/* Step 3 */}
        <div className="relative flex flex-col rounded-2xl bg-gray-800/40 border border-hairline p-6 sm:p-7  transition-colors hover:bg-gray-800/60">
          <div className="shrink-0">
            <div className="flex items-center justify-between mb-5">
              <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-gray-700 text-gray-300">
                Step 3
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-700/40 text-gray-400 border border-gray-600/30">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-gray-200 tracking-tight">
              Explore your toolkit
            </h2>
            <p className="mt-2 text-sm text-gray-400 leading-relaxed">
              Unlock real-time market data, interactive stock charts, AI analyst insights, and watchlists.
            </p>
          </div>

          <div className="mt-auto pt-6 shrink-0">
            <div className="border-t border-hairline pt-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs text-brand-400 hover:text-brand-300 font-medium transition-colors"
              >
                Browse live platform
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Troubleshooting & Help Bar */}
      <div className="rounded-2xl border border-hairline bg-gray-800/30 p-5 sm:p-6 ">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <p className="text-sm font-medium text-gray-300">
              Didn&apos;t receive the email?
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Check your spam or junk folder, or click resend to generate a fresh verification link.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={handleResend}
              disabled={isResending || cooldown > 0 || !email}
              className="w-full sm:w-auto text-xs sm:text-sm font-medium border-gray-700 hover:border-gray-600 hover:bg-gray-800 text-gray-200 gap-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`} />
              {isResending
                ? 'Sending link…'
                : cooldown > 0
                ? `Resend in ${cooldown}s`
                : 'Resend email'}
            </Button>
          </div>
        </div>

        {/* Status banner */}
        {statusMessage && (
          <div
            className={`mt-4 flex items-center gap-2 p-3 rounded-xl text-xs ${
              resendStatus === 'success'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}
          >
            {resendStatus === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Secondary options footer */}
        <div className="mt-5 pt-4 border-t border-hairline/60 flex flex-wrap items-center justify-between text-xs text-gray-500 gap-3">
          <div className="flex items-center gap-3">
            {onEditEmail ? (
              <button
                type="button"
                onClick={onEditEmail}
                className="text-gray-400 hover:text-gray-200 underline transition-colors cursor-pointer"
              >
                Entered wrong email? Edit details
              </button>
            ) : (
              <Link href="/sign-up" className="text-gray-400 hover:text-gray-200 underline transition-colors">
                Entered wrong email? Sign up again
              </Link>
            )}
            <span>•</span>
            <Link href={safeSignInHref} className="text-gray-400 hover:text-gray-200 underline transition-colors">
              Already verified? Sign in
            </Link>
          </div>

          <div>
            Need help?{' '}
            <Link href="/about" className="text-brand-400 hover:text-brand-300 font-medium transition-colors">
              Contact support
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
