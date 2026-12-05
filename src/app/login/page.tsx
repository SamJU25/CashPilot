'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { GoogleAuthButton } from '@/components/ui/google-auth-button';
import { HeroAura } from '@/components/landing/hero-aura';
import { PasswordInput } from '@/components/ui/password-input';
import { cn } from '@/lib/utils';

type LoginField = 'email' | 'password' | null;

const ALLOWED_OAUTH_ERRORS = new Set([
  'Google sign-in is not configured yet',
  'Google sign-in was canceled',
  'Missing Google authorization code',
  'Sign-in session expired; please try again',
  'Invalid sign-in state; please try again',
  'Could not verify Google session',
  'Could not complete Google sign-in; please try again',
  'Google account must have a verified email address',
  'Account is suspended',
  'Organization is suspended',
  'This email is linked to another Google account',
  'Account setup collided; please sign in with Google again',
]);

export default function LoginPage() {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<LoginField>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const expired = params.get('expired') === '1';
    const oauthErr = params.get('oauth_error');
    if (expired) {
      setFormError('Session expired. Please sign in again.');
    } else if (oauthErr) {
      setFormError(
        ALLOWED_OAUTH_ERRORS.has(oauthErr)
          ? oauthErr
          : 'Google sign-in could not be completed. Please try again.',
      );
    }
    if (expired || oauthErr) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Enter a valid work email address.');
      setInvalidField('email');
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setFormError('Enter your password.');
      setInvalidField('password');
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setInvalidField(null);
    try {
      await api.login({ email: cleanEmail, password });
      router.replace('/');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  }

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
            Sign in to CashPilot
          </h1>
          <p className="text-xs text-muted">Cash flow, bills, and invoices in one place</p>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 space-y-4 text-xs"
        >
          <label className="block space-y-1.5">
            <span className="text-muted">Work email</span>
            <input
              ref={emailRef}
              type="email"
              inputMode="email"
              enterKeyHint="next"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="email"
              maxLength={254}
              aria-invalid={invalidField === 'email'}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (formError) setFormError(null);
                if (invalidField === 'email') setInvalidField(null);
              }}
              placeholder="sam@company.com"
              className={cn(
                'cp-input w-full px-3 py-2 rounded-lg border bg-canvas text-ink',
                invalidField === 'email' && 'border-critical/60',
              )}
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-muted">
                Password
              </label>
              <Link href="/forgot-password" className="text-accent hover:underline py-1.5 -my-1.5 inline-block">
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              ref={passwordRef}
              id="login-password"
              enterKeyHint="go"
              autoComplete="current-password"
              maxLength={128}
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

          {formError && (
            <p role="alert" className="text-critical leading-relaxed">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="pressable w-full min-h-[42px] py-2.5 rounded-lg bg-ink text-canvas font-medium disabled:opacity-50"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-line" />
            <span className="px-2.5 text-[11px] text-muted">or</span>
            <div className="flex-1 border-t border-line" />
          </div>

          <GoogleAuthButton mode="signin" />
        </form>

        <p className="text-xs text-muted text-center">
          New to CashPilot?{' '}
          <Link href="/signup" className="text-ink font-medium hover:underline py-1.5 inline-block">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
