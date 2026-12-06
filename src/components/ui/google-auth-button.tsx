'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError, api } from '@/lib/api';
import { detectBrowserTimezone } from '@/lib/format';
import { cn } from '@/lib/utils';

interface GoogleAuthButtonProps {
  currency?: string;
  mode?: 'signin' | 'signup';
}

function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /\b(Antigravity|Electron|wv)\b/i.test(navigator.userAgent);
}

export function GoogleAuthButton({ currency = 'USD', mode = 'signin' }: GoogleAuthButtonProps) {
  const [status, setStatus] = useState<'loading' | 'enabled' | 'disabled' | 'error'>('loading');
  const [redirecting, setRedirecting] = useState(false);
  const navTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    void api
      .authProviders()
      .then((res) => {
        if (!cancelled) setStatus(res.google ? 'enabled' : 'disabled');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    const clearPendingNav = () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
      setRedirecting(false);
    };
    window.addEventListener('pageshow', clearPendingNav);
    window.addEventListener('pagehide', clearPendingNav);

    return () => {
      mountedRef.current = false;
      cancelled = true;
      window.removeEventListener('pageshow', clearPendingNav);
      window.removeEventListener('pagehide', clearPendingNav);
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  async function checkProvidersWithWakeupRetry() {
    try {
      return await api.authProviders();
    } catch (firstErr) {
      const transient =
        firstErr instanceof ApiError &&
        (firstErr.status === 502 || firstErr.status === 503 || firstErr.status === 504);
      if (!transient) throw firstErr;
      await new Promise((r) => window.setTimeout(r, 1500));
      return await api.authProviders();
    }
  }

  async function handleClick() {
    if (redirecting) return;

    let current = status;
    if (current === 'loading' || current === 'error') {
      setRedirecting(true);
      try {
        const res = await checkProvidersWithWakeupRetry();
        if (!mountedRef.current) return;
        current = res.google ? 'enabled' : 'disabled';
        setStatus(current);
      } catch (err) {
        if (!mountedRef.current) return;
        setRedirecting(false);
        const transient =
          err instanceof ApiError && (err.status === 502 || err.status === 503 || err.status === 504);
        toast.error(
          transient
            ? 'Server is waking up — please click Continue with Google again in a few seconds.'
            : mode === 'signup'
              ? 'Google sign-up is unavailable right now. Please create an account with email.'
              : 'Google sign-in is unavailable right now. Please sign in with email.',
        );
        return;
      }
      setRedirecting(false);
    }

    if (current === 'disabled') {
      toast.info(
        mode === 'signup'
          ? 'Google sign-up is not enabled right now. Please create an account with email.'
          : 'Google sign-in is not enabled right now. Please sign in with email.',
      );
      return;
    }

    setRedirecting(true);
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }
    const embedded = isEmbeddedWebView();
    navTimerRef.current = window.setTimeout(() => {
      navTimerRef.current = null;
      setRedirecting(false);
      toast.info(
        embedded
          ? 'Google sign-in cannot open inside an embedded browser. Open this page in your regular browser or continue with email.'
          : 'Still connecting to Google. If the server is waking up, try again in a few seconds or continue with email.',
      );
    }, embedded ? 2500 : 12000);

    if (!mountedRef.current) return;
    const qs = new URLSearchParams({
      next: '/',
      currency,
      tz: detectBrowserTimezone(),
    });
    window.location.assign(`/api/v1/auth/google/start?${qs.toString()}`);
  }

  return (
    <button
      type="button"
      disabled={redirecting}
      aria-busy={redirecting}
      onClick={() => void handleClick()}
      className={cn(
        'pressable cp-input w-full min-h-[44px] py-2.5 px-3 rounded-lg border bg-canvas text-ink font-medium inline-flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:pointer-events-none',
        status === 'disabled' && 'opacity-70',
      )}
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
      <span>{redirecting ? 'Connecting to Google…' : 'Continue with Google'}</span>
    </button>
  );
}
