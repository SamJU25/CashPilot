'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not request reset link');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-[100dvh] flex items-center justify-center px-6 py-16 bg-canvas">
      <Link
        href="/login"
        className="absolute top-4 left-4 sm:top-7 sm:left-8 inline-flex items-center gap-1 px-2 py-2 rounded-lg text-xs text-muted hover:text-ink transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
        Back to sign in
      </Link>

      <div className="w-full max-w-sm space-y-7">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold tracking-tight">CashPilot</span>
        </Link>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-ink">
            Reset your password
          </h1>
          <p className="text-xs text-muted">
            Enter your work email and we will send a reset link.
          </p>
        </div>

        <div className="rounded-xl bg-surface border border-line p-6 space-y-4 text-xs">
          {sent ? (
            <div key="sent" className="cp-step-in space-y-4">
              <p className="text-ink leading-relaxed">
                If an account exists for <span className="font-medium">{email}</span>, a password
                reset link has been sent.
              </p>
              <Link
                href="/login"
                className="pressable inline-block w-full text-center py-2.5 rounded-lg bg-ink text-canvas font-medium"
              >
                Return to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-muted">Work email</span>
                <input
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sam@company.com"
                  className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="pressable w-full py-2.5 rounded-lg bg-ink text-canvas font-medium disabled:opacity-50"
              >
                {submitting ? 'Sending link…' : 'Send reset link'}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
