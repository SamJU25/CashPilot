'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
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
              className="pressable inline-flex items-center justify-center w-full min-h-[42px] py-2.5 rounded-lg bg-ink text-canvas font-medium"
            >
              Sign in to continue
            </Link>
            <Link
              href="/"
              className="pressable cp-input inline-flex items-center justify-center w-full min-h-[42px] py-2.5 rounded-lg border bg-canvas text-ink font-medium"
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
            className="pressable inline-flex items-center justify-center w-full min-h-[42px] py-2.5 rounded-lg bg-ink text-canvas font-medium"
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
    <main className="relative min-h-[100svh] flex items-center justify-center px-6 pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px))]">
      <HeroAura />

      <Link
        href="/"
        className="pressable z-10 absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-4 sm:top-7 sm:left-8 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-muted hover:text-ink transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
        Back
      </Link>

      <div className="relative z-10 w-full max-w-sm space-y-7">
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
  );
}
