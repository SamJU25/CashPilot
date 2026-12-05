'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { X } from 'lucide-react';
import { calculateFactorApr, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

interface CalculatorProps {
  currency?: string;
  maxApr?: number;
  isPublic?: boolean;
}

export function LoanAprCalculator({ currency = 'USD', maxApr = 36, isPublic = false }: CalculatorProps) {
  const [mode, setMode] = useState<'repay' | 'factor'>('repay');
  const [amount, setAmount] = useState('');
  const [totalRepay, setTotalRepay] = useState('');
  const [factor, setFactor] = useState('');
  const [days, setDays] = useState('');

  const rawAmt = Number(amount);
  const rawDays = Number(days);
  const rawRepay = Number(totalRepay);
  const rawFactor = Number(factor);

  const amtNum = Math.max(0, Number.isFinite(rawAmt) ? rawAmt : 0);
  const daysNum = Number.isFinite(rawDays) ? rawDays : 0;
  const repayNum = Number.isFinite(rawRepay) ? rawRepay : 0;
  const factorNum = Number.isFinite(rawFactor) ? rawFactor : 0;
  const zeroAmt = amount !== '' && Number.isFinite(rawAmt) && rawAmt === 0;
  const zeroRepay = mode === 'repay' && totalRepay !== '' && Number.isFinite(rawRepay) && rawRepay <= 0;
  const zeroFactor = mode === 'factor' && factor !== '' && Number.isFinite(rawFactor) && rawFactor <= 0;
  const hasNegative =
    (amount !== '' && rawAmt < 0) ||
    (days !== '' && rawDays <= 0) ||
    (mode === 'repay' && totalRepay !== '' && rawRepay < 0) ||
    (mode === 'factor' && factor !== '' && rawFactor < 0);
  const repayTooLow = mode === 'repay' && amtNum > 0 && repayNum > 0 && repayNum < amtNum;
  const factorTooLow = mode === 'factor' && factorNum > 0 && factorNum < 1;
  const daysTooLow = days !== '' && daysNum < 1;
  const secondFilled = mode === 'repay' ? repayNum > 0 : factorNum > 0;
  const hasInput =
    amtNum > 0 && daysNum >= 1 && secondFilled && !repayTooLow && !factorTooLow && !hasNegative;

  const effectiveFactor =
    mode === 'repay'
      ? amtNum > 0
        ? Math.max(1, repayNum / amtNum)
        : 1
      : factorNum || 1;

  const { totalCost, apr } = calculateFactorApr(amtNum, effectiveFactor, Math.max(1, daysNum));
  const isHigh = apr > maxApr;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Calculation mode"
        className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'repay'}
          onClick={() => setMode('repay')}
          className={cn(
            'pressable px-3 py-1.5 rounded-md font-medium',
            mode === 'repay' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          Total to repay
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'factor'}
          onClick={() => setMode('factor')}
          className={cn(
            'pressable px-3 py-1.5 rounded-md font-medium',
            mode === 'factor' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          Factor rate
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 items-end gap-3 text-xs">
        <label className="space-y-1.5 block">
          <span className="text-muted block">You receive ({currency})</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step={currency === 'JPY' ? '1' : '0.01'}
            placeholder="10000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="cp-input w-full px-3 py-2 rounded-lg border bg-canvas tabular text-ink"
          />
        </label>

        {mode === 'repay' ? (
          <label className="space-y-1.5 block">
            <span className="text-muted block">You pay back ({currency})</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step={currency === 'JPY' ? '1' : '0.01'}
              placeholder="11500"
              value={totalRepay}
              onChange={(e) => setTotalRepay(e.target.value)}
              className="cp-input w-full px-3 py-2 rounded-lg border bg-canvas tabular text-ink"
            />
          </label>
        ) : (
          <label className="space-y-1.5 block">
            <span className="text-muted block">Factor rate</span>
            <input
              type="number"
              inputMode="decimal"
              min={1}
              step="0.01"
              placeholder="1.15"
              value={factor}
              onChange={(e) => setFactor(e.target.value)}
              className="cp-input w-full px-3 py-2 rounded-lg border bg-canvas tabular text-ink"
            />
          </label>
        )}

        <label className="space-y-1.5 block">
          <span className="text-muted block">Repayment days</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            placeholder="90"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="cp-input w-full px-3 py-2 rounded-lg border bg-canvas tabular text-ink"
          />
        </label>
      </div>

      <div aria-live="polite" className="p-4 rounded-xl bg-canvas border border-line space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">Real annual rate (APR)</span>
          <span
            className={cn(
              'text-xl font-medium tabular',
              !hasInput ? 'text-muted' : isHigh ? 'text-critical' : 'text-good',
            )}
          >
            {hasInput
              ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(apr)}%`
              : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">Total extra cost</span>
          <span className="tabular font-medium text-ink">
            {hasInput ? formatMoney(totalCost, currency) : '—'}
          </span>
        </div>
        {zeroAmt ? (
          <p className="text-xs text-warning pt-1">
            Enter an amount received greater than 0.
          </p>
        ) : zeroRepay ? (
          <p className="text-xs text-warning pt-1">
            Enter a total repayment amount greater than 0.
          </p>
        ) : zeroFactor ? (
          <p className="text-xs text-warning pt-1">
            Factor rate must be at least 1.0 (e.g. 1.15).
          </p>
        ) : daysTooLow ? (
          <p className="text-xs text-warning pt-1">
            Repayment term must be at least 1 day.
          </p>
        ) : repayTooLow ? (
          <p className="text-xs text-warning pt-1">
            Total repayment cannot be less than the amount received.
          </p>
        ) : factorTooLow ? (
          <p className="text-xs text-warning pt-1">
            Factor rate must be at least 1.0 (e.g. 1.15).
          </p>
        ) : hasNegative ? (
          <p className="text-xs text-warning pt-1">
            Enter positive values to calculate APR.
          </p>
        ) : (
          hasInput && (
            <p className={cn('text-xs pt-1', isHigh ? 'text-critical' : 'text-good')}>
              {isHigh
                ? isPublic
                  ? `Above the ${maxApr}% APR benchmark. Expensive for short-term financing.`
                  : `Above your ${maxApr}% APR limit. Expensive for short-term financing.`
                : isPublic
                  ? `Within the ${maxApr}% APR benchmark.`
                  : `Within your ${maxApr}% APR limit.`}
            </p>
          )
        )}
      </div>
    </div>
  );
}

interface LoanAprModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  maxApr?: number;
}

export function LoanAprModal({ open, onOpenChange, currency, maxApr }: LoanAprModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/35 z-50" />
        <Dialog.Content className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-32px)] max-w-md rounded-xl bg-surface border border-line p-6 shadow-lg space-y-5 max-h-[90dvh] overflow-y-auto scroll-contain">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-sm font-semibold text-ink">
                Loan &amp; advance rate check
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted mt-0.5">
                Convert a factor-rate offer into an annual rate (APR)
              </Dialog.Description>
            </div>
            <Dialog.Close className="pressable p-2 -mr-1 rounded-md text-muted hover:text-ink" aria-label="Close">
              <X className="w-4 h-4" strokeWidth={1.5} />
            </Dialog.Close>
          </div>
          <LoanAprCalculator currency={currency} maxApr={maxApr} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
