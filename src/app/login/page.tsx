'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { GoogleAuthButton } from '@/components/ui/google-auth-button';
import { PasswordInput } from '@/components/ui/password-input';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const expired = params.get('expired') === '1';
    const oauthErr = params.get('oauth_error');
    if (expired) {
      toast.error('Session expired. Please sign in again.');
    }
    if (oauthErr) {
      toast.error(oauthErr);
    }
    if (expired || oauthErr) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error('Please enter your work email');
      return;
    }
    setSubmitting(true);
    try {
      await api.login({ email: cleanEmail, password });
      router.replace('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  }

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
            Sign in to CashPilot
          </h1>
          <p className="text-xs text-muted">Cash flow, bills, and invoices in one place</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-surface border border-line p-6 space-y-4 text-xs"
        >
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-muted">
                Password
              </label>
              <Link href="/forgot-password" className="text-accent hover:underline py-1 inline-block">
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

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

          <GoogleAuthButton />
        </form>

        <p className="text-xs text-muted text-center">
          New to CashPilot?{' '}
          <Link href="/signup" className="text-ink font-medium hover:underline py-1 inline-block">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
