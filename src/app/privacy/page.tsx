import Link from 'next/link';
import type { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { BrandMark } from '@/components/ui/brand-mark';

export const metadata: Metadata = {
  title: 'Privacy Policy · CashPilot',
  description: 'How CashPilot handles bank statement uploads, workspace data, encrypted AI keys, and billing.',
};

export default function PrivacyPage() {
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
          <h1 className="font-serif text-3xl font-normal tracking-tight">Privacy Policy</h1>
          <p className="text-xs text-muted">Last updated: December 4, 2026</p>
        </header>

        <div className="rounded-2xl bg-surface border border-line p-6 sm:p-8 space-y-6 text-sm text-ink-2 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">1. Information you provide</h2>
            <p>
              CashPilot collects your account details (name, work email, workspace name, base currency, and timezone) and
              the read-only CSV or PDF bank statements, bills, and invoices you choose to upload or enter. CashPilot
              never asks for online banking logins or passwords and cannot initiate bank transfers.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">2. How your data is used</h2>
            <p>
              Your statement rows, scheduled bills, and open invoices are used strictly to compute cash-flow forecasts,
              track balances, flag possible duplicate or transfer entries, and power the workspace features you request.
              Your data is scoped to your workspace and is never sold or shared with advertisers.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">3. AI assistant &amp; custom API keys</h2>
            <p>
              When you ask a question in the AI assistant on a Pro plan, with pay-as-you-go tokens, or using a custom AI
              provider key (OpenRouter, OpenAI, Anthropic Claude, Google Gemini, DeepSeek, Z.ai, or Groq), only the summary context needed
              to answer your question is sent to the selected model provider. Custom API keys are encrypted at rest
              before storage and are never returned in plaintext to the browser.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">4. Billing &amp; cookies</h2>
            <p>
              Paid subscriptions are processed by Stripe. CashPilot stores only billing status and Stripe customer or
              subscription identifiers, not full payment card details. Essential HTTP-only cookies are used strictly for
              authentication and CSRF protection.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">5. Export &amp; removal</h2>
            <p>
              You can export your categorized ledger to CSV anytime from Transactions, undo individual statement imports,
              or clear sample data from the workspace banner. To request full workspace deletion, contact your workspace
              administrator or support.
            </p>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted pt-2">
          <span>© {new Date().getFullYear()} CashPilot</span>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-ink transition-colors">
              Terms of Service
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
