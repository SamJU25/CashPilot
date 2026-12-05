'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { GoogleAuthButton } from '@/components/ui/google-auth-button';
import { HeroAura } from '@/components/landing/hero-aura';
import { PasswordInput } from '@/components/ui/password-input';
import { SelectField } from '@/components/ui/select-field';
import { detectBrowserTimezone, SUPPORTED_CURRENCIES } from '@/lib/format';
import { cn } from '@/lib/utils';

const CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((c) => ({
  value: c.code,
  label: c.label,
  shortLabel: c.code,
}));

type SignupField = 'name' | 'org' | 'email' | 'password' | 'confirm' | null;

export default function SignupPage() {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const orgRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<SignupField>(null);

  function clearFieldError(field: SignupField) {
    if (formError) setFormError(null);
    if (invalidField === field) setInvalidField(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanName = fullName.trim();
    const cleanOrg = orgName.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setFormError('Enter your name.');
      setInvalidField('name');
      nameRef.current?.focus();
      return;
    }
    if (!cleanOrg) {
      setFormError('Enter your company name.');
      setInvalidField('org');
      orgRef.current?.focus();
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Enter a valid work email address.');
      setInvalidField('email');
      emailRef.current?.focus();
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      setInvalidField('password');
      passwordRef.current?.focus();
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      setInvalidField('confirm');
      confirmRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setInvalidField(null);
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
      setFormError(err instanceof Error ? err.message : 'Sign up failed');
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
            Create your account
          </h1>
          <p className="text-xs text-muted">
            Upload read-only statements. No bank password needed.
          </p>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 space-y-4 text-xs"
        >
          <label className="block space-y-1.5">
            <span className="text-muted">Your name</span>
            <input
              ref={nameRef}
              type="text"
              enterKeyHint="next"
              autoComplete="name"
              maxLength={120}
              aria-invalid={invalidField === 'name'}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError('name');
              }}
              placeholder="Sam Rahman"
              className={cn(
                'cp-input w-full px-3 py-2 rounded-lg border bg-canvas text-ink',
                invalidField === 'name' && 'border-critical/60',
              )}
            />
          </label>

          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <label className="block space-y-1.5 min-w-0">
              <span className="text-muted">Company name</span>
              <input
                ref={orgRef}
                type="text"
                enterKeyHint="next"
                autoComplete="organization"
                maxLength={120}
                aria-invalid={invalidField === 'org'}
                value={orgName}
                onChange={(e) => {
                  setOrgName(e.target.value);
                  clearFieldError('org');
                }}
                placeholder="Acme Trading"
                className={cn(
                  'cp-input w-full min-h-[38px] px-3 py-2 rounded-lg border bg-canvas text-ink',
                  invalidField === 'org' && 'border-critical/60',
                )}
              />
            </label>

            <div className="space-y-1.5 min-w-[96px]">
              <label htmlFor="signup-currency" className="text-muted block">
                Currency
              </label>
              <SelectField
                id="signup-currency"
                value={currency}
                onChange={setCurrency}
                options={CURRENCY_OPTIONS}
                align="end"
                ariaLabel="Currency"
                className="w-full"
              />
            </div>
          </div>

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
                clearFieldError('email');
              }}
              placeholder="sam@company.com"
              className={cn(
                'cp-input w-full px-3 py-2 rounded-lg border bg-canvas text-ink',
                invalidField === 'email' && 'border-critical/60',
              )}
            />
          </label>

          <div className="space-y-1.5">
            <label htmlFor="signup-password" className="block text-muted">
              Password (min 8 characters)
            </label>
            <PasswordInput
              ref={passwordRef}
              id="signup-password"
              enterKeyHint="next"
              maxLength={128}
              autoComplete="new-password"
              aria-invalid={invalidField === 'password'}
              className={invalidField === 'password' ? 'border-critical/60' : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-confirm-password" className="block text-muted">
              Confirm password
            </label>
            <PasswordInput
              ref={confirmRef}
              id="signup-confirm-password"
              enterKeyHint="done"
              maxLength={128}
              autoComplete="new-password"
              aria-invalid={invalidField === 'confirm'}
              className={invalidField === 'confirm' ? 'border-critical/60' : undefined}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearFieldError('confirm');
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
            {submitting ? 'Creating account…' : 'Create account'}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-line" />
            <span className="px-2.5 text-[11px] text-muted">or</span>
            <div className="flex-1 border-t border-line" />
          </div>

          <GoogleAuthButton currency={currency} mode="signup" />

          <p className="text-[11px] text-muted text-center leading-relaxed">
            By creating an account, you agree to the{' '}
            <Link href="/terms" className="text-ink hover:underline py-1 inline-block">
              Terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-ink hover:underline py-1 inline-block">
              Privacy Policy
            </Link>
            .
          </p>
        </form>

        <p className="text-xs text-muted text-center">
          Already have an account?{' '}
          <Link href="/login" className="text-ink font-medium hover:underline py-1.5 inline-block">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
