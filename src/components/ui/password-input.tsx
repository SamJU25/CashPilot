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
            'cp-input w-full px-3 py-2 pr-11 rounded-lg border bg-canvas text-ink',
            className,
          )}
        />
        <div className="absolute right-1 inset-y-0 flex items-center pointer-events-none">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className={cn(
              'pressable p-2.5 rounded-md text-muted hover:text-ink transition-opacity opacity-0 pointer-events-none group-focus-within:opacity-80 group-focus-within:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto hover:opacity-100',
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
