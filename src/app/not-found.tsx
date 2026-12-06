import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';

export default function NotFound() {
  return (
    <main className="min-h-[100svh] bg-canvas text-ink flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm text-center space-y-5">
        <Link href="/" className="inline-flex items-center gap-2">
          <BrandMark />
          <span className="text-sm font-semibold tracking-tight">CashPilot</span>
        </Link>
        <div className="space-y-1.5">
          <h1 className="font-serif text-3xl font-normal tracking-tight">Page not found</h1>
          <p className="text-xs text-muted">
            The link may have moved or no longer exists.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
          <Link
            href="/"
            className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas font-medium"
          >
            Back to CashPilot
          </Link>
          <Link
            href="/apr-checker"
            className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30"
          >
            Loan rate check
          </Link>
        </div>
      </div>
    </main>
  );
}
