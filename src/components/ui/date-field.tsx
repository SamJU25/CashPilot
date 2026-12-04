'use client';

import * as Popover from '@radix-ui/react-popover';
import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIso(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDisplay(iso: string): string {
  const d = parseIso(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface DateFieldProps {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  className?: string;
  align?: 'start' | 'end';
  ariaLabel?: string;
}

export function DateField({
  value,
  onChange,
  placeholder = 'Pick a date',
  allowClear = false,
  className,
  align = 'start',
  ariaLabel,
}: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseIso(value), [value]);
  const todayIso = useMemo(() => toIso(new Date()), []);

  const initial = selected ?? new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  function handleOpenChange(next: boolean) {
    if (next) {
      const base = parseIso(value) ?? new Date();
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
    }
    setOpen(next);
  }

  function shiftMonth(delta: number) {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const out: { iso: string; day: number; inMonth: boolean }[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      out.push({ iso: toIso(d), day: d.getDate(), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      out.push({ iso: toIso(d), day, inMonth: true });
    }
    while (out.length < 42) {
      const nextDay = out.length - (firstDay + daysInMonth) + 1;
      const d = new Date(viewYear, viewMonth + 1, nextDay);
      out.push({ iso: toIso(d), day: d.getDate(), inMonth: false });
    }
    return out;
  }, [viewYear, viewMonth]);

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={cn(
            'pressable inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-line bg-canvas text-xs text-ink hover:border-ink/30',
            className,
          )}
        >
          <span className={cn('truncate tabular', !value && 'text-muted')}>
            {value ? formatDisplay(value) : placeholder}
          </span>
          <Calendar className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.5} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={6}
          collisionPadding={8}
          className="cp-popover z-[60] w-[264px] max-w-[calc(100vw-16px)] rounded-xl bg-surface border border-line p-3 shadow-lg text-xs origin-[var(--radix-popover-content-transform-origin)]"
        >
          {/* Month Header */}
          <div className="flex items-center justify-between mb-2.5 px-1">
            <span className="font-medium text-ink">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="pressable p-2 rounded-md text-muted hover:text-ink hover:bg-subtle"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="pressable p-2 rounded-md text-muted hover:text-ink hover:bg-subtle"
              >
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 text-center text-[11px] text-muted mb-1">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1 font-medium">
                {w}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {cells.map((c) => {
              const isSelected = c.iso === value;
              const isToday = c.iso === todayIso;
              return (
                <button
                  key={c.iso}
                  type="button"
                  aria-pressed={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => {
                    onChange(c.iso);
                    setOpen(false);
                  }}
                  className={cn(
                    'h-8 rounded-lg tabular transition-[colors,transform] duration-150 active:scale-95',
                    isSelected
                      ? 'bg-ink text-canvas font-medium'
                      : c.inMonth
                        ? 'text-ink hover:bg-subtle'
                        : 'text-muted/75 hover:bg-subtle',
                    isToday && !isSelected && 'ring-1 ring-inset ring-line font-medium',
                  )}
                >
                  {c.day}
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="mt-2.5 pt-2 border-t border-line flex items-center justify-between px-1">
            {allowClear ? (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="pressable px-2 py-1.5 rounded text-muted hover:text-ink"
              >
                Clear
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="pressable px-2 py-1.5 rounded font-medium text-ink hover:underline"
            >
              Today
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
