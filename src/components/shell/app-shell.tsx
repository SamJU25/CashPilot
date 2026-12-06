'use client';

import * as Popover from '@radix-ui/react-popover';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, CreditCard, LogOut, Percent, Settings, Shield, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  setAuthExpiredHandler,
  type AuthSession,
  type BankAccount,
  type CustomerInvoice,
  type ForecastResponse,
  type ImportBatch,
  type Org,
  type ScheduledBill,
  type User,
} from '@/lib/api';
import { clearChatStorage } from '@/lib/chat-storage';
import { cn } from '@/lib/utils';
import { BrandMark } from '@/components/ui/brand-mark';
import { getInitials, getOrgTodayIso } from '@/lib/format';
import { useTabIndicator } from '@/lib/use-tab-indicator';
import { CashFlowView } from '@/components/workspace/cash-flow-view';

const TransactionsView = dynamic(
  () => import('@/components/workspace/transactions-view').then((m) => m.TransactionsView),
  { loading: () => <div className="cp-skeleton h-64 rounded-xl bg-surface border border-line" /> },
);
const BillsArView = dynamic(
  () => import('@/components/workspace/bills-ar-view').then((m) => m.BillsArView),
  { loading: () => <div className="cp-skeleton h-64 rounded-xl bg-surface border border-line" /> },
);
const AccountsView = dynamic(
  () => import('@/components/workspace/accounts-view').then((m) => m.AccountsView),
  { loading: () => <div className="cp-skeleton h-64 rounded-xl bg-surface border border-line" /> },
);
const AssistantPanel = dynamic(
  () => import('./assistant-panel').then((m) => m.AssistantPanel),
  { ssr: false },
);
const StatementImportModal = dynamic(
  () => import('@/components/modals/statement-import-modal').then((m) => m.StatementImportModal),
  { ssr: false },
);
const OrgSettingsModal = dynamic(
  () => import('@/components/modals/org-settings-modal').then((m) => m.OrgSettingsModal),
  { ssr: false },
);
const LoanAprModal = dynamic(
  () => import('@/components/modals/loan-apr-modal').then((m) => m.LoanAprModal),
  { ssr: false },
);

export type WorkspaceTab = 'cash' | 'transactions' | 'bills' | 'accounts';

const TABS: { id: WorkspaceTab; label: string; mobileLabel?: string }[] = [
  { id: 'cash', label: 'Cash flow' },
  { id: 'transactions', label: 'Transactions' },
  { id: 'bills', label: 'Bills & invoices', mobileLabel: 'Bills' },
  { id: 'accounts', label: 'Accounts' },
];

interface AppShellProps {
  session: AuthSession;
  onOrgUpdated: (org: Org) => void;
  onUserUpdated: (user: User) => void;
}

function readTabFromUrl(): { tab: WorkspaceTab; sub: 'ap' | 'ar' } {
  if (typeof window === 'undefined') return { tab: 'cash', sub: 'ap' };
  const sp = new URLSearchParams(window.location.search);
  const rawTab = sp.get('tab');
  const rawSub = sp.get('sub');
  const tab: WorkspaceTab =
    rawTab === 'transactions' || rawTab === 'bills' || rawTab === 'accounts' ? rawTab : 'cash';
  const sub: 'ap' | 'ar' = rawSub === 'ar' ? 'ar' : 'ap';
  return { tab, sub };
}

