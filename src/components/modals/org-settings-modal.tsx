'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  type BillingStatusResponse,
  type ByokModelOption,
  type ByokProvider,
  type Org,
  type User,
} from '@/lib/api';
import { detectBrowserTimezone, SUPPORTED_TIMEZONES } from '@/lib/format';
import { useTabIndicator } from '@/lib/use-tab-indicator';
import { AccountTab } from '@/components/modals/settings/account-tab';
import { PlanTab } from '@/components/modals/settings/plan-tab';
import { WorkspaceTab } from '@/components/modals/settings/workspace-tab';

const SETTINGS_TABS = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'account', label: 'Account & Security' },
  { id: 'plan', label: 'Plan & AI' },
] as const;

interface OrgSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusSection?: 'general' | 'plan';
  user: User;
  org: Org;
  cachedMonthlyOutflow?: number | null;
  onUserUpdated: (user: User) => void;
  onUpdated: (org: Org) => void;
}

export function OrgSettingsModal({
  open,
  onOpenChange,
  focusSection = 'general',
  user,
  org,
  cachedMonthlyOutflow = null,
  onUserUpdated,
  onUpdated,
}: OrgSettingsModalProps) {
  const wasOpenRef = useRef(false);
  const modelsReqSeqRef = useRef(0);
  const [settingsTab, setSettingsTab] = useState<'workspace' | 'account' | 'plan'>('workspace');
  const [resendingVerify, setResendingVerify] = useState(false);
  const [fullName, setFullName] = useState(user.full_name);
  const [name, setName] = useState(org.name);
  const [currency, setCurrency] = useState(org.base_currency);
  const [timezone, setTimezone] = useState(org.timezone || 'UTC');
  const [safetyBuffer, setSafetyBuffer] = useState(org.safety_buffer);
  const [suggestedBuffer, setSuggestedBuffer] = useState<number | null>(null);
  const [maxApr, setMaxApr] = useState(org.max_apr);
  const [saving, setSaving] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [topupBusy, setTopupBusy] = useState(false);
  const [showByok, setShowByok] = useState(false);
  const [byokProvider, setByokProvider] = useState<ByokProvider | ''>('');
  const [byokModel, setByokModel] = useState('');
  const [byokKeyInput, setByokKeyInput] = useState('');
  const [byokSaving, setByokSaving] = useState(false);
  const [byokTesting, setByokTesting] = useState(false);
  const [byokTestResult, setByokTestResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const [fetchedModels, setFetchedModels] = useState<ByokModelOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  const canManageOrg = user.role === 'owner' || user.role === 'admin';
  const fetchedTabsRef = useRef<{ orgId: string; plan: boolean; workspace: boolean }>({
    orgId: '',
    plan: false,
    workspace: false,
  });
  const tabIndicator = useTabIndicator<HTMLDivElement>({
    activeKey: settingsTab,
    enabled: open,
  });

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) {
      modelsReqSeqRef.current += 1;
      setLoadingModels(false);
      return;
    }
    if (!justOpened) return;

    setFullName(user.full_name);
    setName(org.name);
    setCurrency(org.base_currency);
    setTimezone(org.timezone || 'UTC');
    setSafetyBuffer(org.safety_buffer);
    setMaxApr(org.max_apr);
    setShowPassword(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSuggestedBuffer(null);
    setByokProvider((org.byok_provider as ByokProvider) || '');
    setByokModel(org.byok_model || '');
    setByokKeyInput('');
    setByokTesting(false);
    setByokTestResult(null);
    setFetchedModels([]);
    setLoadingModels(false);
    setBillingError(false);
    fetchedTabsRef.current = { orgId: org.id, plan: false, workspace: false };
    setSettingsTab(focusSection === 'plan' ? 'plan' : 'workspace');
    setShowByok(focusSection === 'plan');
  }, [open, user, org, focusSection]);

  function syncOrgFromBilling(b: BillingStatusResponse) {
    if (
      org.plan_tier !== b.plan_tier ||
      org.subscription_status !== b.subscription_status ||
      org.billing_provider !== b.billing_provider ||
      org.monthly_token_limit !== b.monthly_token_limit ||
      org.tokens_used_period !== b.tokens_used_period ||
      (org.topup_token_balance ?? 0) !== b.topup_token_balance ||
      org.daily_request_limit !== b.daily_request_limit
    ) {
      onUpdated({
        ...org,
        plan_tier: b.plan_tier,
        subscription_status: b.subscription_status,
        billing_provider: b.billing_provider,
        monthly_token_limit: b.monthly_token_limit,
        tokens_used_period: b.tokens_used_period,
        topup_token_balance: b.topup_token_balance,
        daily_request_limit: b.daily_request_limit,
      });
    }
  }
  const syncOrgFromBillingRef = useRef(syncOrgFromBilling);
  syncOrgFromBillingRef.current = syncOrgFromBilling;

  useEffect(() => {
    if (!open || settingsTab !== 'plan') return;
    if (fetchedTabsRef.current.orgId === org.id && fetchedTabsRef.current.plan) return;
    let cancelled = false;
    setBillingLoading(true);
    setBillingError(false);

    void api
      .getBillingStatus(org.id)
      .then((b) => {
        if (!cancelled) {
          fetchedTabsRef.current.orgId = org.id;
          fetchedTabsRef.current.plan = true;
          setBilling(b);
          syncOrgFromBillingRef.current(b);
          setBillingError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBillingError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setBillingLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, org.id, settingsTab]);

  useEffect(() => {
    if (!open || settingsTab !== 'workspace' || !canManageOrg) return;
    if (fetchedTabsRef.current.orgId === org.id && fetchedTabsRef.current.workspace) return;
    if (cachedMonthlyOutflow !== null && Number.isFinite(cachedMonthlyOutflow)) {
      fetchedTabsRef.current.orgId = org.id;
      fetchedTabsRef.current.workspace = true;
      if (cachedMonthlyOutflow <= 0) {
        setSuggestedBuffer(0);
      } else {
        setSuggestedBuffer(
          cachedMonthlyOutflow >= 1000
            ? Math.round(cachedMonthlyOutflow / 100) * 100
            : Math.round(cachedMonthlyOutflow),
        );
      }
      return;
    }
    let cancelled = false;

    void api
      .getForecast(org.id, 30)
      .then((fc) => {
        if (cancelled) return;
        fetchedTabsRef.current.orgId = org.id;
        fetchedTabsRef.current.workspace = true;
        const monthlyOut = fc.baseline.weeks.reduce(
          (sum, w) => sum + (Number(w.outflows) || 0),
          0,
        );
        if (monthlyOut <= 0) {
          setSuggestedBuffer(0);
          return;
        }
        const rounded =
          monthlyOut >= 1000 ? Math.round(monthlyOut / 100) * 100 : Math.round(monthlyOut);
        setSuggestedBuffer(rounded);
      })
      .catch(() => {
        if (!cancelled) setSuggestedBuffer(0);
      });

    return () => {
      cancelled = true;
    };
  }, [open, org.id, settingsTab, canManageOrg, cachedMonthlyOutflow]);

  async function refreshBillingStatus(): Promise<BillingStatusResponse | null> {
    setBillingLoading(true);
    setBillingError(false);
    try {
      const b = await api.getBillingStatus(org.id);
      setBilling(b);
      syncOrgFromBilling(b);
      return b;
    } catch {
      setBillingError(true);
      toast.error('Could not load billing status. Try again.');
      return null;
    } finally {
      setBillingLoading(false);
    }
  }

  async function saveByokConfig(showSuccessToast = true): Promise<boolean> {
    if (!canManageOrg) {
      toast.error('Only workspace owners or admins can update AI key settings');
      return false;
    }
    if (!byokProvider) {
      toast.error('Select a provider first');
      return false;
    }
    const trimmedKey = byokKeyInput.trim();
    const changingProvider = Boolean(
      org.has_byok_key && org.byok_provider && byokProvider !== org.byok_provider,
    );
    if ((!org.has_byok_key || changingProvider) && !trimmedKey) {
      toast.error(
        changingProvider
          ? 'Enter a new API key for this provider'
          : 'Enter an API key first',
      );
      return false;
    }
    if (trimmedKey) {
      if (/[\s\u0000-\u001f\u007f]/.test(trimmedKey)) {
        toast.error('API key must not contain spaces or line breaks');
        return false;
      }
      if (trimmedKey.length < 12) {
        toast.error('API key looks too short');
        return false;
      }
    }

    setByokSaving(true);
    try {
      const updated = await api.updateByok(org.id, {
        provider: byokProvider,
        model: byokModel.trim(),
        ...(trimmedKey ? { api_key: trimmedKey } : {}),
      });
      onUpdated(updated);
      setByokKeyInput('');
      setByokTestResult(null);
      if (showSuccessToast) {
        toast.success('Custom AI key saved');
      }
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save key');
      return false;
    } finally {
      setByokSaving(false);
    }
  }

  async function testByokConnection() {
    if (!canManageOrg || !byokProvider) {
      toast.error('Select a provider first');
      return;
    }
    const trimmedKey = byokKeyInput.trim();
    const changingProvider = Boolean(
      org.has_byok_key && org.byok_provider && byokProvider !== org.byok_provider,
    );
    if ((!org.has_byok_key || changingProvider) && !trimmedKey) {
      toast.error('Enter an API key first');
      return;
    }
    setByokTesting(true);
    setByokTestResult(null);
    try {
      const res = await api.testByok(org.id, {
        provider: byokProvider,
        ...(trimmedKey ? { api_key: trimmedKey } : {}),
        ...(byokModel.trim() ? { model: byokModel.trim() } : {}),
      });
      setByokTestResult({ ok: res.ok, detail: res.detail });
      if (res.ok) toast.success(res.detail);
      else toast.error(res.detail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not test AI key';
      setByokTestResult({ ok: false, detail: msg });
      toast.error(msg);
    } finally {
      setByokTesting(false);
    }
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    const cleanFullName = fullName.trim();
    const cleanOrgName = name.trim();
    if (!cleanFullName) {
      toast.error('Full name is required');
      return;
    }
    if (canManageOrg && !cleanOrgName) {
      toast.error('Company name is required');
      return;
    }

    const hasLocalPassword = user.has_password !== false;
    const wantsPasswordChange =
      showPassword && Boolean(currentPassword || newPassword || confirmPassword);
    if (wantsPasswordChange) {
      if (hasLocalPassword && !currentPassword) {
        toast.error('Enter your current password');
        return;
      }
      if (newPassword.length < 8) {
        toast.error('New password must be at least 8 characters');
        return;
      }
      if (newPassword !== confirmPassword) {
        toast.error('New passwords do not match');
        return;
      }
    }

    const trimmedByokKey = byokKeyInput.trim();
    const trimmedByokModel = byokModel.trim();
    const byokModelUpdated = Boolean(
      org.has_byok_key &&
        byokProvider &&
        byokProvider === org.byok_provider &&
        trimmedByokModel !== (org.byok_model || ''),
    );
    const byokProviderChanged = Boolean(
      org.has_byok_key && byokProvider && byokProvider !== (org.byok_provider || ''),
    );
    const wantsByokSave =
      canManageOrg && (Boolean(trimmedByokKey) || byokModelUpdated || byokProviderChanged);
    if (trimmedByokKey && !byokProvider) {
      toast.error('Select a provider for your AI key');
      return;
    }

    setSaving(true);
    try {
      if (wantsPasswordChange) {
        await api.changePassword({
          ...(hasLocalPassword ? { current_password: currentPassword } : {}),
          new_password: newPassword,
        });
        if (!hasLocalPassword) {
          onUserUpdated({ ...user, has_password: true });
        }
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
      if (wantsByokSave) {
        const okByok = await saveByokConfig(false);
        if (!okByok) return;
      }
      const tasks: Promise<unknown>[] = [];
      if (cleanFullName !== user.full_name) {
        tasks.push(
          api.updateProfile({ full_name: cleanFullName }).then((u) => {
            onUserUpdated(u);
          }),
        );
      }
      if (canManageOrg) {
        tasks.push(
          api
            .updateOrg(org.id, {
              name: cleanOrgName,
              base_currency: currency,
              timezone,
              safety_buffer: safetyBuffer || '0',
              max_apr: maxApr || '36',
            })
            .then((updated) => {
              onUpdated(updated);
            }),
        );
      }
      await Promise.all(tasks);
      toast.success(
        wantsPasswordChange
          ? 'Settings and password updated'
          : wantsByokSave
            ? 'Settings and AI key saved'
            : 'Settings saved',
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  const browserTz = detectBrowserTimezone();
  const tzOptions = [
    ...SUPPORTED_TIMEZONES,
    ...(timezone && !SUPPORTED_TIMEZONES.some((t) => t.value === timezone)
      ? [{ value: timezone, label: timezone }]
      : []),
  ];

  const isZeroDecCurrency = currency === 'JPY';
  const hasPasswordInputs = Boolean(
    showPassword && (currentPassword || newPassword || confirmPassword),
  );
  const hasByokChanges = Boolean(
    canManageOrg &&
      (byokKeyInput.trim() ||
        (org.has_byok_key && byokProvider && byokProvider !== (org.byok_provider || '')) ||
        (org.has_byok_key &&
          byokProvider === org.byok_provider &&
          byokModel.trim() !== (org.byok_model || ''))),
  );
  const hasUnsavedChanges =
    fullName.trim() !== user.full_name ||
    hasPasswordInputs ||
    hasByokChanges ||
    (canManageOrg &&
      (name.trim() !== org.name ||
        currency !== org.base_currency ||
        timezone !== (org.timezone || 'UTC') ||
        safetyBuffer !== org.safety_buffer ||
        maxApr !== org.max_apr));

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/40 z-50" />
        <Dialog.Content
          className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-24px)] sm:w-[calc(100vw-32px)] max-w-lg rounded-xl bg-surface border border-line shadow-lg max-h-[92dvh] overflow-y-auto scroll-contain [@media(min-height:500px)]:overflow-hidden [@media(min-height:500px)]:flex [@media(min-height:500px)]:flex-col"
        >
          <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-0 border-b border-line shrink-0 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-sm font-semibold text-ink">
                  Settings
                </Dialog.Title>
                <Dialog.Description className="text-xs text-muted mt-0.5">
                  Workspace defaults, account security, and AI billing
                </Dialog.Description>
              </div>
              <Dialog.Close
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2 -mr-2 -mt-2 sm:-mr-1 sm:-mt-1 rounded-lg text-muted hover:text-ink hover:bg-subtle/60"
                aria-label="Close"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </Dialog.Close>
            </div>
            <div
              ref={tabIndicator.containerRef}
              role="tablist"
              aria-label="Settings sections"
              className="relative flex items-center gap-4 text-xs -mb-px overflow-x-auto no-scrollbar"
            >
              {SETTINGS_TABS.map((t) => {
                const active = settingsTab === t.id;
                return (
                  <button
                    key={t.id}
                    ref={tabIndicator.registerTab(t.id)}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSettingsTab(t.id)}
                    className={`pressable min-h-[44px] sm:min-h-0 py-2.5 font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      active
                        ? !tabIndicator.underlineClipPath
                          ? 'text-ink shadow-[inset_0_-2px_0_0_var(--text-primary)]'
                          : 'text-ink'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                data-ready={tabIndicator.ready ? 'true' : 'false'}
                className="pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] bg-ink cp-tab-indicator"
                style={{
                  clipPath: tabIndicator.underlineClipPath ?? 'inset(0px 100% 0px 0px)',
                }}
              />
            </div>
          </div>

          <div className="p-4 sm:p-6 [@media(min-height:500px)]:overflow-y-auto [scrollbar-gutter:stable] scroll-contain flex-1 text-xs">
            <form id="settings-form" onSubmit={handleSaveAll} className="space-y-5">
              {settingsTab === 'workspace' && (
                <WorkspaceTab
                  canManageOrg={canManageOrg}
                  name={name}
                  setName={setName}
                  currency={currency}
                  setCurrency={setCurrency}
                  orgBaseCurrency={org.base_currency}
                  timezone={timezone}
                  setTimezone={setTimezone}
                  browserTz={browserTz}
                  tzOptions={tzOptions}
                  safetyBuffer={safetyBuffer}
                  setSafetyBuffer={setSafetyBuffer}
                  suggestedBuffer={suggestedBuffer}
                  maxApr={maxApr}
                  setMaxApr={setMaxApr}
                  isZeroDecCurrency={isZeroDecCurrency}
                />
              )}

              {settingsTab === 'account' && (
                <AccountTab
                  user={user}
                  fullName={fullName}
                  setFullName={setFullName}
                  resendingVerify={resendingVerify}
                  setResendingVerify={setResendingVerify}
                  onUserUpdated={onUserUpdated}
                  showPassword={showPassword}
                  setShowPassword={setShowPassword}
                  currentPassword={currentPassword}
                  setCurrentPassword={setCurrentPassword}
                  newPassword={newPassword}
                  setNewPassword={setNewPassword}
                  confirmPassword={confirmPassword}
                  setConfirmPassword={setConfirmPassword}
                />
              )}
            </form>

            {settingsTab === 'plan' && (
              <PlanTab
                org={org}
                canManageOrg={canManageOrg}
                timezone={timezone}
                billing={billing}
                billingLoading={billingLoading}
                billingError={billingError}
                billingBusy={billingBusy}
                setBillingBusy={setBillingBusy}
                topupBusy={topupBusy}
                setTopupBusy={setTopupBusy}
                refreshBillingStatus={refreshBillingStatus}
                showByok={showByok}
                setShowByok={setShowByok}
                byokProvider={byokProvider}
                setByokProvider={setByokProvider}
                byokModel={byokModel}
                setByokModel={setByokModel}
                byokKeyInput={byokKeyInput}
                setByokKeyInput={setByokKeyInput}
                byokSaving={byokSaving}
                setByokSaving={setByokSaving}
                byokTesting={byokTesting}
                byokTestResult={byokTestResult}
                setByokTestResult={setByokTestResult}
                fetchedModels={fetchedModels}
                setFetchedModels={setFetchedModels}
                loadingModels={loadingModels}
                setLoadingModels={setLoadingModels}
                modelsReqSeqRef={modelsReqSeqRef}
                saveByokConfig={saveByokConfig}
                testByokConnection={testByokConnection}
                onUpdated={onUpdated}
              />
            )}
          </div>

          <div className="px-4 sm:px-6 py-3.5 border-t border-line bg-surface flex items-center justify-end gap-2 text-xs shrink-0">
            {settingsTab === 'plan' && !hasUnsavedChanges ? (
              <Dialog.Close className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-line text-ink font-medium inline-flex items-center justify-center">
                Done
              </Dialog.Close>
            ) : (
              <>
                <Dialog.Close className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line text-ink inline-flex items-center justify-center">
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  form="settings-form"
                  disabled={saving || !hasUnsavedChanges}
                  className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40 inline-flex items-center justify-center"
                >
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
