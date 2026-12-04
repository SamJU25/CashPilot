const CURRENCY_LOCALE_MAP: Record<string, string> = {
  BDT: 'en-BD',
  INR: 'en-IN',
  PKR: 'en-PK',
  GBP: 'en-GB',
  EUR: 'de-DE',
  USD: 'en-US',
  CAD: 'en-CA',
  AUD: 'en-AU',
  NZD: 'en-NZ',
  SGD: 'en-SG',
  HKD: 'en-HK',
  MYR: 'ms-MY',
  JPY: 'ja-JP',
  CNY: 'zh-CN',
  CHF: 'de-CH',
  AED: 'en-AE',
  SAR: 'en-SA',
};

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY']);

export function toLocalIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMoney(
  value: string | number | null | undefined,
  currency: string = 'USD',
  opts: { compact?: boolean; signed?: boolean; decimals?: boolean } = {},
): string {
  if (value === null || value === undefined || value === '') return '—';
  const rawNum = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(rawNum)) return '—';
  const num = Math.abs(rawNum) < 0.005 ? 0 : rawNum;

  const code = (currency || 'USD').toUpperCase();
  const locale = CURRENCY_LOCALE_MAP[code] || 'en-US';
  const isZeroDec = ZERO_DECIMAL_CURRENCIES.has(code);
  const showDecimals = isZeroDec ? false : (opts.decimals ?? Math.abs(num) < 100_000);

  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    notation: opts.compact ? 'compact' : 'standard',
    minimumFractionDigits: opts.compact ? 0 : showDecimals ? 2 : 0,
    maximumFractionDigits: opts.compact ? 1 : showDecimals ? 2 : 0,
  }).format(Math.abs(num));

  if (num < 0) return `-${formatted}`;
  if (opts.signed && num > 0) return `+${formatted}`;
  return formatted;
}

export function formatShortDate(iso: string | null | undefined, includeYear = false): string {
  if (!iso) return '—';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  }).format(d);
}

export function formatDateRange(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
): string {
  if (!startIso && !endIso) return '—';
  if (!startIso) return formatShortDate(endIso);
  if (!endIso) return formatShortDate(startIso);
  const start = new Date(`${startIso.slice(0, 10)}T00:00:00`);
  const end = new Date(`${endIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${formatShortDate(startIso)}–${formatShortDate(endIso)}`;
  }
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    if (start.getDate() === end.getDate()) return formatShortDate(startIso);
    return `${formatShortDate(startIso)}–${end.getDate()}`;
  }
  return `${formatShortDate(startIso)}–${formatShortDate(endIso)}`;
}

export function pluralize(count: number, singular: string, plural?: string): string {
  const rule = new Intl.PluralRules('en-US').select(count);
  const word = rule === 'one' ? singular : (plural ?? `${singular}s`);
  return `${count} ${word}`;
}

const NAME_SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v', 'phd', 'md']);

function firstGrapheme(str: string): string {
  if (!str) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const first = seg.segment(str)[Symbol.iterator]().next();
    return first.done ? '' : first.value.segment.toUpperCase();
  }
  return Array.from(str)[0]?.toUpperCase() ?? '';
}

export function getInitials(name: string): string {
  const rawParts = name.trim().split(/\s+/).filter(Boolean);
  const parts =
    rawParts.length > 1 && NAME_SUFFIXES.has(rawParts[rawParts.length - 1].toLowerCase())
      ? rawParts.slice(0, -1)
      : rawParts;
  if (parts.length === 0) return 'U';
  if (parts.length === 1) {
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      const graphemes = Array.from(seg.segment(parts[0]), (s) => s.segment);
      return graphemes.slice(0, 2).join('').toUpperCase();
    }
    const chars = Array.from(parts[0]);
    return chars.slice(0, 2).join('').toUpperCase();
  }
  return `${firstGrapheme(parts[0])}${firstGrapheme(parts[parts.length - 1])}`;
}

export function calculateFactorApr(amount: number, factor: number, days: number, fees: number = 0) {
  const safeAmt = Math.max(0, amount);
  const safeDays = Math.max(1, days);
  const factorCost = Math.max(0, safeAmt * (factor - 1));
  const totalCost = factorCost + Math.max(0, fees);
  const apr = safeAmt > 0 ? (totalCost / safeAmt) * (365 / safeDays) * 100 : 0;
  return {
    totalCost,
    apr,
    isHighCost: apr > 36,
  };
}

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', label: 'USD ($) · US Dollar' },
  { code: 'BDT', label: 'BDT (৳) · Bangladeshi Taka' },
  { code: 'GBP', label: 'GBP (£) · British Pound' },
  { code: 'EUR', label: 'EUR (€) · Euro' },
  { code: 'INR', label: 'INR (₹) · Indian Rupee' },
  { code: 'PKR', label: 'PKR (Rs) · Pakistani Rupee' },
  { code: 'AED', label: 'AED · UAE Dirham' },
  { code: 'SAR', label: 'SAR · Saudi Riyal' },
  { code: 'SGD', label: 'SGD ($) · Singapore Dollar' },
  { code: 'MYR', label: 'MYR (RM) · Malaysian Ringgit' },
  { code: 'CAD', label: 'CAD ($) · Canadian Dollar' },
  { code: 'AUD', label: 'AUD ($) · Australian Dollar' },
  { code: 'NZD', label: 'NZD ($) · New Zealand Dollar' },
  { code: 'HKD', label: 'HKD ($) · Hong Kong Dollar' },
  { code: 'JPY', label: 'JPY (¥) · Japanese Yen' },
  { code: 'CNY', label: 'CNY (¥) · Chinese Yuan' },
  { code: 'CHF', label: 'CHF · Swiss Franc' },
];

export function detectBrowserTimezone(): string {
  try {
    const tz =
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
    return tz && tz.length <= 64 ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

export const SUPPORTED_TIMEZONES = [
  { value: 'Asia/Dhaka', label: 'Asia / Dhaka (GMT+6)' },
  { value: 'UTC', label: 'UTC (GMT+0)' },
  { value: 'America/New_York', label: 'America / New York (ET)' },
  { value: 'America/Chicago', label: 'America / Chicago (CT)' },
  { value: 'America/Los_Angeles', label: 'America / Los Angeles (PT)' },
  { value: 'America/Toronto', label: 'America / Toronto (ET)' },
  { value: 'Europe/London', label: 'Europe / London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Europe / Paris (CET)' },
  { value: 'Europe/Berlin', label: 'Europe / Berlin (CET)' },
  { value: 'Asia/Dubai', label: 'Asia / Dubai (GMT+4)' },
  { value: 'Asia/Riyadh', label: 'Asia / Riyadh (GMT+3)' },
  { value: 'Asia/Karachi', label: 'Asia / Karachi (GMT+5)' },
  { value: 'Asia/Kolkata', label: 'Asia / Kolkata (GMT+5:30)' },
  { value: 'Asia/Kuala_Lumpur', label: 'Asia / Kuala Lumpur (GMT+8)' },
  { value: 'Asia/Singapore', label: 'Asia / Singapore (GMT+8)' },
  { value: 'Asia/Hong_Kong', label: 'Asia / Hong Kong (GMT+8)' },
  { value: 'Asia/Tokyo', label: 'Asia / Tokyo (GMT+9)' },
  { value: 'Australia/Sydney', label: 'Australia / Sydney (AEST)' },
];
