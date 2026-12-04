'use client';

import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

export function PasswordInput({ className, value, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div
      className="relative group"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setVisible(false);
        }
      }}
    >
      <input
        {...props}
        value={value}
        type={visible ? 'text' : 'password'}
        className={cn(
          'w-full px-3 py-2 pr-10 rounded-lg border border-line bg-canvas text-ink',
          className,
        )}
      />
      <div className="absolute right-1.5 inset-y-0 flex items-center pointer-events-none">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault();
            setVisible((v) => !v);
          }}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className={cn(
            'pressable p-2 rounded text-muted hover:text-ink transition-opacity',
            Boolean(value)
              ? 'opacity-65 pointer-events-auto hover:opacity-100'
              : 'opacity-0 pointer-events-none group-focus-within:opacity-100 group-focus-within:pointer-events-auto focus:opacity-100 focus:pointer-events-auto',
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
}
