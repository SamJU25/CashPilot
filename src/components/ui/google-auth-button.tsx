'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { detectBrowserTimezone } from '@/lib/format';

interface GoogleAuthButtonProps {
  currency?: string;
}

export function GoogleAuthButton({ currency = 'USD' }: GoogleAuthButtonProps) {
  const [status, setStatus] = useState<'loading' | 'enabled' | 'disabled' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    void api
      .authProviders()
      .then((res) => {
        if (!cancelled) setStatus(res.google ? 'enabled' : 'disabled');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleClick() {
    if (status === 'loading') return;
    if (status !== 'enabled') {
      toast.info(
        status === 'error'
          ? 'Google sign-in is temporarily unavailable. Please try again or use email.'
          : 'Google sign-in is not enabled right now. Please sign in with email.'
      );
      return;
    }
    const qs = new URLSearchParams({
      next: '/',
      currency,
      tz: detectBrowserTimezone(),
    });
    window.location.href = `/api/v1/auth/google/start?${qs.toString()}`;
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={status === 'loading'}
      className="pressable w-full py-2.5 px-3 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 disabled:opacity-60 inline-flex items-center justify-center gap-2.5"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.2 7.24 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.02 14.01A7.19 7.19 0 0 1 4.64 12c0-.7.13-1.37.38-2.01V6.85H1.01A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.01 5.15l4.01-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.79 0 3.4.62 4.66 1.82l3.49-3.49C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.8 1.01 6.85l4.01 3.14C6 6.94 8.75 4.75 12 4.75Z"
        />
      </svg>
      <span>Continue with Google</span>
    </button>
  );
}
