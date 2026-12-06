'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { PublicHeader } from '@/components/layout/public-header';
import { HeroAura } from '@/components/landing/hero-aura';

const verifyTokenCache = new Map<string, Promise<unknown>>();

function verifyEmailOnce(token: string): Promise<unknown> {
  const cached = verifyTokenCache.get(token);
  if (cached) return cached;
  const req = api.verifyEmail(token).catch((err) => {
    verifyTokenCache.delete(token);
    throw err;
  });
  verifyTokenCache.set(token, req);
  return req;
}

function VerifyEmailInner() {
  const params = useSearchParams();
  const [token] = useState(() => (params.get('token') ?? '').trim());
  const hasValidTokenFormat = token.length >= 16;

  useEffect(() => {
    if (params.has('token')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [params]);

  const [status, setStatus] = useState<'loading' | 'verified' | 'error'>(
    hasValidTokenFormat ? 'loading' : 'error',
  );
  const [errorMsg, setErrorMsg] = useState(
    hasValidTokenFormat ? '' : 'Verification link is incomplete or invalid.',
  );

  useEffect(() => {
    if (!hasValidTokenFormat) {
      setStatus('error');
      setErrorMsg('Verification link is incomplete or invalid.');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    setErrorMsg('');
    void verifyEmailOnce(token)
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
  }, [hasValidTokenFormat, token]);

  return (
    <div
      aria-live="polite"
      className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 space-y-4 text-xs"
    >
      {status === 'loading' && (
        <p role="status" aria-busy="true" className="text-muted">
          Confirming your email address…
        </p>
      )}
      {status === 'verified' && (
        <div key="verified" className="cp-step-in space-y-4">
          <p className="text-ink leading-relaxed">
            Your email is verified. Sign in to access your CashPilot workspace.
          </p>
          <div className="space-y-2">
            <Link
              href="/login"
              className="pressable inline-flex items-center justify-center w-full min-h-[44px] py-2.5 rounded-lg bg-ink text-canvas font-medium"
            >
              Sign in to continue
            </Link>
            <Link
              href="/"
              className="pressable cp-input inline-flex items-center justify-center w-full min-h-[44px] py-2.5 rounded-lg border bg-canvas text-ink font-medium"
            >
              Open CashPilot
            </Link>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div key="error" className="cp-step-in space-y-4">
          <div className="space-y-1.5">
            <p role="alert" className="text-critical leading-relaxed">
              {errorMsg}
            </p>
            <p className="text-muted leading-relaxed">
              If this link has expired, sign in to request a new verification email from your
              workspace banner.
            </p>
          </div>
          <Link
            href="/login"
            className="pressable inline-flex items-center justify-center w-full min-h-[44px] py-2.5 rounded-lg bg-ink text-canvas font-medium"
          >
            Go to sign in
          </Link>
        </div>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="relative min-h-[100svh] flex flex-col">
      <HeroAura />
      <PublicHeader action="login" />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-8 py-10 sm:py-14 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]">
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-normal tracking-tight text-ink">
              Email verification
            </h1>
          </div>

          <Suspense
            fallback={
              <div
                role="status"
                aria-busy="true"
                className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 text-xs text-muted"
              >
                Loading…
              </div>
            }
          >
            <VerifyEmailInner />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
