import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

interface MoneyProps {
  amount: string | number | null | undefined;
  currency: string;
  compact?: boolean;
  signed?: boolean;
  decimals?: boolean;
  className?: string;
}

export function Money({ amount, currency, compact, signed, decimals, className }: MoneyProps) {
  return (
    <span className={cn('tabular whitespace-nowrap', className)}>
      {formatMoney(amount, currency, { compact, signed, decimals })}
    </span>
  );
}
