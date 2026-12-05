'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { HeroAura } from '@/components/landing/hero-aura';
import { PasswordInput } from '@/components/ui/password-input';

type ResetField = 'password' | 'confirm' | null;

function ResetPasswordInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [token] = useState(() => (params.get('token') ?? '').trim());
  const hasValidTokenFormat = token.length >= 16;

  useEffect(() => {
    if (params.has('token')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [params]);

  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<ResetField>(null);
  const [tokenRejected, setTokenRejected] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!hasValidTokenFormat) {
      setFormError('Reset link is incomplete or invalid.');
      setTokenRejected(true);
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      setInvalidField('password');
      passwordRef.current?.focus();
      return;
    }
    if (password !== confirm) {
      setFormError('Passwords do not match.');
      setInvalidField('confirm');
      confirmRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setInvalidField(null);
    try {
      await api.resetPassword({ token, new_password: password });
      toast.success('Password updated. Sign in with your new password.');
      router.replace('/login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reset failed';
      setFormError(msg);
      setTokenRejected(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 space-y-4 text-xs">
      {!hasValidTokenFormat ? (
        <div className="space-y-4">
          <p role="alert" className="text-critical leading-relaxed">
            This password reset link is incomplete or expired.
          </p>
          <Link
            href="/forgot-password"
            className="pressable inline-flex items-center justify-center w-full min-h-[42px] py-2.5 rounded-lg bg-ink text-canvas font-medium"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="block text-muted">
              New password (min 8 characters)
            </label>
            <PasswordInput
              ref={passwordRef}
              id="reset-password"
              enterKeyHint="next"
              maxLength={128}
              autoComplete="new-password"
              aria-invalid={invalidField === 'password'}
              className={invalidField === 'password' ? 'border-critical/60' : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formError) setFormError(null);
                if (invalidField === 'password') setInvalidField(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reset-confirm-password" className="block text-muted">
              Confirm new password
            </label>
            <PasswordInput
              ref={confirmRef}
              id="reset-confirm-password"
              enterKeyHint="done"
              maxLength={128}
              autoComplete="new-password"
              aria-invalid={invalidField === 'confirm'}
              className={invalidField === 'confirm' ? 'border-critical/60' : undefined}
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (formError) setFormError(null);
                if (invalidField === 'confirm') setInvalidField(null);
              }}
            />
          </div>
          {formError && (
            <p role="alert" className="text-critical leading-relaxed">
              {formError}{' '}
              {tokenRejected && (
                <Link href="/forgot-password" className="text-ink underline font-medium">
                  Request a new link
                </Link>
              )}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="pressable w-full min-h-[42px] py-2.5 rounded-lg bg-ink text-canvas font-medium disabled:opacity-50"
          >
            {submitting ? 'Updating…' : 'Update password'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="relative min-h-[100svh] flex items-center justify-center px-6 pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px))]">
      <HeroAura />

      <Link
        href="/login"
        className="pressable z-10 absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-4 sm:top-7 sm:left-8 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-muted hover:text-ink transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
        Back to sign in
      </Link>

      <div className="relative z-10 w-full max-w-sm space-y-7">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold">CashPilot</span>
        </Link>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-ink">
            Choose a new password
          </h1>
          <p className="text-xs text-muted">All active sessions will be signed out.</p>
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
          <ResetPasswordInner />
        </Suspense>
      </div>
    </main>
  );
}
