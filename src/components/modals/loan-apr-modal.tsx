'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { LoanAprCalculator } from '@/components/modals/loan-apr-calculator';

export { LoanAprCalculator };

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
            <Dialog.Close
              className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 -mr-2 -mt-1 inline-flex items-center justify-center rounded-md text-muted hover:text-ink"
              aria-label="Close"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </Dialog.Close>
          </div>
          <LoanAprCalculator currency={currency} maxApr={maxApr} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
