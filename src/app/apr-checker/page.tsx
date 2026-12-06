'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LoanAprCalculator } from '@/components/modals/loan-apr-calculator';
import { PublicHeader } from '@/components/layout/public-header';
import { HeroAura } from '@/components/landing/hero-aura';
import { SelectField } from '@/components/ui/select-field';
import { COMPACT_CURRENCY_OPTIONS } from '@/lib/format';

export default function PublicAprCheckerPage() {
  const [currency, setCurrency] = useState('USD');

  return (
    <div className="relative min-h-[100svh] flex flex-col">
      <HeroAura />
      <PublicHeader action="auth" />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] py-10 sm:py-14 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]">
        <div className="w-full max-w-lg space-y-6">
          <div className="space-y-2">
          <h1 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-ink">
            Check the real yearly cost of a business loan
          </h1>
          <p className="text-sm text-ink-2 leading-relaxed">
            Short-term advances often look cheaper than they are. Enter what you receive and what
            you pay back to see the annual rate before you sign.
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-line cp-card-elevated p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink">Offer details</span>
            <SelectField
              value={currency}
              onChange={setCurrency}
              options={COMPACT_CURRENCY_OPTIONS}
              align="end"
              ariaLabel="Currency"
              className="py-1.5 px-2.5 min-h-[44px] sm:min-h-[34px]"
            />
          </div>
          <LoanAprCalculator currency={currency} isPublic />
        </div>

        <p className="text-xs text-muted text-center">
          Want to see how repayments affect your weekly cash?{' '}
          <Link href="/signup" className="pressable text-ink font-medium hover:underline min-h-[44px] sm:min-h-0 inline-flex items-center">
            Create a free workspace
          </Link>
        </p>
        </div>
      </main>
    </div>
  );
}
