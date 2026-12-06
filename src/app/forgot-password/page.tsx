'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { PublicHeader } from '@/components/layout/public-header';
import { HeroAura } from '@/components/landing/hero-aura';
import { cn } from '@/lib/utils';

export default function ForgotPasswordPage() {
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function requestReset(targetEmail: string) {
    setSubmitting(true);
    setFormError(null);
    try {
      await api.forgotPassword(targetEmail);
      setEmail(targetEmail);
      setSent(true);
      setCooldown(30);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not request reset link');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Enter a valid work email address.');
      emailRef.current?.focus();
      return;
    }
    await requestReset(cleanEmail);
  }

  return (
    <div className="relative min-h-[100svh] flex flex-col">
      <HeroAura />
      <PublicHeader action="login" hint="Remembered your password?" />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-8 py-10 sm:py-14 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]">
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-normal tracking-tight text-ink">
              {sent ? 'Check your inbox' : 'Reset your password'}
            </h1>
            <p className="text-xs text-muted">
              {sent
                ? 'Follow the link in your email to choose a new password.'
                : 'Enter your work email and we will send a reset link.'}
            </p>
          </div>

        <div
          aria-live="polite"
          className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 space-y-4 text-xs"
        >
          {sent ? (
            <div key="sent" className="cp-step-in space-y-4">
              <p className="text-ink leading-relaxed">
                If an account exists for <span className="font-medium break-all">{email}</span>, a
                password reset link has been sent.
              </p>
              {formError && (
                <p role="alert" className="text-critical leading-relaxed">
                  {formError}
                </p>
              )}
              <div className="space-y-2">
                <Link
                  href="/login"
                  className="pressable inline-flex items-center justify-center w-full min-h-[44px] py-2.5 rounded-lg bg-ink text-canvas font-medium"
                >
                  Return to sign in
                </Link>
                <button
                  type="button"
                  disabled={submitting || cooldown > 0}
                  onClick={() => void requestReset(email)}
                  className="pressable cp-input w-full min-h-[44px] py-2.5 rounded-lg border bg-canvas text-ink font-medium disabled:opacity-50"
                >
                  {submitting
                    ? 'Sending…'
                    : cooldown > 0
                      ? `Resend email (${cooldown}s)`
                      : 'Resend email'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setFormError(null);
                  }}
                  className="pressable w-full min-h-[44px] sm:min-h-[40px] py-2 text-center text-muted hover:text-ink font-medium"
                >
                  Try a different email
                </button>
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-muted">Work email</span>
                <input
                  ref={emailRef}
                  type="email"
                  inputMode="email"
                  enterKeyHint="send"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="email"
                  maxLength={254}
                  aria-invalid={Boolean(formError)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="sam@company.com"
                  className={cn(
                    'cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border bg-canvas text-ink',
                    formError && 'border-critical/60',
                  )}
                />
              </label>

              {formError && (
                <p role="alert" className="text-critical leading-relaxed">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="pressable w-full min-h-[44px] py-2.5 rounded-lg bg-ink text-canvas font-medium disabled:opacity-50"
              >
                {submitting ? 'Sending link…' : 'Send reset link'}
              </button>
            </form>
          )}
        </div>
        </div>
      </main>
    </div>
  );
}
