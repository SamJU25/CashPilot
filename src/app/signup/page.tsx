'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { GoogleAuthButton } from '@/components/ui/google-auth-button';
import { PasswordInput } from '@/components/ui/password-input';
import { SelectField } from '@/components/ui/select-field';
import { detectBrowserTimezone, SUPPORTED_CURRENCIES } from '@/lib/format';

const CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((c) => ({
  value: c.code,
  label: c.label,
  shortLabel: c.code,
}));

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanName = fullName.trim();
    const cleanOrg = orgName.trim();
    const cleanEmail = email.trim();
    if (!cleanName) {
      toast.error('Please enter your name');
      return;
    }
    if (!cleanOrg) {
      toast.error('Please enter your company name');
      return;
    }
    if (!cleanEmail) {
      toast.error('Please enter your work email');
      return;
    }
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setSubmitting(true);
    try {
      await api.signup({
        full_name: cleanName,
        org_name: cleanOrg,
        base_currency: currency,
        timezone: detectBrowserTimezone(),
        email: cleanEmail,
        password,
      });
      toast.success('Workspace created');
      router.replace('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign up failed');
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
            Create your account
          </h1>
          <p className="text-xs text-muted">
            Upload read-only statements. No bank password needed.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-surface border border-line p-6 space-y-4 text-xs"
        >
          <label className="block space-y-1.5">
            <span className="text-muted">Your name</span>
            <input
              type="text"
              required
              autoComplete="name"
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Sam Rahman"
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink"
            />
          </label>

          <div className="grid grid-cols-[1fr_auto] gap-3">
            <label className="block space-y-1.5 min-w-0">
              <span className="text-muted">Company name</span>
              <input
                type="text"
                required
                autoComplete="organization"
                maxLength={120}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Trading"
                className="w-full h-9 px-3 rounded-lg border border-line bg-canvas text-ink"
              />
            </label>

            <div className="space-y-1.5 min-w-[96px]">
              <span className="text-muted block">Currency</span>
              <SelectField
                value={currency}
                onChange={setCurrency}
                options={CURRENCY_OPTIONS}
                align="end"
                ariaLabel="Currency"
                className="w-full h-9 py-0"
              />
            </div>
          </div>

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
            <label htmlFor="signup-password" className="block text-muted">
              Password (min 8 characters)
            </label>
            <PasswordInput
              id="signup-password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-confirm-password" className="block text-muted">
              Confirm password
            </label>
            <PasswordInput
              id="signup-confirm-password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="pressable w-full min-h-[42px] py-2.5 rounded-lg bg-ink text-canvas font-medium disabled:opacity-50"
          >
            {submitting ? 'Creating account…' : 'Create account'}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-line" />
            <span className="px-2.5 text-[11px] text-muted">or</span>
            <div className="flex-1 border-t border-line" />
          </div>

          <GoogleAuthButton currency={currency} />

          <p className="text-[11px] text-muted text-center leading-relaxed">
            By creating an account, you agree to the{' '}
            <Link href="/terms" className="text-ink hover:underline py-0.5 inline-block">
              Terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-ink hover:underline py-0.5 inline-block">
              Privacy Policy
            </Link>
            .
          </p>
        </form>

        <p className="text-xs text-muted text-center">
          Already have an account?{' '}
          <Link href="/login" className="text-ink font-medium hover:underline py-1 inline-block">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
