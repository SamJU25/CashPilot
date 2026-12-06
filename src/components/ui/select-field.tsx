'use client';

import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  shortLabel?: string;
}

interface SelectFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  align?: 'start' | 'end';
  ariaLabel?: string;
  disabled?: boolean;
  variant?: 'default' | 'inline';
  showChevron?: boolean;
  title?: string;
}

export function SelectField({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select',
  className,
  align = 'start',
  ariaLabel,
  disabled = false,
  variant = 'default',
  showChevron = true,
  title,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          title={title}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            variant === 'inline'
              ? 'pressable inline-flex items-center justify-between gap-1.5 px-2.5 py-2 sm:py-1 min-h-[38px] sm:min-h-0 rounded-md border border-line/80 bg-subtle text-xs font-normal text-ink-2 hover:bg-canvas hover:border-ink/25 hover:text-ink data-[state=open]:bg-canvas data-[state=open]:border-ink/30 data-[state=open]:text-ink transition-colors duration-150 focus-visible:outline-accent disabled:opacity-65 disabled:pointer-events-none'
              : 'pressable cp-input inline-flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-lg border bg-canvas text-sm sm:text-xs text-ink focus-visible:outline-accent disabled:opacity-60 disabled:pointer-events-none',
            className,
          )}
        >
          <span className="truncate">{selected ? (selected.shortLabel ?? selected.label) : placeholder}</span>
          {showChevron && (
            <ChevronDown
              className={cn(
                'w-3.5 h-3.5 text-muted shrink-0 transition-transform duration-150 [transition-timing-function:var(--ease-out)]',
                open && 'rotate-180',
              )}
              strokeWidth={1.5}
            />
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          role="listbox"
          aria-label={ariaLabel}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="cp-popover z-[60] min-w-[180px] max-w-[min(320px,calc(100vw-24px))] max-h-[min(15rem,calc(var(--radix-popover-content-available-height,240px)-12px))] overflow-y-auto scroll-contain rounded-xl bg-surface border border-line p-1 shadow-md text-xs origin-[var(--radix-popover-content-transform-origin)]"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'pressable w-full flex items-center justify-between gap-3 px-2.5 min-h-[44px] sm:min-h-0 py-2.5 rounded-lg text-left',
                  active ? 'bg-subtle text-ink font-medium' : 'text-ink-2 hover:bg-subtle hover:text-ink',
                )}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 text-ink shrink-0" strokeWidth={1.75} />}
              </button>
            );
          })}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
