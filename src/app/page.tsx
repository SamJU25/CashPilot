'use client';

import { useEffect, useState } from 'react';
import { api, type AuthSession, type Org, type User } from '@/lib/api';
import { LandingPage } from '@/components/landing/landing-page';
import { AppShell } from '@/components/shell/app-shell';

export default function HomePage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .me()
      .then((s) => {
        if (active) setSession(s);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-canvas text-xs text-muted">
        Loading…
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
