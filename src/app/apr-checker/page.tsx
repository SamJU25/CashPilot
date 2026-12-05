'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { LoanAprCalculator } from '@/components/modals/loan-apr-modal';
import { BrandMark } from '@/components/ui/brand-mark';
import { HeroAura } from '@/components/landing/hero-aura';
import { SelectField } from '@/components/ui/select-field';
import { SUPPORTED_CURRENCIES } from '@/lib/format';

const CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((c) => ({
  value: c.code,
  label: c.label,
  shortLabel: c.code,
}));

export default function PublicAprCheckerPage() {
  const [currency, setCurrency] = useState('USD');

  return (
    <main className="relative min-h-[100svh] flex items-center justify-center pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px))]">
      <HeroAura />

      <Link
        href="/"
        className="pressable z-10 absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-[max(1rem,env(safe-area-inset-left))] sm:top-7 sm:left-8 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-muted hover:text-ink transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
        Back
      </Link>

      <div className="relative z-10 w-full max-w-lg space-y-7">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold">CashPilot</span>
        </Link>

        <div className="space-y-2">
          <h1 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-ink">
            Check the real yearly cost of a business loan
          </h1>
          <p className="text-sm text-ink-2 leading-relaxed">
            Short-term advances often look cheaper than they are. Enter what you receive and what
            you pay back to see the annual rate before you sign.
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-line cp-card-elevated p-6 space-y-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink">Offer details</span>
            <SelectField
              value={currency}
              onChange={setCurrency}
              options={CURRENCY_OPTIONS}
              align="end"
              ariaLabel="Currency"
              className="py-1.5 px-2.5 min-h-[34px]"
            />
          </div>
          <LoanAprCalculator currency={currency} isPublic />
        </div>

        <p className="text-xs text-muted text-center">
          Want to see how repayments affect your weekly cash?{' '}
          <Link href="/signup" className="text-ink font-medium hover:underline py-1 inline-block">
            Create a free workspace
          </Link>
        </p>
      </div>
    </main>
  );
}
