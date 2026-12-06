import { ChevronRight } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Money } from './money';

interface KpiCardProps {
  label: string;
  amount: string | number;
  currency: string;
  sublabel: string;
  tone?: 'default' | 'good' | 'warning' | 'critical';
  trustNote?: string;
  onClick?: () => void;
  className?: string;
}

export function KpiCard({
  label,
  amount,
  currency,
  sublabel,
  tone = 'default',
  trustNote,
  onClick,
  className,
}: KpiCardProps) {
  const toneClass =
    tone === 'critical'
      ? 'text-critical'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'good'
          ? 'text-good'
          : 'text-ink';

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'pressable-card text-left p-4 sm:p-5 rounded-xl bg-surface border border-line hover:border-ink/25 w-full overflow-hidden',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="truncate">{label}</span>
        {trustNote ? (
          <span className="inline-flex items-center gap-1.5 text-warning shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden />
            {trustNote}
          </span>
        ) : onClick ? (
          <ChevronRight className="w-3.5 h-3.5 text-muted/70 shrink-0" strokeWidth={1.75} aria-hidden />
        ) : null}
      </div>
      <div
        className={cn('kpi-num mt-2 min-w-0 truncate', toneClass)}
        title={formatMoney(amount, currency)}
      >
        <Money amount={amount} currency={currency} decimals={false} />
      </div>
      <div className="text-xs text-muted mt-2 truncate">{sublabel}</div>
    </button>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="p-5 rounded-xl bg-surface border border-line h-[116px] space-y-3">
      <div className="cp-skeleton h-3 w-24 rounded bg-subtle" />
      <div className="cp-skeleton h-7 w-32 rounded bg-subtle" />
      <div className="cp-skeleton h-3 w-28 rounded bg-subtle" />
    </div>
  );
}
