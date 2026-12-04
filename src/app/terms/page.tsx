import Link from 'next/link';
import type { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { BrandMark } from '@/components/ui/brand-mark';

export const metadata: Metadata = {
  title: 'Terms of Service · CashPilot',
  description: 'Terms governing use of CashPilot cash flow planning workspaces and Pro subscriptions.',
};

export default function TermsPage() {
  return (
    <main className="min-h-[100dvh] bg-canvas text-ink px-5 sm:px-8 py-12">
      <div className="w-full max-w-2xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            <BrandMark />
            <span className="text-sm font-semibold tracking-tight">CashPilot</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-muted hover:text-ink transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            Back
          </Link>
        </div>

        <header className="space-y-2 border-b border-line pb-6">
          <h1 className="font-serif text-3xl font-normal tracking-tight">Terms of Service</h1>
          <p className="text-xs text-muted">Last updated: December 4, 2026</p>
        </header>

        <div className="rounded-2xl bg-surface border border-line p-6 sm:p-8 space-y-6 text-sm text-ink-2 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">1. Planning software, not financial advice</h2>
            <p>
              CashPilot is a cash-flow organization and forecasting tool built from the bank statements, bills, and
              invoices you supply. Projections, loan APR estimates, and AI assistant explanations are informational
              only and do not constitute accounting, tax, legal, or investment advice. Verify critical figures before
              making tax filings, payroll, or borrowing commitments.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">2. Accounts &amp; workspace security</h2>
            <p>
              You are responsible for keeping your login password and any connected custom AI API keys confidential,
              and for verifying uploaded statement data. You may only upload statements and financial records you are
              authorized to process for your business.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">3. Free &amp; Pro plans</h2>
            <p>
              Core statement importing, forecasting, bills, invoices, and APR calculation are available on the Free
              plan. Pro subscriptions ($9/month unless stated otherwise at checkout) include managed AI assistant
              monthly token allowances, billed recurringly through Stripe and cancelable anytime via the billing portal.
              Optional pay-as-you-go AI token top-up packs ($3 per pack) do not expire and are billed as one-time Stripe
              payments.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">4. Acceptable use &amp; availability</h2>
            <p>
              You agree not to attempt unauthorized access to other workspaces, circumvent rate limits or usage quotas,
              or upload malicious files. We strive for reliable uptime, though service availability and third-party AI
              provider uptime are not guaranteed without interruption.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">5. Limitation of liability</h2>
            <p>
              To the extent permitted by law, CashPilot is provided &ldquo;as is&rdquo; and is not liable for indirect
              or consequential damages, missed payments, or financing decisions made using imported or forecasted data.
            </p>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted pt-2">
          <span>© {new Date().getFullYear()} CashPilot</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-ink transition-colors">
              Privacy Policy
            </Link>
            <Link href="/apr-checker" className="hover:text-ink transition-colors">
              Loan rate check
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
