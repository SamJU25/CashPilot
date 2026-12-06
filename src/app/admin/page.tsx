'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, RotateCcw, Search, Shield } from 'lucide-react';
import { toast } from 'sonner';
import {
  ApiError,
  api,
  setAuthExpiredHandler,
  type AdminOrgSummary,
  type AdminOverview,
  type AdminUsageItem,
} from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { clearChatStorage } from '@/lib/chat-storage';
import { formatShortDate } from '@/lib/format';

export default function AdminConsolePage() {
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orgs, setOrgs] = useState<AdminOrgSummary[]>([]);
  const [usage, setUsage] = useState<AdminUsageItem[]>([]);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [busyOrgIds, setBusyOrgIds] = useState<Set<string>>(() => new Set());
  const [confirmAction, setConfirmAction] = useState<{ orgId: string; kind: 'suspend' | 'free' } | null>(null);
  const searchSeqRef = useRef(0);

  const loadAll = useCallback(async (search = '') => {
    const [ov, orgRows, usageRows] = await Promise.all([
      api.adminOverview(),
      api.adminListOrgs(search),
      api.adminListUsage(40),
    ]);
    setOverview(ov);
    setOrgs(orgRows);
    setUsage(usageRows);
  }, []);

  useEffect(() => {
    setAuthExpiredHandler(() => {
      clearChatStorage();
      router.replace('/login?expired=1');
    });
    return () => setAuthExpiredHandler(null);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const me = await api.me();
        if (cancelled) return;
        if (!me.user.is_superadmin || !me.user.email_verified) {
          setStatus('forbidden');
          return;
        }
        await loadAll();
        if (!cancelled) setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/login?expired=1');
        } else if (err instanceof ApiError && err.status === 403) {
          setStatus('forbidden');
        } else {
          setLoadError(err instanceof Error ? err.message : 'Could not load admin console');
          setStatus('error');
        }
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadAll, router]);

  const searchOrgs = useCallback(async (search: string) => {
    const seq = ++searchSeqRef.current;
    setSearching(true);
    try {
      const rows = await api.adminListOrgs(search);
      if (seq === searchSeqRef.current) {
        setOrgs(rows);
      }
    } catch (err) {
      if (seq === searchSeqRef.current) {
        toast.error(err instanceof Error ? err.message : 'Search failed');
      }
    } finally {
      if (seq === searchSeqRef.current) {
        setSearching(false);
      }
    }
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await searchOrgs(query.trim());
  }

  async function patchOrg(
    orgId: string,
    body: Parameters<typeof api.adminUpdateOrg>[1],
    successMsg: string,
  ) {
    if (busyOrgIds.has(orgId)) return;
    setBusyOrgIds((prev) => new Set(prev).add(orgId));
    try {
      const updated = await api.adminUpdateOrg(orgId, body);
      setOrgs((prev) => prev.map((o) => (o.id === orgId ? updated : o)));
      toast.success(successMsg);
      api
        .adminOverview()
        .then((ov) => setOverview(ov))
        .catch(() => {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyOrgIds((prev) => {
        const next = new Set(prev);
        next.delete(orgId);
        return next;
      });
    }
  }

  if (status === 'loading') {
    return (
      <div className="min-h-[100dvh] bg-canvas flex items-center justify-center text-xs text-muted">
        Loading admin console…
      </div>
    );
  }

  if (status === 'forbidden') {
    return (
      <main className="min-h-[100svh] bg-canvas flex items-center justify-center px-6">
        <div className="max-w-sm w-full rounded-xl bg-surface border border-line p-6 text-center space-y-4">
          <Shield className="w-6 h-6 mx-auto text-muted" strokeWidth={1.5} />
          <h1 className="font-serif text-xl text-ink">Superadmin access required</h1>
          <p className="text-xs text-muted">
            Your account does not have verified platform operator permissions.
          </p>
          <Link
            href="/"
            className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas text-xs font-medium"
          >
            Back to CashPilot
          </Link>
        </div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="min-h-[100svh] bg-canvas flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-xl bg-surface border border-line p-6 text-center space-y-3">
          <div className="text-sm font-medium text-ink">Could not load admin console</div>
          <p className="text-xs text-muted">{loadError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pressable min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas text-xs font-medium"
            >
              Retry
            </button>
            <Link
              href="/"
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-line bg-canvas text-ink text-xs font-medium"
            >
              Back to CashPilot
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-[100svh] bg-canvas text-ink">
      <header className="sticky top-0 z-30 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="w-full max-w-6xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="pressable inline-flex items-center gap-2 min-h-[44px] sm:min-h-0">
              <BrandMark />
              <span className="text-sm font-semibold tracking-tight text-ink">CashPilot</span>
            </Link>
            <span className="px-2 py-0.5 rounded-md bg-subtle text-[11px] font-medium text-ink">
              Admin
            </span>
          </div>
          <Link
            href="/"
            className="pressable inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-line bg-canvas text-xs text-ink font-medium"
          >
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            Workspace
          </Link>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-8 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6">
        {overview && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-surface border border-line p-4 space-y-1 min-w-0">
              <div className="text-xs text-muted">Workspaces</div>
              <div className="text-xl sm:text-2xl font-medium tabular text-ink truncate">{overview.total_orgs}</div>
              <div className="text-[11px] text-muted">
                {overview.pro_orgs} Pro · {overview.byok_orgs} BYOK · {overview.suspended_orgs} suspended
              </div>
            </div>
            <div className="rounded-xl bg-surface border border-line p-4 space-y-1 min-w-0">
              <div className="text-xs text-muted">Users</div>
              <div className="text-xl sm:text-2xl font-medium tabular text-ink truncate">{overview.total_users}</div>
              <div className="text-[11px] text-muted">Registered operators</div>
            </div>
            <div className="rounded-xl bg-surface border border-line p-4 space-y-1 min-w-0">
              <div className="text-xs text-muted">AI Requests (30d)</div>
              <div className="text-xl sm:text-2xl font-medium tabular text-ink truncate">{overview.requests_30d}</div>
              <div className="text-[11px] text-muted">
                {overview.managed_requests_30d} managed · {overview.byok_requests_30d} BYOK ·{' '}
                {overview.deterministic_requests_30d} quick
              </div>
            </div>
            <div className="rounded-xl bg-surface border border-line p-4 space-y-1 min-w-0">
              <div className="text-xs text-muted">Tokens Used (30d)</div>
              <div className="text-xl sm:text-2xl font-medium tabular text-ink truncate">
                {overview.tokens_30d.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted">Prompt + completion tokens</div>
            </div>
          </div>
        )}

        {/* Workspaces & Subscriptions */}
        <section className="rounded-xl bg-surface border border-line overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-ink">Workspaces &amp; plans</h2>
            <form
              onSubmit={(e) => void handleSearch(e)}
              className="flex items-center gap-2 text-xs w-full sm:w-auto"
            >
              <div className="relative flex-1 sm:flex-none">
                <Search
                  className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.5}
                />
                <input
                  type="search"
                  enterKeyHint="search"
                  autoCapitalize="none"
                  autoCorrect="off"
                  aria-label="Search workspaces by name or owner email"
                  value={query}
                  onChange={(e) => {
                    const next = e.target.value;
                    setQuery(next);
                    if (next === '') {
                      void searchOrgs('');
                    }
                  }}
                  placeholder="Search org or owner email"
                  className="cp-input pl-8 pr-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-canvas text-ink w-full sm:w-56"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="pressable min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-lg border border-line bg-canvas text-ink font-medium disabled:opacity-40 shrink-0"
              >
                {searching ? 'Searching…' : 'Search'}
              </button>
            </form>
          </div>

          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left border-collapse min-w-[760px] text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2.5 px-5 font-medium">Workspace</th>
                  <th className="py-2.5 px-4 font-medium">Owner</th>
                  <th className="py-2.5 px-4 font-medium">Plan</th>
                  <th className="py-2.5 px-4 font-medium text-right">Monthly tokens</th>
                  <th className="py-2.5 px-4 font-medium">BYOK</th>
                  <th className="py-2.5 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orgs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-5 text-center text-muted">
                      No matching workspaces found.
                    </td>
                  </tr>
                ) : orgs.map((o) => (
                  <tr key={o.id} className="hover:bg-canvas">
                    <td className="py-3 px-5 max-w-[220px]">
                      <div className="font-medium text-ink truncate" title={o.name}>{o.name}</div>
                      <div className="text-[11px] text-muted">
                        {o.base_currency} · Joined {formatShortDate(o.created_at, true)}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <div className="text-ink truncate" title={o.owner_email || undefined}>{o.owner_email || '—'}</div>
                      <div className="text-[11px] text-muted">
                        {o.email_verified ? 'Verified' : 'Unverified'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium uppercase ${
                          o.is_suspended
                            ? 'bg-critical/10 text-critical'
                            : o.plan_tier === 'pro'
                              ? 'bg-good/10 text-good'
                              : 'bg-subtle text-muted'
                        }`}
                      >
                        {o.is_suspended ? 'Suspended' : `${o.plan_tier} (${o.subscription_status})`}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right tabular text-ink">
                      <div>{o.tokens_used_period.toLocaleString()} / {o.monthly_token_limit.toLocaleString()}</div>
                      {(o.topup_token_balance ?? 0) > 0 && (
                        <div className="text-[11px] text-muted">
                          +{(o.topup_token_balance ?? 0).toLocaleString()} PAYG
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-muted">
                      {o.has_byok_key ? o.byok_provider || 'Active' : '—'}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-1.5">
                      {confirmAction?.orgId === o.id ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            className="pressable min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border border-line bg-canvas text-muted hover:text-ink"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyOrgIds.has(o.id)}
                            onClick={() => {
                              const kind = confirmAction.kind;
                              setConfirmAction(null);
                              if (kind === 'free') {
                                void patchOrg(
                                  o.id,
                                  { plan_tier: 'free', subscription_status: 'canceled' },
                                  `Moved ${o.name} to Free`,
                                );
                              } else {
                                void patchOrg(o.id, { is_suspended: true }, `Suspended ${o.name}`);
                              }
                            }}
                            className="pressable min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md bg-critical text-white font-medium disabled:opacity-40"
                          >
                            Confirm {confirmAction.kind === 'free' ? 'Free' : 'Suspend'}
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyOrgIds.has(o.id)}
                            onClick={() => {
                              if (o.plan_tier === 'pro') {
                                setConfirmAction({ orgId: o.id, kind: 'free' });
                              } else {
                                void patchOrg(
                                  o.id,
                                  { plan_tier: 'pro', subscription_status: 'active' },
                                  `Activated Pro for ${o.name}`,
                                );
                              }
                            }}
                            className="pressable min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border border-line bg-canvas text-ink font-medium disabled:opacity-40"
                          >
                            {o.plan_tier === 'pro' ? 'Set Free' : 'Grant Pro'}
                          </button>
                          <button
                            type="button"
                            title="Reset monthly tokens to 0"
                            disabled={busyOrgIds.has(o.id)}
                            onClick={() =>
                              void patchOrg(o.id, { reset_tokens: true }, `Reset token quota for ${o.name}`)
                            }
                            className="pressable inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border border-line bg-canvas text-muted hover:text-ink disabled:opacity-40"
                          >
                            <RotateCcw className="w-3 h-3" strokeWidth={1.6} />
                            Reset
                          </button>
                          <button
                            type="button"
                            disabled={busyOrgIds.has(o.id)}
                            onClick={() => {
                              if (o.is_suspended) {
                                void patchOrg(o.id, { is_suspended: false }, `Unsuspended ${o.name}`);
                              } else {
                                setConfirmAction({ orgId: o.id, kind: 'suspend' });
                              }
                            }}
                            className={`pressable min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border border-line bg-canvas font-medium disabled:opacity-40 ${
                              o.is_suspended ? 'text-good' : 'text-critical'
                            }`}
                          >
                            {o.is_suspended ? 'Restore' : 'Suspend'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent AI Usage Log */}
        <section className="rounded-xl bg-surface border border-line overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line">
            <h2 className="text-sm font-medium text-ink">Recent AI usage</h2>
          </div>
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left border-collapse min-w-[680px] text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2.5 px-5 font-medium">Workspace</th>
                  <th className="py-2.5 px-4 font-medium">Mode</th>
                  <th className="py-2.5 px-4 font-medium">Model</th>
                  <th className="py-2.5 px-4 font-medium">Tools</th>
                  <th className="py-2.5 px-4 font-medium text-right">Tokens</th>
                  <th className="py-2.5 px-5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {usage.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-muted">
                      No assistant requests logged yet.
                    </td>
                  </tr>
                ) : (
                  usage.map((u) => (
                    <tr key={u.id} className="hover:bg-canvas">
                      <td className="py-2.5 px-5 text-ink font-medium">{u.org_name}</td>
                      <td className="py-2.5 px-4 text-muted">{u.mode}</td>
                      <td className="py-2.5 px-4 text-muted max-w-[180px] truncate" title={u.model ?? ''}>
                        {u.model || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-muted max-w-[200px] truncate" title={u.tools_used}>
                        {u.tools_used || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular text-ink">
                        {u.total_tokens.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        <span
                          className={
                            u.status === 'ok'
                              ? 'text-good'
                              : u.status === 'quota_blocked'
                                ? 'text-warning'
                                : 'text-critical'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
