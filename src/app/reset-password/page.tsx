'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { PasswordInput } from '@/components/ui/password-input';

function ResetPasswordInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!token) {
      toast.error('Reset token is missing from this link');
      return;
    }
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    if (password !== confirm) {
      toast.error('Passwords do not match');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.resetPassword({ token, new_password: password });
      toast.success('Password updated. Sign in with your new password.');
      router.replace('/login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reset failed';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl bg-surface border border-line p-6 space-y-4 text-xs">
      {!token ? (
        <div className="space-y-4">
          <p className="text-critical">This password reset link is incomplete or expired.</p>
          <Link
            href="/forgot-password"
            className="pressable inline-block w-full text-center py-2.5 rounded-lg bg-ink text-canvas font-medium"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="block text-muted">
              New password (min 8 characters)
            </label>
            <PasswordInput
              id="reset-password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reset-confirm-password" className="block text-muted">
              Confirm new password
            </label>
            <PasswordInput
              id="reset-confirm-password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          {submitError && (
            <p className="text-critical leading-relaxed">
              {submitError}{' '}
              <Link href="/forgot-password" className="text-ink underline font-medium">
                Request a new link
              </Link>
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
    <main className="relative min-h-[100svh] flex items-center justify-center px-6 pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px))] bg-canvas">
      <Link
        href="/login"
        className="pressable absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-4 sm:top-7 sm:left-8 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-muted hover:text-ink transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
        Back to sign in
      </Link>

      <div className="w-full max-w-sm space-y-7">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold">CashPilot</span>
        </Link>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-ink">
            Choose a new password
          </h1>
          <p className="text-xs text-muted">Active sessions on other devices will be signed out.</p>
        </div>

        <Suspense
          fallback={
            <div className="rounded-xl bg-surface border border-line p-6 text-xs text-muted">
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
