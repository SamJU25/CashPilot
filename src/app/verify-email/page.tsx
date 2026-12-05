'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';

function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'verified' | 'error'>(token ? 'loading' : 'error');
  const [errorMsg, setErrorMsg] = useState(
    token ? '' : 'Verification token is missing from this link.',
  );

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMsg('Verification token is missing from this link.');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    setErrorMsg('');
    void api
      .verifyEmail(token)
      .then(() => {
        if (!cancelled) setStatus('verified');
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="rounded-xl bg-surface border border-line p-6 space-y-4 text-xs">
      {status === 'loading' && <p className="text-muted">Confirming your email address…</p>}
      {status === 'verified' && (
        <div key="verified" className="cp-step-in space-y-4">
          <p className="text-ink leading-relaxed">
            Your email is verified. You can open CashPilot or sign in to continue.
          </p>
          <div className="space-y-2">
            <Link
              href="/"
              className="pressable inline-block w-full text-center py-2.5 rounded-lg bg-ink text-canvas font-medium"
            >
              Open CashPilot
            </Link>
            <Link
              href="/login"
              className="pressable inline-block w-full text-center py-2 rounded-lg border border-line bg-canvas text-ink font-medium"
            >
              Sign in
            </Link>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div key="error" className="cp-step-in space-y-4">
          <p className="text-critical">{errorMsg}</p>
          <div className="space-y-2">
            <Link
              href="/login"
              className="pressable inline-block w-full text-center py-2.5 rounded-lg bg-ink text-canvas font-medium"
            >
              Go to sign in
            </Link>
            <Link
              href="/"
              className="pressable inline-block w-full text-center py-2 rounded-lg border border-line bg-canvas text-ink font-medium"
            >
              Back to home
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="relative min-h-[100svh] flex items-center justify-center px-6 pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px))] bg-canvas">
      <Link
        href="/"
        className="pressable absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-4 sm:top-7 sm:left-8 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-muted hover:text-ink transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
        Back
      </Link>

      <div className="w-full max-w-sm space-y-7">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold">CashPilot</span>
        </Link>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-ink">
            Email verification
          </h1>
        </div>

        <Suspense
          fallback={
            <div className="rounded-xl bg-surface border border-line p-6 text-xs text-muted">
              Loading…
            </div>
          }
        >
          <VerifyEmailInner />
        </Suspense>
      </div>
    </main>
  );
}