export function AppShell({ session, onOrgUpdated, onUserUpdated }: AppShellProps) {
  const [tab, setTab] = useState<WorkspaceTab>(() => readTabFromUrl().tab);
  const [billsSub, setBillsSub] = useState<'ap' | 'ar'>(() => readTabFromUrl().sub);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState<'general' | 'plan'>('general');
  const [aprOpen, setAprOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importAccountId, setImportAccountId] = useState<string | undefined>(undefined);
  const [importInitialFile, setImportInitialFile] = useState<File | null>(null);
  const [draggingOnboarding, setDraggingOnboarding] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);

  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [imports, setImports] = useState<ImportBatch[]>([]);
  const [bills, setBills] = useState<ScheduledBill[]>([]);
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [confirmClearSample, setConfirmClearSample] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [forecastVersion, setForecastVersion] = useState(0);
  const [importMounted, setImportMounted] = useState(false);
  const [settingsMounted, setSettingsMounted] = useState(false);
  const [aprMounted, setAprMounted] = useState(false);

  useEffect(() => {
    if (importOpen) setImportMounted(true);
  }, [importOpen]);
  useEffect(() => {
    if (settingsOpen) setSettingsMounted(true);
  }, [settingsOpen]);
  useEffect(() => {
    if (aprOpen) setAprMounted(true);
  }, [aprOpen]);

  const { org, user } = session;
  const canManageOrg = user.role === 'owner' || user.role === 'admin';
  const onOrgUpdatedRef = useRef(onOrgUpdated);
  onOrgUpdatedRef.current = onOrgUpdated;
  const topupBalanceRef = useRef(org.topup_token_balance ?? 0);
  topupBalanceRef.current = org.topup_token_balance ?? 0;
  const refreshSeqRef = useRef(0);
  const nextRefreshKeyRef = useRef(0);
  const forecastCacheRef = useRef<{
    key: string;
    map: Partial<Record<28 | 91 | 182, ForecastResponse>>;
  }>({ key: '', map: {} });

  const refreshAll = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const [accs, imps, bls, invs, fc91] = await Promise.all([
        api.listAccounts(org.id),
        api.listImports(org.id),
        api.listBills(org.id),
        api.listInvoices(org.id),
        api.getForecast(org.id, 91).catch(() => null),
      ]);
      if (seq !== refreshSeqRef.current) return;
      const nextKey = ++nextRefreshKeyRef.current;
      forecastCacheRef.current = {
        key: `${org.id}:${nextKey}`,
        map: fc91 ? { 91: fc91 } : {},
      };
      setAccounts(accs);
      setImports(imps);
      setBills(bls);
      setInvoices(invs);
      setLoadError(null);
      setRefreshKey(nextKey);
    } catch (err) {
      if (seq !== refreshSeqRef.current) return;
      const msg = err instanceof Error ? err.message : 'Could not load workspace data';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoadingData(false);
      }
    }
  }, [org.id]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    setAuthExpiredHandler(() => {
      clearChatStorage();
      window.location.href = '/login?expired=1';
    });
    return () => setAuthExpiredHandler(null);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const billingResult = url.searchParams.get('billing');
    if (!billingResult) return;

    url.searchParams.delete('billing');
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (billingResult === 'canceled') {
      toast.info('Checkout canceled');
      return;
    }
    if (billingResult !== 'success' && billingResult !== 'topup_success') {
      return;
    }

    let cancelled = false;
    const isTopup = billingResult === 'topup_success';
    let initialTopup = topupBalanceRef.current;
    if (isTopup) {
      try {
        const storedPreTopup = sessionStorage.getItem('cp_pre_topup_bal');
        sessionStorage.removeItem('cp_pre_topup_bal');
        if (storedPreTopup !== null && Number.isFinite(Number(storedPreTopup))) {
          initialTopup = Number(storedPreTopup);
        }
      } catch {
        // Ignore storage errors
      }
    }
    const confirmedMsg = isTopup
      ? 'Extra AI tokens added to your workspace'
      : 'Pro subscription activated';
    const toastId = 'billing-confirm';
    toast.loading('Confirming payment…', { id: toastId });

    let attempts = 0;
    const maxAttempts = 8;
    let timer: number | undefined;

    const poll = async () => {
      if (cancelled) return;
      attempts += 1;
      try {
        const fresh = await api.me();
        if (cancelled) return;
        onOrgUpdatedRef.current(fresh.org);
        const confirmed = isTopup
          ? (fresh.org.topup_token_balance ?? 0) > initialTopup
          : fresh.org.plan_tier === 'pro';
        if (confirmed) {
          toast.success(confirmedMsg, { id: toastId });
          return;
        }
      } catch {
        // Ignore transient sync error while polling
      }
      if (attempts < maxAttempts && !cancelled) {
        timer = window.setTimeout(() => void poll(), 2000);
      } else if (!cancelled) {
        toast.info('Payment received — your workspace will update shortly.', { id: toastId });
      }
    };

    void poll();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Ignore if already expired
    }
    clearChatStorage();
    toast.success('Signed out');
    window.location.href = '/';
  }

  const navigateToTab = useCallback(
    (nextTab: WorkspaceTab, sub?: 'ap' | 'ar', pushHistory = true) => {
      const nextSub = sub ?? billsSub;
      if (sub) setBillsSub(sub);
      setTab(nextTab);
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      if (nextTab === 'cash') url.searchParams.delete('tab');
      else url.searchParams.set('tab', nextTab);
      if (nextTab === 'bills' && nextSub === 'ar') url.searchParams.set('sub', 'ar');
      else url.searchParams.delete('sub');
      const nextHref = `${url.pathname}${url.search}${url.hash}`;
      const currHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextHref !== currHref) {
        if (pushHistory) window.history.pushState({}, '', nextHref);
        else window.history.replaceState({}, '', nextHref);
      }
    },
    [billsSub],
  );

  useEffect(() => {
    function onPopState() {
      const next = readTabFromUrl();
      setTab(next.tab);
      setBillsSub(next.sub);
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  async function syncOrgFromSession() {
    try {
      const fresh = await api.me();
      onOrgUpdated(fresh.org);
    } catch {
      // Ignore if session refresh failed (handled elsewhere)
    }
  }

  async function handleLoadSample() {
    setLoadingSample(true);
    try {
      const res = await api.loadSampleData(org.id);
      if (res.seeded) {
        toast.success('Sample business loaded');
      } else {
        toast.info(res.message || 'Workspace already has data');
      }
      await Promise.all([refreshAll(), syncOrgFromSession()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load sample business');
    } finally {
      setLoadingSample(false);
    }
  }

  async function handleClearSample() {
    setLoadingSample(true);
    try {
      await api.clearSampleData(org.id);
      toast.success('Sample data cleared');
      setConfirmClearSample(false);
      navigateToTab('cash', undefined, false);
      await Promise.all([refreshAll(), syncOrgFromSession()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not clear sample data');
    } finally {
      setLoadingSample(false);
    }
  }

  const reviewCount = imports.filter((b) => b.status === 'needs_review' || b.gap_delta !== null).length;
  const desktopNavIndicator = useTabIndicator<HTMLElement>({
    activeKey: tab,
    radius: 8,
    layoutKey: reviewCount,
  });
  const mobileNavIndicator = useTabIndicator<HTMLDivElement>({
    activeKey: tab,
    radius: 8,
    layoutKey: reviewCount,
  });
  const hasSampleData = imports.some((b) => b.filename === 'sample_business_statement.csv');
  const planLabel = org.has_byok_key
    ? 'Own key'
    : org.plan_tier === 'pro'
      ? 'Pro'
      : (org.topup_token_balance ?? 0) > 0
        ? 'PAYG'
        : 'Free';

  return (
    <div className="cp-app-shell min-h-[100dvh] flex flex-col bg-canvas text-ink">
      {/* Single Familiar Top Navigation Bar: Logo Left · Nav Center · Plan + Org Menu Right */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto h-14 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => navigateToTab('cash')}
            className="pressable flex items-center gap-2 sm:gap-2.5 min-h-[44px] sm:min-h-0 py-2 -my-1 shrink-0"
          >
            <BrandMark />
            <span className="text-sm font-semibold text-ink">CashPilot</span>
          </button>

          {/* Center: Desktop Navigation */}
          <nav
            ref={desktopNavIndicator.containerRef}
            role="tablist"
            aria-label="Workspace views"
            className="hidden md:flex items-center gap-1 relative"
          >
            {desktopNavIndicator.clipPath && (
              <div
                aria-hidden="true"
                data-ready={desktopNavIndicator.ready ? 'true' : 'false'}
                className="pointer-events-none absolute inset-0 bg-subtle cp-tab-indicator"
                style={{ clipPath: desktopNavIndicator.clipPath }}
              />
            )}
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  ref={desktopNavIndicator.registerTab(t.id)}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigateToTab(t.id)}
                  className={cn(
                    'pressable relative z-10 px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors duration-150',
                    active
                      ? desktopNavIndicator.clipPath
                        ? 'text-ink'
                        : 'bg-subtle text-ink'
                      : 'text-muted hover:text-ink hover:bg-subtle/60',
                  )}
                >
                  {t.label}
                  {t.id === 'accounts' && reviewCount > 0 && (
                    <span className="px-1.5 rounded-full bg-warning/15 text-warning text-[11px] tabular">
                      {reviewCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Company Account Menu */}
          <div className="flex items-center shrink-0">
            <Popover.Root open={orgMenuOpen} onOpenChange={setOrgMenuOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className="pressable inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 sm:px-3 py-2 rounded-lg border border-line bg-canvas text-xs font-medium text-ink hover:border-ink/25 max-w-[128px] sm:max-w-[168px]"
                >
                  <span className="truncate">{org.name}</span>
                  <ChevronDown
                    className={cn(
                      'w-3.5 h-3.5 shrink-0 text-muted transition-transform duration-150 [transition-timing-function:var(--ease-out)]',
                      orgMenuOpen && 'rotate-180',
                    )}
                    strokeWidth={1.5}
                  />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={8}
                  collisionPadding={12}
                  className="cp-popover origin-[var(--radix-popover-content-transform-origin)] z-50 w-60 max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto scroll-contain rounded-xl bg-surface border border-line p-1.5 shadow-md text-xs space-y-0.5"
                >
                  <div className="px-2.5 py-2 border-b border-line mb-1 flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-ink text-canvas flex items-center justify-center text-[11px] font-semibold shrink-0">
                      {getInitials(user.full_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-ink truncate">{user.full_name}</div>
                      <div className="text-[11px] text-muted truncate">{user.email}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOrgMenuOpen(false);
                      setSettingsFocus('general');
                      setSettingsOpen(true);
                    }}
                    className="pressable w-full flex items-center gap-2 min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-md text-left hover:bg-subtle text-ink"
                  >
                    <Settings className="w-3.5 h-3.5 text-muted" strokeWidth={1.5} />
                    Settings &amp; Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrgMenuOpen(false);
                      setSettingsFocus('plan');
                      setSettingsOpen(true);
                    }}
                    className="pressable w-full flex items-center justify-between gap-2 min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-md text-left hover:bg-subtle text-ink"
                  >
                    <span className="inline-flex items-center gap-2">
                      <CreditCard className="w-3.5 h-3.5 text-muted" strokeWidth={1.5} />
                      Plan &amp; Billing
                    </span>
                    <span className="text-[11px] text-muted">
                      {planLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrgMenuOpen(false);
                      setAprOpen(true);
                    }}
                    className="pressable w-full flex items-center gap-2 min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-md text-left hover:bg-subtle text-ink"
                  >
                    <Percent className="w-3.5 h-3.5 text-muted" strokeWidth={1.5} />
                    Loan rate check
                  </button>
                  {user.is_superadmin && (
                    <Link
                      href="/admin"
                      onClick={() => setOrgMenuOpen(false)}
                      className="pressable w-full flex items-center gap-2 min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-md text-left hover:bg-subtle text-ink"
                    >
                      <Shield className="w-3.5 h-3.5 text-muted" strokeWidth={1.5} />
                      Admin console
                    </Link>
                  )}
                  <div className="my-1 border-t border-line" />
                  <button
                    type="button"
                    onClick={() => {
                      setOrgMenuOpen(false);
                      void handleLogout();
                    }}
                    className="pressable w-full flex items-center gap-2 min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-md text-left text-critical font-medium hover:bg-critical/10"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
                    Sign out
                  </button>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>

        {/* Mobile-only clean horizontal nav (fits 375px with zero clipping) */}
        <nav
          role="tablist"
          aria-label="Mobile workspace views"
          className="flex md:hidden items-center pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-0.5 pb-1.5 overflow-x-auto overflow-y-hidden no-scrollbar"
        >
          <div
            ref={mobileNavIndicator.containerRef}
            className="relative flex items-center justify-between sm:justify-start gap-1 w-full min-w-max"
          >
            {mobileNavIndicator.clipPath && (
              <div
                aria-hidden="true"
                data-ready={mobileNavIndicator.ready ? 'true' : 'false'}
                className="pointer-events-none absolute inset-0 bg-subtle cp-tab-indicator"
                style={{ clipPath: mobileNavIndicator.clipPath }}
              />
            )}
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  ref={mobileNavIndicator.registerTab(t.id)}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigateToTab(t.id)}
                  className={cn(
                    'pressable relative z-10 min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 sm:gap-1.5 transition-colors duration-150',
                    active
                      ? mobileNavIndicator.clipPath
                        ? 'text-ink'
                        : 'bg-subtle text-ink'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {t.mobileLabel ? (
                    <>
                      <span className="sm:hidden">{t.mobileLabel}</span>
                      <span className="hidden sm:inline">{t.label}</span>
                    </>
                  ) : (
                    t.label
                  )}
                  {t.id === 'accounts' && reviewCount > 0 && (
                    <span className="px-1.5 rounded-full bg-warning/15 text-warning text-[11px] tabular">
                      {reviewCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex min-h-0">
        <main className="flex-1 min-w-0">
          <div className="w-full max-w-5xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 py-5 sm:py-6 pb-[max(8rem,calc(6.5rem+env(safe-area-inset-bottom)))] space-y-6">
            {hasSampleData && (
              <div className="px-4 py-2.5 rounded-xl bg-subtle/60 border border-ink/15 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-ink-2">
                  Viewing <span className="font-medium text-ink">sample business data</span>. Clear it anytime to start with your own statements.
                </span>
                {canManageOrg && (
                  confirmClearSample ? (
                    <div className="inline-flex items-center gap-2 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        disabled={loadingSample}
                        onClick={() => setConfirmClearSample(false)}
                        className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-line bg-canvas text-ink hover:border-ink/30 font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={loadingSample}
                        onClick={() => void handleClearSample()}
                        className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                      >
                        {loadingSample ? 'Clearing…' : 'Confirm clear'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setImportInitialFile(null);
                          setImportOpen(true);
                        }}
                        className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30"
                      >
                        Import statement
                      </button>
                      <button
                        type="button"
                        disabled={loadingSample}
                        onClick={() => setConfirmClearSample(true)}
                        className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30 disabled:opacity-40"
                      >
                        Clear sample data
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Day-1 Guided Setup when 0 accounts exist */}
            {loadingData && accounts.length === 0 ? (
              <div className="space-y-6">
                <div className="cp-skeleton h-12 rounded-xl bg-surface border border-line" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="cp-skeleton h-[116px] rounded-xl bg-surface border border-line" />
                  <div className="cp-skeleton h-[116px] rounded-xl bg-surface border border-line" />
                  <div className="cp-skeleton h-[116px] rounded-xl bg-surface border border-line" />
                </div>
              </div>
            ) : loadError && accounts.length === 0 ? (
              <div className="max-w-md mx-auto my-10 p-6 rounded-xl bg-surface border border-line text-center space-y-3">
                <div className="text-sm font-medium text-ink">Could not load your workspace</div>
                <p className="text-xs text-muted">{loadError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoadError(null);
                    setLoadingData(true);
                    void refreshAll();
                  }}
                  className="pressable min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas text-xs font-medium"
                >
                  Retry
                </button>
              </div>
            ) : !loadingData && accounts.length === 0 && tab === 'cash' ? (
              <section key="onboarding" className="max-w-xl mx-auto py-8 space-y-6 cp-step-in">
                <div className="space-y-2">
                  <h1 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-ink">
                    Set up {org.name} in two minutes
                  </h1>
                  <p className="text-sm text-ink-2 leading-relaxed">
                    Import a read-only CSV or PDF bank statement to build your 13-week cash forecast
                    in <span className="font-medium text-ink">{org.base_currency}</span>. Your bank
                    password is never asked for.
                  </p>
                </div>

                <div className="rounded-xl bg-surface border border-line divide-y divide-line">
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">1. Upload your first statement</span>
                      <span className="text-muted">CSV or PDF</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setImportInitialFile(null);
                        setImportOpen(true);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDraggingOnboarding(true);
                      }}
                      onDragLeave={(e) => {
                        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                        setDraggingOnboarding(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDraggingOnboarding(false);
                        const dropped = e.dataTransfer.files?.[0] ?? null;
                        if (!dropped) return;
                        const lowerName = dropped.name.toLowerCase();
                        if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.txt') && !lowerName.endsWith('.pdf')) {
                          toast.error('Please drop a CSV, TXT, or PDF statement');
                          return;
                        }
                        setImportInitialFile(dropped);
                        setImportOpen(true);
                      }}
                      className={cn(
                        'pressable w-full py-8 px-4 rounded-lg border border-dashed text-center space-y-1.5 transition-colors',
                        draggingOnboarding
                          ? 'border-ink bg-subtle/60'
                          : 'border-line bg-canvas hover:border-ink/30',
                      )}
                    >
                      <Upload className="w-4 h-4 mx-auto text-muted" strokeWidth={1.5} />
                      <div className="text-sm font-medium text-ink">
                        {draggingOnboarding ? 'Drop statement to import' : 'Drop a bank statement here, or browse'}
                      </div>
                      <div className="text-xs text-muted">
                        Check rows and balances before saving
                      </div>
                    </button>
                  </div>

                  <div className="p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-medium text-ink flex items-center gap-2">
                        <span>2. Add upcoming payroll or bills</span>
                        {bills.length + invoices.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-good/10 text-good text-[11px] font-medium">
                            {bills.length + invoices.length} saved
                          </span>
                        )}
                      </div>
                      <div className="text-muted mt-0.5">
                        Include future rent, tax, or supplier payments in your 13-week forecast
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateToTab('bills')}
                      className="pressable w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30"
                    >
                      Add bills
                    </button>
                  </div>

                  {canManageOrg && (
                    <div className="p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 text-xs bg-subtle/40">
                      <div>
                        <div className="font-medium text-ink">
                          Want to explore first?
                        </div>
                        <div className="text-muted mt-0.5">
                          Load realistic sample accounts, bills, and overdue invoices in {org.base_currency}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loadingSample}
                        onClick={() => void handleLoadSample()}
                        className="pressable w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
                      >
                        {loadingSample ? 'Loading…' : 'Load sample business'}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            ) : tab === 'cash' ? (
              <div key="cash" className="cp-step-in">
                <CashFlowView
                  orgId={org.id}
                  currency={org.base_currency}
                  accounts={accounts}
                  refreshKey={refreshKey + forecastVersion}
                  canManageOrg={canManageOrg}
                  sharedBaselineCacheRef={forecastCacheRef}
                  onOrgUpdated={(nextOrg) => {
                    onOrgUpdated(nextOrg);
                    setForecastVersion((v) => v + 1);
                  }}
                  onNavigateTab={(t) => navigateToTab(t)}
                  onNavigateBills={(sub) => navigateToTab('bills', sub)}
                />
              </div>
            ) : tab === 'transactions' ? (
              <div key="transactions" className="cp-step-in">
                <TransactionsView
                  orgId={org.id}
                  currency={org.base_currency}
                  accounts={accounts}
                  refreshKey={refreshKey}
                  canManageOrg={canManageOrg}
                  onOpenImport={() => {
                    setImportInitialFile(null);
                    setImportOpen(true);
                  }}
                />
              </div>
            ) : tab === 'bills' ? (
              <div key="bills" className="cp-step-in">
                <BillsArView
                  orgId={org.id}
                  currency={org.base_currency}
                  timezone={org.timezone}
                  bills={bills}
                  invoices={invoices}
                  initialSub={billsSub}
                  canManageOrg={canManageOrg}
                  onSubChange={(sub) => navigateToTab('bills', sub, false)}
                  onRefresh={() => refreshAll()}
                />
              </div>
            ) : (
              <div key="accounts" className="cp-step-in">
                <AccountsView
                  orgId={org.id}
                  currency={org.base_currency}
                  accounts={accounts}
                  imports={imports}
                  canManageOrg={canManageOrg}
                  hasSampleBanner={hasSampleData}
                  onOpenImport={(accId) => {
                    setImportInitialFile(null);
                    setImportAccountId(accId);
                    setImportOpen(true);
                  }}
                  onRefresh={() => refreshAll()}
                />
              </div>
            )}
          </div>
        </main>

        <AssistantPanel
          open={assistantOpen}
          onOpenChange={setAssistantOpen}
          userId={user.id}
          orgId={org.id}
          orgName={org.name}
          planLabel={planLabel}
          currency={org.base_currency}
          canManageOrg={canManageOrg}
          starterPrompts={(() => {
            const fc91 = forecastCacheRef.current.map[91];
            const prompts: string[] = [];
            if (fc91 && Number(fc91.baseline.lowest_balance) < Number(org.safety_buffer || 0)) {
              prompts.push('Why does my cash dip and how do I improve it?');
            } else {
              prompts.push('What is my burn rate and runway?');
            }
            const todayIso = getOrgTodayIso(org.timezone);
            const overdueInvs = invoices.filter((i) => i.status !== 'paid' && i.due_on < todayIso).length;
            if (overdueInvs > 0) {
              prompts.push(`Which ${overdueInvs === 1 ? 'invoice is' : `${overdueInvs} invoices are`} overdue?`);
            } else {
              prompts.push('Compare this month vs last month spending');
            }
            const suggestedBills = bills.filter((b) => b.status === 'suggested').length;
            if (suggestedBills > 0) {
              prompts.push('What recurring payments were detected?');
            } else {
              prompts.push('What are my top expenses by category?');
            }
            return prompts;
          })()}
          onNavigateTab={(t) => navigateToTab(t)}
          onOpenApr={() => setAprOpen(true)}
          onOpenPlan={() => {
            setSettingsFocus('plan');
            setSettingsOpen(true);
          }}
          onDataMutated={() => void refreshAll()}
        />
      </div>

      {importMounted && (
        <StatementImportModal
          open={importOpen}
          onOpenChange={(nextOpen) => {
            setImportOpen(nextOpen);
            if (!nextOpen) {
              setImportAccountId(undefined);
              setImportInitialFile(null);
            }
          }}
          orgId={org.id}
          currency={org.base_currency}
          accounts={accounts}
          defaultAccountId={importAccountId}
          initialFile={importInitialFile}
          onImported={() => void refreshAll()}
        />
      )}

      {settingsMounted && (() => {
        const cachedFc = forecastCacheRef.current.key.startsWith(`${org.id}:`)
          ? forecastCacheRef.current.map[28] ?? forecastCacheRef.current.map[91]
          : undefined;
        const cachedOutflow = cachedFc
          ? cachedFc.baseline.weeks.slice(0, 4).reduce((sum, w) => sum + (Number(w.outflows) || 0), 0)
          : null;
        return (
          <OrgSettingsModal
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            focusSection={settingsFocus}
            user={user}
            org={org}
            cachedMonthlyOutflow={cachedOutflow}
            onUserUpdated={onUserUpdated}
            onUpdated={(nextOrg) => {
              onOrgUpdated(nextOrg);
              setForecastVersion((v) => v + 1);
            }}
          />
        );
      })()}

      {aprMounted && (
        <LoanAprModal
          open={aprOpen}
          onOpenChange={setAprOpen}
          currency={org.base_currency}
          maxApr={Number(org.max_apr) || 36}
        />
      )}
    </div>
  );
}
