'use client';

import * as Popover from '@radix-ui/react-popover';
import { useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatShortDate, toLocalIsoDate } from '@/lib/format';

const DAY_ARIA_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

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
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function formatDisplay(iso: string): string {
  return formatShortDate(iso, true);
}

interface DateFieldProps {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  className?: string;
  align?: 'start' | 'end';
  ariaLabel?: string;
}

export function DateField({
  id,
  value,
  onChange,
  placeholder = 'Pick a date',
  allowClear = false,
  disabled = false,
  className,
  align = 'start',
  ariaLabel,
}: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => parseIso(value), [value]);
  const todayIso = toLocalIsoDate();
  const displayStr = formatDisplay(value);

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
    const out: { iso: string; day: number; inMonth: boolean; ariaLabel: string }[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      out.push({ iso: toLocalIsoDate(d), day: d.getDate(), inMonth: false, ariaLabel: DAY_ARIA_FORMATTER.format(d) });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      out.push({ iso: toLocalIsoDate(d), day, inMonth: true, ariaLabel: DAY_ARIA_FORMATTER.format(d) });
    }
    while (out.length < 42) {
      const nextDay = out.length - (firstDay + daysInMonth) + 1;
      const d = new Date(viewYear, viewMonth + 1, nextDay);
      out.push({ iso: toLocalIsoDate(d), day: d.getDate(), inMonth: false, ariaLabel: DAY_ARIA_FORMATTER.format(d) });
    }
    return out;
  }, [viewYear, viewMonth]);

  function handleDayKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = idx + 1;
    else if (e.key === 'ArrowLeft') nextIdx = idx - 1;
    else if (e.key === 'ArrowDown') nextIdx = idx + 7;
    else if (e.key === 'ArrowUp') nextIdx = idx - 7;
    else if (e.key === 'Home') nextIdx = idx - (idx % 7);
    else if (e.key === 'End') nextIdx = idx + (6 - (idx % 7));
    if (nextIdx === null || nextIdx < 0 || nextIdx >= cells.length) return;
    e.preventDefault();
    const btns = gridRef.current?.querySelectorAll<HTMLButtonElement>('button[data-day-idx]');
    btns?.[nextIdx]?.focus();
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={ariaLabel}
          className={cn(
            'cp-input pressable inline-flex items-center justify-between gap-2 min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg bg-canvas text-sm sm:text-xs text-ink disabled:opacity-50',
            className,
          )}
        >
          <span className={cn('truncate tabular', !displayStr && 'text-muted')}>
            {displayStr || placeholder}
          </span>
          <Calendar className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.5} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          role="dialog"
          aria-label="Choose date"
          align={align}
          sideOffset={6}
          collisionPadding={12}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="cp-popover z-[60] w-[280px] sm:w-[264px] max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto scroll-contain rounded-xl bg-surface border border-line p-3 shadow-lg text-xs origin-[var(--radix-popover-content-transform-origin)]"
        >
          {/* Month Header */}
          <div className="flex items-center justify-between mb-2.5 px-1">
            <span aria-live="polite" className="font-medium text-ink">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 inline-flex items-center justify-center rounded-md text-muted hover:text-ink hover:bg-subtle"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 inline-flex items-center justify-center rounded-md text-muted hover:text-ink hover:bg-subtle"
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
          <div ref={gridRef} className="grid grid-cols-7 gap-0.5 text-center">
            {cells.map((c, idx) => {
              const isSelected = c.iso === value;
              const isToday = c.iso === todayIso;
              return (
                <button
                  key={c.iso}
                  type="button"
                  data-day-idx={idx}
                  aria-label={c.ariaLabel}
                  aria-pressed={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  onKeyDown={(e) => handleDayKeyDown(e, idx)}
                  onClick={() => {
                    onChange(c.iso);
                    setOpen(false);
                  }}
                  className={cn(
                    'h-11 sm:h-8 rounded-lg tabular transition-colors duration-150 active:scale-95',
                    isSelected
                      ? 'bg-ink text-canvas font-medium'
                      : c.inMonth
                        ? 'text-ink hover:bg-subtle'
                        : 'text-muted hover:bg-subtle',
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
                className="pressable px-3 min-h-[44px] sm:min-h-0 py-1.5 rounded text-muted hover:text-ink"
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
              className="pressable px-3 min-h-[44px] sm:min-h-0 py-1.5 rounded font-medium text-ink hover:underline"
            >
              Today
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
