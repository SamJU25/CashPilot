'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, setAuthExpiredHandler, type AuthSession, type Org, type User } from '@/lib/api';
import { clearChatStorage } from '@/lib/chat-storage';

const LandingPage = dynamic(() =>
  import('@/components/landing/landing-page').then((m) => m.LandingPage),
);

const AppShell = dynamic(
  () => import('@/components/shell/app-shell').then((m) => m.AppShell),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[100dvh] flex items-center justify-center bg-canvas text-xs text-muted">
        Loading workspace…
      </div>
    ),
  },
);

export function HomeClient() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [slowBoot, setSlowBoot] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setBootError(null);
    setSlowBoot(false);
    setAuthExpiredHandler(() => clearChatStorage());
    const timer = window.setTimeout(() => {
      if (active) setSlowBoot(true);
    }, 4000);

    // Preload AppShell + chart chunks in parallel with session validation to eliminate serial waterfall.
    void import('@/components/shell/app-shell').catch(() => {});

    api
      .me()
      .then((s) => {
        if (active) {
          setSession(s);
          setBootError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearChatStorage();
          setSession(null);
          setBootError(null);
        } else {
          setBootError(
            err instanceof Error
              ? err.message
              : 'Server is waking up or temporarily unreachable. Please try again.',
          );
        }
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      setAuthExpiredHandler(null);
      window.clearTimeout(timer);
    };
  }, [attempt]);

  const handleOrgUpdated = useCallback((org: Org) => {
    setSession((prev) => (prev ? { ...prev, org } : prev));
  }, []);

  const handleUserUpdated = useCallback((user: User) => {
    setSession((prev) => (prev ? { ...prev, user } : prev));
  }, []);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-2 bg-canvas text-xs text-muted px-4 text-center">
        <span>{slowBoot ? 'Waking up server…' : 'Loading workspace…'}</span>
        {slowBoot && (
          <span className="text-[11px] text-muted/80">
            This can take a few seconds after idle time.
          </span>
        )}
      </div>
    );
  }

  if (bootError) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center bg-canvas px-4">
        <div className="max-w-sm w-full rounded-xl bg-surface border border-line p-6 text-center space-y-3">
          <div className="text-sm font-medium text-ink">Unable to connect to CashPilot</div>
          <p className="text-xs text-muted">{bootError}</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="pressable min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas text-xs font-medium"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (!session) {
    return <LandingPage />;
  }

  return (
    <AppShell
      session={session}
      onOrgUpdated={handleOrgUpdated}
      onUserUpdated={handleUserUpdated}
    />
  );
}
