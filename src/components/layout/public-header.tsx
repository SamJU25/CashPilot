import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';

type HeaderAction = 'login' | 'signup' | 'auth';

interface PublicHeaderProps {
  /** Action link(s) shown on the right of the public top bar. */
  action?: HeaderAction;
  /** Optional muted prompt next to the action button on wider screens. */
  hint?: string;
}

/** Shared minimal top bar for standalone auth, legal, and calculator pages. */
export function PublicHeader({ action = 'auth', hint }: PublicHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
      <div className="relative w-full max-w-5xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 h-14 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="pressable flex items-center gap-2 shrink-0 min-h-[44px] sm:min-h-0 py-1.5 pr-1"
        >
          <BrandMark />
          <span className="text-sm font-semibold text-ink">CashPilot</span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
          {hint && <span className="hidden sm:inline text-muted">{hint}</span>}
          {action === 'auth' ? (
            <>
              <Link
                href="/login"
                className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 whitespace-nowrap"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium whitespace-nowrap"
              >
                Get started
              </Link>
            </>
          ) : action === 'signup' ? (
            <Link
              href="/signup"
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 whitespace-nowrap"
            >
              Create account
            </Link>
          ) : (
            <Link
              href="/login"
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 whitespace-nowrap"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
