import { describe, expect, it } from 'vitest';
import {
  calculateFactorApr,
  formatDateRange,
  formatMoney,
  formatShortDate,
  getInitials,
  getOrgTodayIso,
  pluralize,
} from '@/lib/format';

describe('formatMoney', () => {
  it('formats standard USD, JPY, negative, signed, and invalid values cleanly', () => {
    expect(formatMoney('1250.5', 'USD')).toBe('$1,250.50');
    expect(formatMoney(-400, 'USD')).toBe('-$400.00');
    expect(formatMoney(500, 'USD', { signed: true })).toBe('+$500.00');
    expect(formatMoney('12500.75', 'JPY')).toMatch(/^[¥￥]12,501$/);
    expect(formatMoney(150_000, 'USD')).toBe('$150,000');
    expect(formatMoney('not-a-number', 'USD')).toBe('—');
    expect(formatMoney(null, 'USD')).toBe('—');
    expect(formatMoney(1234, 'INVALID_CODE')).toBe('1,234.00');
    expect(getInitials(null)).toBe('U');
  });
});

describe('dates, plurals, initials, and APR math', () => {
  it('formats dates and ranges accurately', () => {
    expect(formatShortDate('2026-12-06')).toBe('Dec 6');
    expect(formatShortDate('2026-12-06', true)).toBe('Dec 6, 2026');
    expect(formatDateRange('2026-12-06', '2026-12-10')).toBe('Dec 6–10');
    expect(formatDateRange('2026-11-28', '2026-12-04')).toBe('Nov 28–Dec 4');
    expect(getOrgTodayIso('UTC')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('handles pluralize and initials cleanly', () => {
    expect(pluralize(1, 'account')).toBe('1 account');
    expect(pluralize(3, 'account')).toBe('3 accounts');
    expect(getInitials('Sam Rahman')).toBe('SR');
    expect(getInitials('Sam PhD')).toBe('SA');
  });

  it('computes factor APR accurately', () => {
    const res = calculateFactorApr(20_000, 1.15, 90, 0);
    expect(res.totalCost).toBeCloseTo(3000, 2);
    expect(res.apr).toBeCloseTo(60.83, 1);
    expect(res.isHighCost).toBe(true);
  });
});
