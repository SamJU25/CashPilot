'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-[100svh] bg-canvas text-ink flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm text-center space-y-5">
          <div className="inline-flex items-center gap-2">
            <BrandMark />
            <span className="text-sm font-semibold tracking-tight">CashPilot</span>
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-normal tracking-tight">Something went wrong</h1>
            <p className="text-xs text-muted">
              An unexpected error interrupted this page. Your saved data is unaffected.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => reset()}
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas font-medium"
            >
              Try again
            </button>
            <Link
              href="/"
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30"
            >
              Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
