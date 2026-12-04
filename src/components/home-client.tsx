'use client';

import { useEffect, useState } from 'react';
import { api, type AuthSession, type Org, type User } from '@/lib/api';
import { LandingPage } from '@/components/landing/landing-page';
import { AppShell } from '@/components/shell/app-shell';

export function HomeClient() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [slowBoot, setSlowBoot] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setSlowBoot(true);
    }, 4000);

    api
      .me()
      .then((s) => {
        if (active) setSession(s);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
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

  if (!session) {
    return <LandingPage />;
  }

  function handleOrgUpdated(org: Org) {
    setSession((prev) => (prev ? { ...prev, org } : prev));
  }

  function handleUserUpdated(user: User) {
    setSession((prev) => (prev ? { ...prev, user } : prev));
  }

  return (
    <AppShell
      session={session}
      onOrgUpdated={handleOrgUpdated}
      onUserUpdated={handleUserUpdated}
    />
  );
}
