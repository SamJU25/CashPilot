'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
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
    if (!token) return;
    let cancelled = false;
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
            Your email is verified. You can continue directly to your workspace.
          </p>
          <Link
            href="/"
            className="pressable inline-block w-full text-center py-2.5 rounded-lg bg-ink text-canvas font-medium"
          >
            Open CashPilot
          </Link>
        </div>
      )}
      {status === 'error' && (
        <div key="error" className="cp-step-in space-y-4">
          <p className="text-critical">{errorMsg}</p>
          <Link
            href="/"
            className="pressable inline-block w-full text-center py-2.5 rounded-lg border border-line bg-canvas text-ink font-medium"
          >
            Back to workspace
          </Link>
        </div>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="relative min-h-[100dvh] flex items-center justify-center px-6 py-16 bg-canvas">
      <div className="w-full max-w-sm space-y-7">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold tracking-tight">CashPilot</span>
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
