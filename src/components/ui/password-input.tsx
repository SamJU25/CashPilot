'use client';

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ className, value, ...props }, ref) {
    const [visible, setVisible] = useState(false);

    return (
      <div className="relative group">
        <input
          {...props}
          ref={ref}
          value={value}
          type={visible ? 'text' : 'password'}
          className={cn(
            'cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 pr-12 rounded-lg border bg-canvas text-ink',
            className,
          )}
        />
        <div className="absolute right-0.5 inset-y-0 flex items-center pointer-events-none">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className={cn(
              'pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 inline-flex items-center justify-center rounded-md text-muted hover:text-ink transition-opacity opacity-75 pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:pointer-events-none [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-80 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto hover:opacity-100',
            )}
          >
            {visible ? (
              <EyeOff className="w-3.5 h-3.5" strokeWidth={1.6} />
            ) : (
              <Eye className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
          </button>
        </div>
      </div>
    );
  },
);
